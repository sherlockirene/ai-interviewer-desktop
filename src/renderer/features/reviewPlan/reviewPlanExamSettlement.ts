import {
  selectReviewPlanVersionExamResults,
  settleReviewPlanExamFromAttempts,
} from 'renderer/application/domain/reviewPlan/ReviewPlanTrainingPath';
import type { ReviewPlanFacade } from 'renderer/facade/domain/ReviewPlanFacade';
import type {
  ReviewPlanExamResult,
  ReviewPlanVersionBundle,
} from 'shared/review-plan/types';

type ReviewPlanExamSettlementFacade = Pick<
  ReviewPlanFacade,
  'listPracticeAttempts' | 'listExamResults' | 'saveExamResult'
>;

/** 独立考试页与总览内联入口共用的结算输入。 */
export interface SettleAndSaveReviewPlanExamInput {
  /** 读取和保存考试事实的计划 IO。 */
  facade: ReviewPlanExamSettlementFacade;
  /** 当前计划与版本。 */
  planId: string;
  planVersionId: string;
  /** 当前会话锁定的全卡考试顺序。 */
  examCardIds: readonly string[];
  /** 计划全集，用于累计通过率。 */
  planCardIds: readonly string[];
  /** 计划标记的高优先级卡。 */
  highPriorityCardIds: readonly string[];
  /** 当前考试会话的稳定标识和时间边界。 */
  examId: string;
  completedAt: number;
  sessionStartedAt: number;
  /** 允许调用方显式指定计划标准；未传时使用领域默认值。 */
  minimumPassRate?: number;
}

/**
 * 统一读取考试会话事实、结算并持久化结果。
 *
 * 入口只负责提供冻结的卡片集合和会话边界，不再各自实现历史筛选与保存顺序。
 */
export const settleAndSaveReviewPlanExam = async (
  input: SettleAndSaveReviewPlanExamInput
): Promise<ReviewPlanExamResult> => {
  const attempts = (
    await Promise.all(
      input.examCardIds.map(cardId => input.facade.listPracticeAttempts(cardId))
    )
  ).flat();
  const previousExamResults = selectReviewPlanVersionExamResults(
    await input.facade.listExamResults(input.planId),
    input.planVersionId
  );
  const latestExamResult = previousExamResults.toSorted(
    (left, right) => right.completedAt - left.completedAt
  )[0];
  const result = settleReviewPlanExamFromAttempts({
    examId: input.examId,
    completedAt: input.completedAt,
    examCardIds: input.examCardIds,
    planCardIds: input.planCardIds,
    retainedPassedCardIds: latestExamResult?.passedCardIds,
    highPriorityCardIds: input.highPriorityCardIds,
    minimumPassRate: input.minimumPassRate,
    attempts,
    scope: {
      planId: input.planId,
      planVersionId: input.planVersionId,
      sessionStartedAt: input.sessionStartedAt,
    },
  });
  return input.facade.saveExamResult(input.planId, input.planVersionId, result);
};

/** 从当前版本卡片提取考试所需的计划标记。 */
export const getReviewPlanExamCardFacts = (
  bundle: ReviewPlanVersionBundle
): Pick<
  SettleAndSaveReviewPlanExamInput,
  'planCardIds' | 'highPriorityCardIds'
> => ({
  planCardIds: bundle.cards.map(card => card.cardId),
  highPriorityCardIds: bundle.cards
    .filter(card => card.priority === 'high')
    .map(card => card.cardId),
});
