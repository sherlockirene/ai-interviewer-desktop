// 复习计划 Feature 的公共入口，页面和应用壳禁止深层导入内部 UI。
export {
  useReviewPlanWorkspaceLoad,
  type ReviewPlanWorkspaceLoadState,
} from './hooks/useReviewPlanWorkspaceLoad';
export type {
  ReviewPlanLibraryBatchActionId,
  ReviewPlanLibraryGroupId,
} from './model/reviewPlanDisplayModels';
export {
  mapReviewPlanBundleToOverview,
  mapReviewPlanGenerationJobToOverview,
} from './model/reviewPlanOverviewMapper';
export { reviewPlanModelText } from './model/reviewPlanModelText';
export {
  buildReviewPlanWorkspaceModel,
  type BuildReviewPlanWorkspaceModelInput,
} from './model/reviewPlanWorkspaceModel';
export { ReviewPlanOverviewContainer } from './ReviewPlanOverview.container';
export {
  ReviewPracticeSessionContainer,
  type ReviewPracticeSessionLifecycle,
} from './ReviewPracticeSession.container';
export { ReviewPlanOverview } from './ui/overview/ReviewPlanOverview';
export { ReviewPlanDeleteDialog } from './ui/overview/ReviewPlanDeleteDialog';
export { ReviewPlanPageShell } from './ui/pageShell/ReviewPlanPageShell';
export { ReviewPracticePageShell } from './ui/practicePage/ReviewPracticePageShell';
export { ReviewPracticePageState } from './ui/practicePage/ReviewPracticePageState';
export { ReviewPlanWorkspaceShell } from './ui/workspace/ReviewPlanWorkspaceShell';
export { ReviewPlanWorkspaceState } from './ui/workspace/ReviewPlanWorkspaceState';
