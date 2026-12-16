import type { PracticeAttempt } from 'shared/review-plan/types';

/** 判断完成态练习是否包含可供复盘的真实回答证据。 */
export const hasReviewPlanPracticeEvidence = (
  /** 待判断的练习记录。 */ attempt: PracticeAttempt
): boolean =>
  Boolean(attempt.answerText?.trim()) || attempt.audioBindings.length > 0;
