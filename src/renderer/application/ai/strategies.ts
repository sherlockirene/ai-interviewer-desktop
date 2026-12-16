import type {
  AiAnswer,
  AiPerformanceMetrics,
  PartialAnswer,
  PartialAnswerPersistenceOptions,
  UnifiedAiRequestInput,
} from '../../domain/ai/contracts';
import type { AiTaskCommitContext } from 'shared/ai/aiTaskCommit';
import type { PersistencePort } from '../../domain/ports/persistence';

export interface CardStrategy {
  resolveCardId(input: UnifiedAiRequestInput): Promise<string>;
  saveAnswer(
    cardId: string,
    answer: AiAnswer,
    performance: AiPerformanceMetrics,
    commitContext?: AiTaskCommitContext,
    /** 中文：请求启动时捕获的会话 ID，供 Replay 结果固定写回目标。 */
    sessionId?: string
  ): Promise<void>;
  savePartial(
    cardId: string,
    partial: PartialAnswer,
    performance: AiPerformanceMetrics,
    /** 取消/超时部分结果要随同一次写入保存的附加字段。 */
    options?: PartialAnswerPersistenceOptions,
    /** AI 结果写入时的版本身份；普通本地写入不传入。 */
    commitContext?: AiTaskCommitContext,
    /** 中文：请求启动时捕获的会话 ID，供 Replay 结果固定写回目标。 */
    sessionId?: string
  ): Promise<void>;
}

export class InterviewCardStrategy implements CardStrategy {
  constructor(private persistence: PersistencePort) {}

  async resolveCardId(input: UnifiedAiRequestInput): Promise<string> {
    // Use existing cardId if provided, otherwise create a new card
    if (input.cardId) {
      return input.cardId;
    }
    return this.persistence.createCard(input.question);
  }

  async saveAnswer(
    cardId: string,
    answer: AiAnswer,
    performance: AiPerformanceMetrics,
    commitContext?: AiTaskCommitContext,
    /** 中文：请求启动时捕获的会话 ID，供 Replay 结果固定写回目标。 */
    sessionId?: string
  ): Promise<void> {
    if (commitContext) {
      if (sessionId) {
        await this.persistence.saveAnswer(
          cardId,
          answer,
          performance,
          commitContext,
          sessionId
        );
      } else {
        await this.persistence.saveAnswer(cardId, answer, performance, commitContext);
      }
      return;
    }
    if (sessionId) {
      await this.persistence.saveAnswer(
        cardId,
        answer,
        performance,
        undefined,
        sessionId
      );
    } else {
      await this.persistence.saveAnswer(cardId, answer, performance);
    }
  }

  async savePartial(
    cardId: string,
    partial: PartialAnswer,
    performance: AiPerformanceMetrics,
    options?: PartialAnswerPersistenceOptions,
    commitContext?: AiTaskCommitContext,
    /** 中文：请求启动时捕获的会话 ID，供 Replay 结果固定写回目标。 */
    sessionId?: string
  ): Promise<void> {
    if (commitContext) {
      if (sessionId) {
        await this.persistence.savePartial(
          cardId,
          partial,
          performance,
          options,
          commitContext,
          sessionId
        );
      } else {
        await this.persistence.savePartial(
          cardId,
          partial,
          performance,
          options,
          commitContext
        );
      }
      return;
    }
    if (sessionId) {
      await this.persistence.savePartial(
        cardId,
        partial,
        performance,
        options,
        undefined,
        sessionId
      );
    } else {
      await this.persistence.savePartial(cardId, partial, performance, options);
    }
  }
}

export class ReplayCardStrategy implements CardStrategy {
  constructor(private persistence: PersistencePort) {}

  async resolveCardId(input: UnifiedAiRequestInput): Promise<string> {
    if (!input.cardId) {
      throw new Error('Replay requires cardId');
    }
    return input.cardId;
  }

  async saveAnswer(
    cardId: string,
    answer: AiAnswer,
    performance: AiPerformanceMetrics,
    commitContext?: AiTaskCommitContext,
    /** 中文：请求启动时捕获的会话 ID，供 Replay 结果固定写回目标。 */
    sessionId?: string
  ): Promise<void> {
    if (commitContext) {
      if (sessionId) {
        await this.persistence.saveAnswer(
          cardId,
          answer,
          performance,
          commitContext,
          sessionId
        );
      } else {
        await this.persistence.saveAnswer(cardId, answer, performance, commitContext);
      }
      return;
    }
    if (sessionId) {
      await this.persistence.saveAnswer(
        cardId,
        answer,
        performance,
        undefined,
        sessionId
      );
    } else {
      await this.persistence.saveAnswer(cardId, answer, performance);
    }
  }

  async savePartial(
    cardId: string,
    partial: PartialAnswer,
    performance: AiPerformanceMetrics,
    options?: PartialAnswerPersistenceOptions,
    commitContext?: AiTaskCommitContext,
    /** 中文：请求启动时捕获的会话 ID，供 Replay 结果固定写回目标。 */
    sessionId?: string
  ): Promise<void> {
    if (commitContext) {
      if (sessionId) {
        await this.persistence.savePartial(
          cardId,
          partial,
          performance,
          options,
          commitContext,
          sessionId
        );
      } else {
        await this.persistence.savePartial(
          cardId,
          partial,
          performance,
          options,
          commitContext
        );
      }
      return;
    }
    if (sessionId) {
      await this.persistence.savePartial(
        cardId,
        partial,
        performance,
        options,
        undefined,
        sessionId
      );
    } else {
      await this.persistence.savePartial(cardId, partial, performance, options);
    }
  }
}
