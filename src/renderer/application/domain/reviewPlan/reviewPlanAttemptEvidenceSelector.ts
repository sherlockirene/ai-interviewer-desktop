// 统一选择可被当前计划版本消费的完成态练习证据。

import type {
  PracticeAttempt,
  ReviewPlanVersionBundle,
} from 'shared/review-plan/types';
import { hasReviewPlanPracticeEvidence } from './reviewPlanPracticeEvidence';

/** 选择计划证据时可限定的练习模式。 */
export type ReviewPlanAttemptPracticeMode =
  | 'all'
  | 'scheduled'
  | 'reinforcement';

/** 计划证据选择器的输入。 */
export interface SelectReviewPlanAttemptsInput {
  /** 当前不可变计划版本及其引用卡片。 */
  bundle: ReviewPlanVersionBundle;
  /** 可能来自其他计划或旧版本的共享练习记录。 */
  attempts: readonly PracticeAttempt[];
  /** 是否只保留正式复习或强化复习，默认保留全部有效证据。 */
  practiceMode?: ReviewPlanAttemptPracticeMode;
}

/**
 * 选择当前计划版本创建后、当前版本引用卡片上的有效练习。
 *
 * Attempt 的来源计划和来源版本只用于审计，不限制共享卡片的证据消费范围；
 * 版本创建时间仍是新计划继承历史证据时的边界。
 */
export const selectReviewPlanCompatibleAttempts = (
  /** 当前计划与全局练习事实。 */
  input: SelectReviewPlanAttemptsInput
): PracticeAttempt[] => {
  const cardIds = new Set(input.bundle.cards.map(card => card.cardId));
  const practiceMode = input.practiceMode ?? 'all';
  return input.attempts
    .filter(attempt => {
      const mode = attempt.practiceMode ?? 'scheduled';
      return (
        attempt.status === 'completed' &&
        hasReviewPlanPracticeEvidence(attempt) &&
        cardIds.has(attempt.cardId) &&
        (attempt.completedAt ?? attempt.startedAt) >=
          input.bundle.version.createdAt &&
        (practiceMode === 'all' || mode === practiceMode)
      );
    })
    .sort(
      (left, right) =>
        (left.completedAt ?? left.startedAt) -
          (right.completedAt ?? right.startedAt) ||
        left.id.localeCompare(right.id)
    );
};
