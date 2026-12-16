// E05 独立叙事状态：从面试后的遗憾推进到再次模拟考试通过。
export const REVIEW_TRAINING_EXAM_STATES = [
  'interview-regret',
  'training-path',
  'today-review',
  'baseline-practice',
  'focused-reinforcement',
  'reinforcement-practice',
  'exam-ready',
  'exam-in-progress',
  'exam-failed',
  'weakness-reinforcement',
  'weakness-practice',
  'exam-ready-retry',
  'exam-in-progress-retry',
  'exam-passed',
  'training-complete',
] as const;

/** 交互原型使用的高层阶段名；练习和重试快照不重复塞进导航条。 */
export const REVIEW_TRAINING_EXAM_STAGES = [
  'interview-regret',
  'training-path',
  'today-review',
  'baseline-practice',
  'focused-reinforcement',
  'exam-ready',
  'exam-in-progress',
  'exam-failed',
  'weakness-reinforcement',
  'exam-passed',
  'training-complete',
] as const;

/** Practice 页面内部由帧或交互动作驱动的真实快照阶段。 */
export const REVIEW_TRAINING_EXAM_PRACTICE_PHASES = [
  'question',
  'answering',
  'draft',
  'answered',
  'revealed',
  'rated',
] as const;

/** E05 可交互原型中的高层导航状态。 */
export type ReviewTrainingExamStage =
  (typeof REVIEW_TRAINING_EXAM_STAGES)[number];

export type ReviewTrainingExamState =
  (typeof REVIEW_TRAINING_EXAM_STATES)[number];

/** 不重复创建导航按钮的产品练习快照状态。 */
export type ReviewTrainingExamPracticeState = Extract<
  ReviewTrainingExamState,
  | 'baseline-practice'
  | 'reinforcement-practice'
  | 'exam-in-progress'
  | 'weakness-practice'
  | 'exam-in-progress-retry'
>;

export type ReviewTrainingExamPracticePhase =
  (typeof REVIEW_TRAINING_EXAM_PRACTICE_PHASES)[number];
