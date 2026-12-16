// 使用真实练习、复盘和队列事实生成可持久化的确定性计划诊断。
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
  buildReviewPlanEvaluationFindings,
  resolvePlanDeferredCount,
} from './reviewPlanEvaluationFindings';
import { selectReviewPlanCompatibleAttempts } from './reviewPlanAttemptEvidenceSelector';

/** 计划确定性评估所需的已持久化事实。 */
export interface ReviewPlanEvaluationInput {
  /** 当前被评估的不可变计划版本。 */
  bundle: ReviewPlanVersionBundle;
  /** 当前计划卡片的真实练习记录。 */
  attempts: PracticeAttempt[];
  /** 按练习标识索引的可用 AI 单卡复盘。 */
  reviewsByAttemptId: Readonly<Record<string, CardReviewMetadata>>;
  /** 调度器最近生成的当日队列。 */
  queue?: DailyQueueSnapshot;
  /** 当前计划卡片的 FSRS 记忆状态；缺失时按空集合处理。 */
  memoryStates?: CardMemoryState[];
  /** 当前计划卡片的 FSRS 状态迁移日志；缺失时按空集合处理。 */
  reviewLogs?: CardReviewLog[];
  /** 评估窗口结束时间；测试必须显式注入。 */
  now: number;
  /** 用户明确发起时覆盖默认自动触发模式。 */
  triggerMode?: 'automatic' | 'manual';
}

/** 使用稳定顺序生成不依赖运行时随机数的短指纹。 */
const fingerprint = (/** 已稳定序列化的评估事实。 */ value: string) => {
  let hash = 2_166_136_261;
  for (const character of value) {
    hash ^= character.charCodeAt(0);
    hash = Math.imul(hash, 16_777_619);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
};

/** 从真实业务事实生成可去重、可落库的确定性计划评估。 */
export const evaluateReviewPlanDeterministically = (
  /** 当前计划版本、练习、复盘和队列事实。 */ input: ReviewPlanEvaluationInput
): ReviewPlanEvaluation => {
  const planCardIds = new Set(input.bundle.cards.map(card => card.cardId));
  const scopedInput: ReviewPlanEvaluationInput = {
    ...input,
    memoryStates: (input.memoryStates ?? []).filter(state =>
      planCardIds.has(state.cardId)
    ),
    reviewLogs: (input.reviewLogs ?? []).filter(log =>
      planCardIds.has(log.cardId)
    ),
  };
  const attempts = selectReviewPlanCompatibleAttempts({
    bundle: scopedInput.bundle,
    attempts: scopedInput.attempts,
  });
  const findings = buildReviewPlanEvaluationFindings(scopedInput, attempts);
  const inputFingerprint = fingerprint(
    JSON.stringify({
      planVersionId: input.bundle.version.id,
      attempts: attempts.map(attempt => [
        attempt.id,
        attempt.cardId,
        attempt.selfRating,
        attempt.aiReviewArtifactId ?? null,
        attempt.completedAt ?? attempt.startedAt,
      ]),
      memoryStates: (scopedInput.memoryStates ?? []).map(state => [
        state.cardId,
        state.dueAt,
        state.stability,
        state.difficulty,
        state.repetitions,
        state.lapses,
        state.version,
      ]),
      reviewLogs: (scopedInput.reviewLogs ?? []).map(log => [
        log.id,
        log.cardId,
        log.attemptId,
        log.rating,
        log.reviewedAt,
        log.stateAfter.version,
      ]),
      deferredCount: resolvePlanDeferredCount(input),
      queueRuleVersion: input.queue?.ruleVersion ?? null,
      findings: findings.map(item => ({
        id: item.diagnosis.id,
        evidence: item.trigger.evidence.map(evidence =>
          evidence.kind === 'metric'
            ? [evidence.metricId, evidence.value]
            : evidence.kind === 'practice_attempt'
              ? ['attempt', evidence.attemptId]
              : ['card', evidence.cardId]
        ),
      })),
    })
  );
  return {
    id: `review-plan-evaluation:${input.bundle.plan.id}:${inputFingerprint}`,
    planId: input.bundle.plan.id,
    planVersionId: input.bundle.version.id,
    windowStartAt:
      attempts[0]?.completedAt ??
      attempts[0]?.startedAt ??
      input.bundle.version.createdAt,
    windowEndAt: input.now,
    evaluatedAttemptIds: attempts.map(attempt => attempt.id),
    diagnoses: findings.map(item => item.diagnosis),
    triggerMode: input.triggerMode ?? 'automatic',
    triggerReasons: findings.map(item => item.trigger),
    aiStatus: 'not_requested',
    inputFingerprint,
    createdAt: input.now,
  };
};
