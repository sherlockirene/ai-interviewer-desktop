import type { ReviewTrainingExamPracticeState } from '../reviewTrainingExamStates';

/** E05 每个练习阶段首轮展示的自评结果，和分数、薄弱点叙事保持一致。 */
export type ReviewTrainingExamRatingValue = 'again' | 'hard' | 'good' | 'easy';

export const REVIEW_TRAINING_EXAM_RATING_PLAN = {
  'baseline-practice': ['hard', 'again', 'good'],
  'reinforcement-practice': ['good', 'hard'],
  'exam-in-progress': ['again', 'hard', 'good'],
  'weakness-practice': ['good', 'hard'],
  'exam-in-progress-retry': ['hard', 'good', 'easy'],
} as const satisfies Record<
  ReviewTrainingExamPracticeState,
  readonly ReviewTrainingExamRatingValue[]
>;

export const reviewTrainingExamRatingFor = (
  stateId: ReviewTrainingExamPracticeState,
  cardIndex: number
): ReviewTrainingExamRatingValue => {
  const rating = REVIEW_TRAINING_EXAM_RATING_PLAN[stateId][cardIndex];
  if (!rating) {
    throw new Error(`E05 rating missing: ${stateId} card ${cardIndex + 1}`);
  }
  return rating;
};
