import type {
  AiAnswer,
  AiPerformanceMetrics,
  CardUpdates,
  PartialAnswer,
  PartialAnswerPersistenceOptions,
} from '../../domain/ai/contracts';
import type { AiTaskCommitContext } from 'shared/ai/aiTaskCommit';
import type { PersistencePort } from '../../domain/ports/persistence';

// TODO: Use actual Database type from your SQLite library
interface Database {
  // Placeholder - replace with actual DB interface
}

export class SQLitePersistenceAdapter implements PersistencePort {
  constructor(private db: Database) {}

  async saveAnswer(
    cardId: string,
    answer: AiAnswer,
    performance: AiPerformanceMetrics,
    /** AI 结果提交身份；真实 SQLite 适配器接入时由底层版本条件使用。 */
    _commitContext?: AiTaskCommitContext
  ): Promise<void> {
    // TODO: Implement using existing SQLite repository
    // Reference: src/renderer/application/cards/InterviewCardRepository
  }

  async savePartial(
    cardId: string,
    partial: PartialAnswer,
    performance: AiPerformanceMetrics,
    /** 取消/超时收口时一并保存的附加字段。 */
    _options?: PartialAnswerPersistenceOptions,
    /** AI 结果提交身份；真实 SQLite 适配器接入时由底层版本条件使用。 */
    _commitContext?: AiTaskCommitContext
  ): Promise<void> {
    // TODO: Implement
  }

  async updateCard(cardId: string, updates: CardUpdates): Promise<void> {
    // TODO: Implement
  }

  async createCard(question: string): Promise<string> {
    // TODO: Implement
    return `card-${Date.now()}`;
  }

  async loadAnswer(cardId: string): Promise<AiAnswer | null> {
    // TODO: Implement
    return null;
  }
}
