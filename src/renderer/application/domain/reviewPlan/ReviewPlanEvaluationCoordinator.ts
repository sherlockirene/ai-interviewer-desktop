// 协调计划确定性评估的计算、指纹去重与 SQLite 持久化。
import type { CardReviewMetadata } from 'renderer/application/domain/replay/review/types';
import type {
  CardMemoryState,
  CardReviewLog,
  DailyQueueSnapshot,
  PracticeAttempt,
  ReviewPlanEvaluation,
  ReviewPlanVersionBundle,
} from 'shared/review-plan/types';
import {
  type ReviewPlanEvaluationInput,
  evaluateReviewPlanDeterministically,
} from './ReviewPlanEvaluationService';

/** 刷新计划评估所需的领域事实与持久化端口。 */
export interface RefreshReviewPlanEvaluationInput {
  /** 当前被评估的不可变计划版本。 */
  bundle: ReviewPlanVersionBundle;
  /** 当前计划卡片的真实练习记录。 */
  attempts: PracticeAttempt[];
  /** 按练习标识索引的可用 AI 单卡复盘。 */
  reviewsByAttemptId: Readonly<Record<string, CardReviewMetadata>>;
  /** 调度器最近生成的当日队列。 */
  queue?: DailyQueueSnapshot;
  /** 当前计划卡片的 FSRS 记忆状态。 */
  memoryStates?: CardMemoryState[];
  /** 当前计划卡片的 FSRS 状态迁移日志。 */
  reviewLogs?: CardReviewLog[];
  /** 评估窗口结束时间。 */
  now: number;
  /** 读取计划最近一次持久化评估。 */
  getLatestEvaluation: (
    /** 长期计划标识。 */ planId: string
  ) => Promise<ReviewPlanEvaluation | null>;
  /** 按输入指纹幂等保存评估。 */
  saveEvaluation: (
    /** 新的确定性评估。 */ evaluation: ReviewPlanEvaluation
  ) => Promise<ReviewPlanEvaluation>;
  /** 测试可替换的纯评估函数。 */
  evaluate?: (
    /** 当前确定性评估输入。 */ input: ReviewPlanEvaluationInput
  ) => ReviewPlanEvaluation;
  /** 可选的计划 AI 增强端口；失败处理由独立诊断服务负责。 */
  enhanceEvaluation?: (
    /** 已持久化或恢复的当前评估。 */ evaluation: ReviewPlanEvaluation,
    /** 调用前读取的最近评估，用于冷却与复用。 */
    latestEvaluation: ReviewPlanEvaluation | null
  ) => Promise<ReviewPlanEvaluation>;
}

/** 刷新评估；相同指纹优先保留已经经过 AI 增强的持久化结果。 */
export const refreshReviewPlanEvaluation = async (
  /** 领域事实、时钟与持久化端口。 */ input: RefreshReviewPlanEvaluationInput
): Promise<ReviewPlanEvaluation> => {
  const evaluate = input.evaluate ?? evaluateReviewPlanDeterministically;
  const generated = evaluate({
    bundle: input.bundle,
    attempts: input.attempts,
    reviewsByAttemptId: input.reviewsByAttemptId,
    queue: input.queue,
    memoryStates: input.memoryStates,
    reviewLogs: input.reviewLogs,
    now: input.now,
  });
  const latest = await input.getLatestEvaluation(input.bundle.plan.id);
  const current =
    latest?.inputFingerprint === generated.inputFingerprint
      ? latest
      : await input.saveEvaluation(generated);
  return input.enhanceEvaluation
    ? input.enhanceEvaluation(current, latest)
    : current;
};
