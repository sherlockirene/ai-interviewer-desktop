import type {
  AiAnswer,
  AiPerformanceMetrics,
  CardUpdates,
  PartialAnswer,
  PartialAnswerPersistenceOptions,
} from '../ai/contracts';
import type { AiTaskCommitContext } from 'shared/ai/aiTaskCommit';

export interface PersistencePort {
  saveAnswer(
    cardId: string,
    answer: AiAnswer,
    performance: AiPerformanceMetrics,
    commitContext?: AiTaskCommitContext,
    /** 中文：请求启动时捕获的会话 ID；实时面试可不提供。 */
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
    /** 中文：请求启动时捕获的会话 ID；实时面试可不提供。 */
    sessionId?: string
  ): Promise<void>;

  updateCard(cardId: string, updates: CardUpdates): Promise<void>;

  createCard(question: string): Promise<string>;

  loadAnswer(cardId: string): Promise<AiAnswer | null>;
}
