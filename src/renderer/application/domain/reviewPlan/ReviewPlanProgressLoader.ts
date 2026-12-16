// 从复习持久化边界装载总览所需事实，不在页面组件内重复拼装查询。
import type { CardReviewMetadata } from 'renderer/application/domain/replay/review/types';
import type { ReviewPlanFacade } from 'renderer/facade/domain/ReviewPlanFacade';
import { selectReviewPlanVersionExamResults } from './ReviewPlanTrainingPath';
import type {
  CardMemoryState,
  CardReviewLog,
  PracticeAttempt,
  ReviewPlanExamResult,
  ReviewPlanVersionBundle,
} from 'shared/review-plan/types';

/** 复习总览可确定性聚合的持久化事实。 */
export interface ReviewPlanProgressFacts {
  /** 所有选中计划卡片的真实练习记录。 */
  attempts: PracticeAttempt[];
  /** 按练习标识索引的可用 AI 单卡复盘。 */
  reviewsByAttemptId: Record<string, CardReviewMetadata>;
  /** 所有选中计划卡片的 FSRS 记忆状态。 */
  memoryStates: CardMemoryState[];
  /** 所有选中计划卡片的不可变 FSRS 状态迁移日志。 */
  reviewLogs: CardReviewLog[];
  /** 按计划标识索引的模拟考试历史。 */
  examResultsByPlanId: Record<string, ReviewPlanExamResult[]>;
}

/** 一次装载当前页面所有计划的练习、复盘与调度事实。 */
export const loadReviewPlanProgress = async (
  /** 复习计划持久化边界。 */ facade: ReviewPlanFacade,
  /** 当前页面已经恢复出的计划版本。 */ bundles: ReviewPlanVersionBundle[]
): Promise<ReviewPlanProgressFacts> => {
  const cardIds = [
    ...new Set(
      bundles.flatMap(bundle => bundle.cards.map(card => card.cardId))
    ),
  ];
  const attempts = (
    await Promise.all(
      cardIds.map(cardId => facade.listPracticeAttempts(cardId))
    )
  ).flat();
  const uniqueAttempts = [
    ...new Map(attempts.map(attempt => [attempt.id, attempt])).values(),
  ];
  const reviewEntries = await Promise.all(
    uniqueAttempts.flatMap(attempt =>
      attempt.aiReviewArtifactId
        ? [
            facade.getArtifact(attempt.aiReviewArtifactId).then(artifact => {
              if (
                artifact?.kind !== 'attempt_review' ||
                !isCardReviewMetadata(artifact.payload)
              )
                return undefined;
              return [attempt.id, artifact.payload] as const;
            }),
          ]
        : []
    )
  );
  const planIds = [...new Set(bundles.map(bundle => bundle.plan.id))];
  const examEntries = await Promise.all(
    planIds.map(async planId => {
      const results = await facade.listExamResults(planId);
      const currentBundle = bundles.find(bundle => bundle.plan.id === planId);
      return [
        planId,
        currentBundle
          ? selectReviewPlanVersionExamResults(
              results,
              currentBundle.version.id
            )
          : results,
      ] as const;
    })
  );
  return {
    attempts: uniqueAttempts,
    reviewsByAttemptId: Object.fromEntries(
      reviewEntries.filter(
        (entry): entry is readonly [string, CardReviewMetadata] =>
          entry !== undefined
      )
    ),
    memoryStates:
      cardIds.length > 0 ? await facade.listCardMemoryStates(cardIds) : [],
    reviewLogs:
      cardIds.length > 0 ? await facade.listCardReviewLogs(cardIds) : [],
    examResultsByPlanId: Object.fromEntries(examEntries),
  };
};

const isCardReviewMetadata = (
  /** 从通用 AI 产物仓库读取的未知 payload。 */ value: unknown
): value is CardReviewMetadata =>
  typeof value === 'object' &&
  value !== null &&
  'status' in value &&
  typeof value.status === 'string';
