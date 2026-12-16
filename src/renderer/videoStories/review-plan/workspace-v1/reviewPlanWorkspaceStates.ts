/**
 * review-plan.workspace.v1 的页面状态序列；清单与运行时共享，不加载 React。
 * 非线性步骤，而是「页面 × 状态/操作」闭环：叙事支点为总览「前/后」对照。
 */
export const REVIEW_PLAN_WORKSPACE_STATES = [
  'directions',
  'destination',
  'generating',
  'overview-initial',
  'practice-answering',
  'practice-revealed',
  'practice-history',
  'practice-current',
  'practice-progress',
  'practice-final',
  'practice-rated',
  'overview-updated',
] as const;

export type ReviewPlanWorkspaceState =
  (typeof REVIEW_PLAN_WORKSPACE_STATES)[number];
