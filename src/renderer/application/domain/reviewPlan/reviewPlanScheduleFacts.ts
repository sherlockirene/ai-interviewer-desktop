// 统一从 FSRS 状态与不可变复习日志推导计划阶段需要的排期事实。

import type {
  CardMemoryState,
  CardReviewLog,
  PracticeAttempt,
  ReviewPlanVersionBundle,
} from 'shared/review-plan/types';
import { selectReviewPlanCompatibleAttempts } from './reviewPlanAttemptEvidenceSelector';

/** 阶段排期事实计算所需的计划、记忆与练习输入。 */
export interface ReviewPlanScheduleFactsInput {
  /** 当前不可变计划版本及其卡片关系。 */
  bundle: ReviewPlanVersionBundle;
  /** 当前卡片最新的 FSRS 记忆状态。 */
  memoryStates: CardMemoryState[];
  /** 可能包含其他计划共享卡片的练习记录。 */
  attempts?: PracticeAttempt[];
  /** 不可变的 FSRS 状态迁移日志。 */
  reviewLogs?: CardReviewLog[];
  /** 事实计算时刻；到期判定使用毫秒时间戳。 */
  now: number;
}

/** 阶段门控与队列共同消费的正式到期事实。 */
export interface ReviewPlanScheduleFacts {
  /** 当前时刻已经到期的计划卡片。 */
  dueCardIds: string[];
  /** 当前到期集合中已经由有效练习完成的卡片。 */
  completedDueCardIds: string[];
}

/**
 * 只把真实有效练习产生的日志计入到期完成。
 *
 * 这样可以区分“保存了空回答的完成态记录”和真正推进 FSRS 的回答，
 * 同时允许共享卡片的有效练习为多个计划提供事实。
 */
export const deriveReviewPlanScheduleFacts = (
  /** 当前计划与全局练习事实。 */
  input: ReviewPlanScheduleFactsInput
): ReviewPlanScheduleFacts => {
  const cardOrder = new Map(
    input.bundle.cards.map((card, index) => [card.cardId, index])
  );
  const planCardIds = new Set(cardOrder.keys());
  const dueCardIds = new Set(
    input.memoryStates
      .filter(
        memory => planCardIds.has(memory.cardId) && memory.dueAt <= input.now
      )
      .map(memory => memory.cardId)
  );
  const validAttemptIds = new Set(
    selectReviewPlanCompatibleAttempts({
      bundle: input.bundle,
      attempts: input.attempts ?? [],
      practiceMode: 'scheduled',
    }).map(attempt => attempt.id)
  );
  const completedDueCardIds = new Set(
    (input.reviewLogs ?? [])
      .filter(
        log =>
          dueCardIds.has(log.cardId) &&
          validAttemptIds.has(log.attemptId) &&
          log.reviewedAt <= input.now &&
          log.reviewedAt >= log.stateBefore.dueAt
      )
      .map(log => log.cardId)
  );
  const sortByPlanOrder = (left: string, right: string) =>
    (cardOrder.get(left) ?? Number.MAX_SAFE_INTEGER) -
    (cardOrder.get(right) ?? Number.MAX_SAFE_INTEGER);
  return {
    dueCardIds: [...dueCardIds].sort(sortByPlanOrder),
    completedDueCardIds: [...completedDueCardIds].sort(sortByPlanOrder),
  };
};
