// Long-term memory store coordinating embeddings with vector persistence.
import type { Logger } from '../../logger/Logger';
import type {
  EmbeddingProvider,
  EmbeddingVector,
} from '../contracts/EmbeddingProvider';
import type { VectorStore } from '../contracts/VectorStore';
import type {
  MemoryEntry,
  MemoryEntryInput,
  MemorySearchOptions,
  MemorySearchResult,
  QuestionAnswerMemoryInput,
} from '../types';

/**
 * Dependencies for long-term memory storage.
 */
export type LongTermMemoryStoreConfig = {
  embedder: EmbeddingProvider;
  vectorStore: VectorStore<MemoryEntry>;
  logger?: Logger;
  idFactory?: () => string;
  now?: () => Date;
};

export type LongTermMemoryWriteResult = {
  entry: MemoryEntry;
  persisted: boolean;
  reason: 'embedding_empty' | 'embedding_failed' | null;
};

/**
 * Stores and retrieves long-term memory entries via embeddings.
 */
export class LongTermMemoryStore {
  private readonly embedder: EmbeddingProvider;
  private readonly vectorStore: VectorStore<MemoryEntry>;
  private readonly logger: Logger;
  private readonly idFactory: () => string;
  private readonly now: () => Date;

  constructor(config: LongTermMemoryStoreConfig) {
    this.embedder = config.embedder;
    this.vectorStore = config.vectorStore;
    this.logger = config.logger ?? createFallbackLogger();
    this.idFactory = config.idFactory ?? createDefaultId;
    this.now = config.now ?? (() => new Date());
  }

  /**
   * Writes a new memory entry into the vector store.
   */
  async addEntry(input: MemoryEntryInput): Promise<LongTermMemoryWriteResult> {
    const entry: MemoryEntry = {
      id: this.idFactory(),
      kind: input.kind,
      content: input.content,
      metadata: {
        ...input.metadata,
        createdAt: input.metadata?.createdAt ?? this.now().toISOString(),
      },
    };

    const embeddingResult = await this.embedText(entry.content);
    if (embeddingResult.embedding.length === 0) {
      if (embeddingResult.reason === 'embedding_empty') {
        this.logger.warn('memory_embedding_empty', {
          module: 'memory',
          operation: 'write_embedding',
        });
      }
      this.logger.warn('memory_write_skipped', {
        module: 'memory',
        operation: 'write',
        reason: embeddingResult.reason,
      });
      return {
        entry,
        persisted: false,
        reason: embeddingResult.reason,
      };
    }

    try {
      await this.vectorStore.upsert({
        id: entry.id,
        embedding: embeddingResult.embedding,
        payload: entry,
      });
    } catch (error) {
      this.logger.warn('memory_write_failed', {
        module: 'memory',
        operation: 'write',
        reason: resolveErrorReason(error),
      });
      throw error;
    }

    return {
      entry,
      persisted: true,
      reason: null,
    };
  }

  /**
   * Persists a question-answer exchange as long-term memory.
   */
  async addQuestionAnswer(
    input: QuestionAnswerMemoryInput
  ): Promise<LongTermMemoryWriteResult> {
    return this.addEntry({
      kind: 'question_answer',
      content: formatQuestionAnswer(input),
      metadata: input.metadata,
    });
  }

  /**
   * Retrieves memories relevant to the given query.
   */
  async search(
    query: string,
    options?: MemorySearchOptions
  ): Promise<MemorySearchResult[]> {
    const embeddingResult = await this.embedText(query);
    const limit = clampLimit(options?.limit);

    if (embeddingResult.embedding.length === 0) {
      if (embeddingResult.reason === 'embedding_empty') {
        this.logger.warn('memory_embedding_empty', {
          module: 'memory',
          operation: 'search_embedding',
        });
      }
      this.logger.warn('memory_search_degraded', {
        module: 'memory',
        operation: 'search',
        reason: embeddingResult.reason,
      });
      return [];
    }

    const results = await this.vectorStore.query(embeddingResult.embedding, {
      limit,
      minScore: options?.minScore,
    });

    return results.map(result => ({
      entry: result.payload,
      score: result.score,
    }));
  }

  private async embedText(text: string): Promise<{
    embedding: EmbeddingVector;
    reason: LongTermMemoryWriteResult['reason'];
  }> {
    try {
      const embedding = await this.embedder.embed(text);
      if (embedding.length > 0) {
        return {
          embedding,
          reason: null,
        };
      }
      return {
        embedding: [],
        reason: 'embedding_empty',
      };
    } catch (_error) {
      return {
        embedding: [],
        reason: 'embedding_failed',
      };
    }
  }
}

const clampLimit = (limit?: number): number => {
  if (!limit || limit <= 0) {
    return 5;
  }
  return limit;
};

const formatQuestionAnswer = (input: QuestionAnswerMemoryInput): string => {
  const lines = [`Question: ${input.question}`, `Answer: ${input.answer}`];
  if (input.summary) {
    lines.push(`Summary: ${input.summary}`);
  }
  return lines.join('\n');
};

const createDefaultId = (): string => {
  const cryptoRef = globalThis.crypto as
    | { randomUUID?: () => string }
    | undefined;
  if (cryptoRef?.randomUUID) {
    return cryptoRef.randomUUID();
  }
  return `memory-${Date.now()}-${Math.random().toString(16).slice(2)}`;
};

const createFallbackLogger = (): Logger => ({
  debug: () => undefined,
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined,
});

const resolveErrorReason = (error: unknown): string => {
  if (error instanceof Error && error.message.length > 0) {
    return error.message;
  }
  return 'unknown';
};
