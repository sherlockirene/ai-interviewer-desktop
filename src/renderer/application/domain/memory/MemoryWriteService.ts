// MemoryWriteService handles explicit long-term memory write actions.
import type { Logger } from 'lib/logger/Logger';
import type { MemoryProvider } from 'lib/memory/contracts/MemoryProvider';
import type { MemoryEntry, MemoryWriteRequest } from 'lib/memory/types';
import { createKnowledgeImportChunks } from 'shared/documents/knowledgeImportChunks';
import type { DocumentExtraction } from 'shared/documents/types';
import type { InterviewCard } from 'shared/interview-replay/types';
import type { NotificationCenter } from '../notification/core/NotificationCenter';
import { emitMemoryWriteNotification } from './memoryNotificationBridge';

export type WriteSuccessPayload = {
  knowledgeBaseId: string;
  operation: string;
};

export type SessionMemoryWriteInput = {
  sessionId: string;
  knowledgeBaseId: string;
  cards: InterviewCard[];
};

export type FileMemoryImportInput = {
  /** 中文：本次文档只能写入的目标知识库。 */
  knowledgeBaseId: string;
  /** 中文：公共解析/OCR 输出，禁止在写入层重新把二进制当文本读取。 */
  document: DocumentExtraction;
  /** 中文：文件来源展示名，不用于生成向量身份。 */
  displayName: string;
  /** 中文：模型安全字符上限，未知能力使用保守的千字符分块。 */
  maxChunkCharacters?: number;
  /** 中文：不完整文档只有用户明确接受后才允许写入。 */
  acceptedPartial?: boolean;
};

export class MemoryWriteService {
  private readonly memoryProvider: MemoryProvider;
  private readonly logger: Logger;
  private readonly notificationCenter?: Pick<NotificationCenter, 'notify'>;
  private readonly now: () => number;
  private readonly onWriteSuccess?: (payload: WriteSuccessPayload) => void;

  constructor(config: {
    memoryProvider: MemoryProvider;
    logger?: Logger;
    notificationCenter?: Pick<NotificationCenter, 'notify'>;
    now?: () => number;
    onWriteSuccess?: (payload: WriteSuccessPayload) => void;
  }) {
    this.memoryProvider = config.memoryProvider;
    this.logger = config.logger ?? createFallbackLogger();
    this.notificationCenter = config.notificationCenter;
    this.now = config.now ?? (() => Date.now());
    this.onWriteSuccess = config.onWriteSuccess;
  }

  /**
   * Writes interview session cards into the target knowledge base.
   *
   * 中文：逻辑条目身份保持稳定，由向量适配器映射为可重试的合法 UUID。
   */
  public async writeInterviewSession(
    input: SessionMemoryWriteInput
  ): Promise<void> {
    const entries = buildSessionEntries(input);
    await this.writeBatch(entries, 'session_write');
  }

  /**
   * 中文：消费公共文档结果；可恢复的正式知识入口使用导入服务逐块确认。
   */
  public async importFile(input: FileMemoryImportInput): Promise<void> {
    const entries = await buildFileEntries(input, this.now);
    await this.writeBatch(entries, 'file_import');
  }

  private async writeBatch(
    entries: MemoryEntry[],
    operation: string
  ): Promise<void> {
    if (!this.memoryProvider.write) {
      const reason = 'write_unsupported';
      this.logger.warn('memory_write_skipped', {
        module: 'memory',
        operation,
        reason,
      });
      emitMemoryWriteNotification(this.notificationCenter, {
        operation,
        reason,
        kind: 'skipped',
      });
      throw new Error('memory_write_unsupported');
    }
    if (entries.length === 0) {
      throw new Error('memory_write_empty');
    }
    const request: MemoryWriteRequest = { entries };
    try {
      await this.memoryProvider.write(request);
      // Notify caller of successful write
      if (entries.length > 0) {
        const knowledgeBaseId = entries[0]?.metadata.knowledgeBaseId;
        if (knowledgeBaseId && this.onWriteSuccess) {
          this.onWriteSuccess({ knowledgeBaseId, operation });
        }
      }
    } catch (error) {
      const reason = 'provider_error';
      this.logger.warn('memory_write_failed', {
        module: 'memory',
        operation,
        reason,
      });
      emitMemoryWriteNotification(this.notificationCenter, {
        operation,
        reason,
        kind: 'failed',
      });
      throw error;
    }
  }
}

const buildSessionEntries = (input: SessionMemoryWriteInput): MemoryEntry[] => {
  const entries: MemoryEntry[] = [];
  for (const card of input.cards) {
    const content = formatSessionCardContent(card);
    if (!content) {
      continue;
    }
    entries.push({
      id: `${input.sessionId}-${card.cardId}`,
      kind: 'summary',
      content,
      metadata: {
        createdAt: new Date(card.createdAt).toISOString(),
        source: `interview:${input.sessionId}`,
        tags: card.tags,
        knowledgeBaseId: input.knowledgeBaseId,
      },
    });
  }
  return entries;
};

const formatSessionCardContent = (card: InterviewCard): string | null => {
  const question = card.questionText.trim();
  const summary = (card.summary ?? card.answerText ?? '').trim();
  const keyPoints = card.keyPoints ?? [];
  if (!question && !summary && keyPoints.length === 0) {
    return null;
  }
  const lines: string[] = [];
  if (question) {
    lines.push(`Question: ${question}`);
  }
  if (summary) {
    lines.push(`Summary: ${summary}`);
  }
  if (keyPoints.length > 0) {
    lines.push('Key Points:');
    for (const point of keyPoints) {
      const trimmed = point.trim();
      if (trimmed) {
        lines.push(`- ${trimmed}`);
      }
    }
  }
  return lines.join('\n');
};

const buildFileEntries = async (
  input: FileMemoryImportInput,
  now: () => number
): Promise<MemoryEntry[]> => {
  const chunks = createKnowledgeImportChunks({
    knowledgeBaseId: input.knowledgeBaseId,
    document: input.document,
    maxChunkCharacters: input.maxChunkCharacters ?? 1_000,
    acceptedPartial: input.acceptedPartial,
  });
  const createdAt = new Date(now()).toISOString();
  const entries: MemoryEntry[] = [];
  for (const chunk of chunks) {
    const provenance = {
      pageNumber: chunk.pageNumber,
      sourceBlockId: chunk.sourceBlockId,
      method: chunk.method,
      documentVersion: input.document.id,
      ordinal: chunk.ordinal,
    };
    entries.push({
      id: chunk.id,
      kind: 'note',
      content: chunk.text,
      metadata: {
        ...provenance,
        createdAt,
        source: input.displayName,
        knowledgeBaseId: input.knowledgeBaseId,
      },
    });
  }
  return entries;
};

const createFallbackLogger = (): Logger => ({
  debug: () => undefined,
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined,
});
