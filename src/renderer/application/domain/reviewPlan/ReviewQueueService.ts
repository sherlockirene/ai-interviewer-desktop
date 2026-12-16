// 根据计划版本与全局记忆状态生成可解释的确定性今日队列。
import type { CardReviewMetadata } from 'renderer/application/domain/replay/review/types';
import type {
  CardMemoryState,
  CardReviewLog,
  DailyQueueSnapshot,
  PracticeAttempt,
  ReviewPlanExamResult,
  ReviewPlanVersionBundle,
} from 'shared/review-plan/types';
import {
  type ReviewQueueCandidateCollection,
  collectReviewQueueCandidates,
} from './ReviewQueueCandidateBuilder';
import { projectReviewQueueItems } from './ReviewQueueItemMapper';

/** 生成某日队列所需的确定性输入。 */
export interface GenerateDailyReviewQueueInput {
  /** 队列所属本地日期，格式为 YYYY-MM-DD。 */
  queueDate: string;
  /** 本地当天开始时间。 */
  dayStartsAt: number;
  /** 本地当天结束时间。 */
  dayEndsAt: number;
  /** 当前队列生成时间。 */
  generatedAt: number;
  /** 所有计划的当前版本，只消费 active 计划。 */
  bundles: ReviewPlanVersionBundle[];
  /** 计划卡片对应的全局记忆状态。 */
  memoryStates: CardMemoryState[];
  /** 用于确定当前重点阶段的真实练习记录。 */
  attempts?: PracticeAttempt[];
  /** 用于评估阶段 AI 分数与覆盖率的真实复盘产物。 */
  reviewsByAttemptId?: Readonly<Record<string, CardReviewMetadata>>;
  /** 用于评估正式到期完成的不可变 FSRS 日志。 */
  reviewLogs?: CardReviewLog[];
  /** 各计划已经结算的考试记录；考试动作不转换为卡片队列项。 */
  examResultsByPlanId?: Readonly<
    Record<string, readonly ReviewPlanExamResult[]>
  >;
  /** 当日最多引入的新卡数量。 */
  maximumNewCards?: number;
  /** 当日队列最多容纳的卡片总数。 */
  maximumCards?: number;
}

export { resolveDailyQueuePracticeMode } from './ReviewQueueItemMapper';

/** 生成不包含 AI 决策的确定性今日队列快照。 */
export const generateDailyReviewQueue = (
  /** 计划、记忆状态和本地日期边界。 */ input: GenerateDailyReviewQueueInput
): DailyQueueSnapshot => {
  const collection: ReviewQueueCandidateCollection =
    collectReviewQueueCandidates(input);
  const projection = projectReviewQueueItems(input, collection);

  return {
    id: `review-queue:${input.queueDate}`,
    queueDate: input.queueDate,
    items: projection.items,
    candidateCount: projection.candidateCount,
    deferredCount: projection.deferredCount,
    generatedAt: input.generatedAt,
    ruleVersion: projection.ruleVersion,
  };
};
