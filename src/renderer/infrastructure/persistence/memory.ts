import type {
  AiAnswer,
  AiPerformanceMetrics,
  CardUpdates,
  PartialAnswer,
  PartialAnswerPersistenceOptions,
} from '../../domain/ai/contracts';
import type { AiTaskCommitContext } from 'shared/ai/aiTaskCommit';
import type { PersistencePort } from '../../domain/ports/persistence';

export class InMemoryPersistenceAdapter implements PersistencePort {
  /** AI 卡片提交版本；用于在内存适配器中复现生产持久化的旧结果保护。 */
  private commitVersions = new Map<string, number>();
  private answers = new Map<
    string,
    { answer: AiAnswer; performance: AiPerformanceMetrics }
  >();
  private cards = new Map<
    string,
    { question: string; updates?: CardUpdates }
  >();

  async saveAnswer(
    cardId: string,
    answer: AiAnswer,
    performance: AiPerformanceMetrics,
    commitContext?: AiTaskCommitContext
  ): Promise<void> {
    if (!this.acceptCommit(cardId, commitContext)) {
      return;
    }
    this.answers.set(cardId, { answer, performance });
  }

  async savePartial(
    cardId: string,
    partial: PartialAnswer,
    performance: AiPerformanceMetrics,
    /** 取消/超时收口时一并保存的附加字段。 */
    options?: PartialAnswerPersistenceOptions,
    /** AI 结果写入时的版本身份；普通内存写入不传入。 */
    commitContext?: AiTaskCommitContext
  ): Promise<void> {
    if (!this.acceptCommit(cardId, commitContext)) {
      return;
    }
    // Store partial as answer for simplicity
    this.answers.set(cardId, {
      answer: {
        summary: partial.summary,
        keyPoints: partial.keyPoints,
        explanation: partial.explanation,
        reasoning: partial.reasoning,
        ...(options?.usage ? { usage: options.usage } : {}),
        ...(options?.inputImages ? { inputImages: options.inputImages } : {}),
        ...(options?.provider ? { provider: options.provider } : {}),
        ...(options?.model ? { model: options.model } : {}),
      },
      performance,
    });
  }

  async updateCard(cardId: string, updates: CardUpdates): Promise<void> {
    const existing = this.cards.get(cardId);
    if (existing) {
      existing.updates = { ...existing.updates, ...updates };
    }
  }

  async createCard(question: string): Promise<string> {
    const cardId = `card-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    this.cards.set(cardId, { question });
    return cardId;
  }

  async loadAnswer(cardId: string): Promise<AiAnswer | null> {
    return this.answers.get(cardId)?.answer ?? null;
  }

  private acceptCommit(
    /** 当前卡片资源 ID。 */
    cardId: string,
    /** 可选的 AI 结果提交身份。 */
    commitContext?: AiTaskCommitContext
  ): boolean {
    if (!commitContext) {
      return true;
    }
    const key = `${cardId}:${commitContext.scopeKey}`;
    const current = this.commitVersions.get(key);
    if (current !== undefined && current >= commitContext.requestVersion) {
      return false;
    }
    this.commitVersions.set(key, commitContext.requestVersion);
    return true;
  }
}
