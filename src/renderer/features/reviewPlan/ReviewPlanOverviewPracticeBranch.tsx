import type {
  DailyQueueItem,
  ReviewPlanVersionBundle as ReviewPlanVersionBundleType,
  ReviewPracticeMode,
} from 'shared/review-plan/types';
import type { selectReviewPlanOverviewPracticeRouteState } from './ReviewPlanOverviewPracticeRouteState';
// 总览专注路由的智能分支：冻结队列、阶段门控和推进副作用集中于此。
import type { ReviewPlanPracticeAdvanceOptions } from './ReviewPlanPracticeAdvance';
import { createReviewPlanPracticeAdvance } from './ReviewPlanPracticeAdvance';
import { ReviewPlanPracticeRoute } from './ReviewPlanPracticeRoute';

type PracticeRouteState = ReturnType<
  typeof selectReviewPlanOverviewPracticeRouteState
>;

/** 总览进入专注页所需的数据与副作用端口。 */
export interface ReviewPlanOverviewPracticeBranchProps {
  /** 当前 URL 练习模式。 */
  practiceMode: ReviewPracticeMode;
  /** 当前 URL 卡片。 */
  practiceCardId: string;
  /** 当前计划快照。 */
  selected?: ReviewPlanVersionBundleType;
  /** 已由父容器完成准入判断的路由状态。 */
  route: PracticeRouteState;
  /** 考试结算所需的 Facade 端口。 */
  facade: ReviewPlanPracticeAdvanceOptions['facade'];
  /** 刷新真实计划事实。 */
  loadSafely: () => Promise<unknown>;
  /** 记录刚完成的正式 Attempt。 */
  onFreshAttempt: (attemptId: string) => void;
  /** 考试会话开始时间。 */
  practiceSessionStartedAt?: number;
  /** 更新 URL 中的冻结队列。 */
  setParams: ReviewPlanPracticeAdvanceOptions['setParams'];
  /** 当前刷新快照中的队列项。 */
  queueItems: readonly Pick<
    DailyQueueItem,
    'id' | 'cardId' | 'practiceMode' | 'recommendation' | 'availability'
  >[];
}

/**
 * 只在当前 URL 允许进入专注页时渲染路由；普通总览不会复制这套准入判断。
 */
export const ReviewPlanOverviewPracticeBranch = ({
  practiceMode,
  practiceCardId,
  selected,
  route,
  facade,
  loadSafely,
  onFreshAttempt,
  practiceSessionStartedAt,
  setParams,
  queueItems,
}: ReviewPlanOverviewPracticeBranchProps) => {
  if (!selected) return null;

  const onAdvance = createReviewPlanPracticeAdvance({
    currentPracticeMode: route.currentPracticeMode,
    currentQueueIndex: route.currentQueueIndex,
    facade,
    loadSafely,
    onFreshAttempt,
    practiceMode,
    practiceSessionStartedAt,
    selectedBundle: selected,
    selectedPlanId: selected.plan.id,
    selectedPlanVersionId: selected.version.id,
    selectedQueueCardIds: route.selectedQueueCardIds,
    setParams,
    queueItems,
  });

  return (
    <ReviewPlanPracticeRoute
      baselineScore={
        selected.cards.find(card => card.cardId === practiceCardId)
          ?.baselineScore
      }
      cardId={practiceCardId}
      currentPracticeMode={route.currentPracticeMode}
      currentQueueIndex={route.currentQueueIndex}
      interactionMode={route.isDetail ? 'detail' : 'practice'}
      onAdvance={onAdvance}
      onBackToOverview={() => setParams({ planId: selected.plan.id })}
      planId={selected.plan.id}
      planVersionId={selected.version.id}
      queueCardIds={route.selectedQueueCardIds}
      requiresAiReviewForStage={route.requiresAiReview}
    />
  );
};
