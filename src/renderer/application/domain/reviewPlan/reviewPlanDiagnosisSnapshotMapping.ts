// 把既有复盘与确定性进度映射为计划级 AI 诊断字段。

import type { CardReviewMetadata } from 'renderer/application/domain/replay/review/types';
import { REVIEW_DIMENSION_DEFINITIONS } from 'renderer/application/domain/replay/scoring';
import type {
  DailyQueueItem,
  PracticeAttempt,
  ReviewPlanDiagnosisEvidenceRef,
  ReviewPlanDiagnosisTaskInput,
  ReviewPlanEvaluation,
  ReviewPlanVersionBundle,
} from 'shared/review-plan/types';
import type { ReviewPlanProgressAggregation } from './reviewPlanProgressAggregation';

/** 一个经过完整对象选择的卡片证据。 */
export type ReviewPlanDiagnosisMappedCard =
  ReviewPlanDiagnosisTaskInput['evidenceCards'][number];

const uniqueText = (/** 可能重复或为空的文本。 */ values: unknown[]) => [
  ...new Set(
    values.flatMap(value =>
      typeof value === 'string' && value.trim() ? [value.trim()] : []
    )
  ),
];

/** 从既有单卡复盘抽取已经结构化的评分和改进信息。 */
export const mapReviewPlanDiagnosisAttempt = (
  /** 当前版本内的一次练习。 */ attempt: PracticeAttempt,
  /** 该练习已有的单卡复盘。 */ review: CardReviewMetadata | undefined,
  /** 稳定练习短编号。 */ attemptRef: ReviewPlanDiagnosisEvidenceRef
): ReviewPlanDiagnosisTaskInput['evidenceCards'][number]['attempts'][number] => {
  const details = REVIEW_DIMENSION_DEFINITIONS.flatMap(definition => {
    const detail = review?.dimensions?.[definition.id]?.detail;
    return detail ? [detail] : [];
  });
  const gaps = uniqueText([
    ...details.map(detail => detail.gap),
    review?.globalDetail?.gap,
  ]);
  const improvementActions = uniqueText([
    ...details.map(detail => detail.improvementAction),
    review?.globalDetail?.improvementAction,
  ]);
  const dimensions = review?.scoreProfile?.dimensions;
  return {
    attemptRef,
    mode:
      attempt.practiceMode === 'exam'
        ? 'scheduled'
        : attempt.practiceMode === 'consolidation'
          ? 'reinforcement'
          : (attempt.practiceMode ?? 'scheduled'),
    ...(attempt.selfRating ? { selfRating: attempt.selfRating } : {}),
    ...(typeof review?.scoreProfile?.totalScore === 'number'
      ? { aiTotalScore: review.scoreProfile.totalScore }
      : {}),
    ...(dimensions
      ? {
          dimensionScores: Object.fromEntries(
            REVIEW_DIMENSION_DEFINITIONS.map(({ id }) => [
              id,
              dimensions[id].score,
            ])
          ),
        }
      : {}),
    ...(review?.overall?.summary?.trim()
      ? { reviewSummary: review.overall.summary.trim() }
      : {}),
    ...(gaps.length > 0 ? { gaps } : {}),
    ...(improvementActions.length > 0 ? { improvementActions } : {}),
  };
};

const readTriggerMetric = (
  /** 一个确定性触发事实。 */ trigger: ReviewPlanEvaluation['triggerReasons'][number],
  /** 需要读取的稳定指标标识。 */ metricId: string
): number | undefined => {
  const evidence = trigger.evidence.find(
    item => item.kind === 'metric' && item.metricId === metricId
  );
  return evidence?.kind === 'metric' ? evidence.value : undefined;
};

/** 把原因码翻译为弱模型也能理解的确定性事实，不引入新的推理。 */
const buildTriggerFactSummary = (
  /** 一个确定性触发事实。 */ trigger: ReviewPlanEvaluation['triggerReasons'][number]
): string | undefined => {
  switch (trigger.code) {
    case 'repeated_difficulty':
      return '至少一张卡最近两次自评为“重来”或“困难”。';
    case 'stage_stagnation': {
      const inactiveDays = readTriggerMetric(trigger, 'inactive_days');
      return inactiveDays === undefined
        ? '当前阶段已有一段时间没有新增有效练习。'
        : `当前阶段已有 ${inactiveDays} 天没有新增有效练习。`;
    }
    case 'queue_overload': {
      const deferredCount = readTriggerMetric(trigger, 'deferred_card_count');
      return deferredCount === undefined
        ? '部分候选卡因每日时间预算被顺延。'
        : `有 ${deferredCount} 张候选卡因每日时间预算被顺延。`;
    }
    case 'plan_overdue': {
      const elapsedDays = readTriggerMetric(trigger, 'plan_elapsed_days');
      const durationDays = readTriggerMetric(trigger, 'plan_duration_days');
      const overdueCount = readTriggerMetric(trigger, 'overdue_card_count');
      if (elapsedDays !== undefined && durationDays !== undefined) {
        return `计划已执行 ${elapsedDays} 天，原定 ${durationDays} 天${overdueCount ? `，另有 ${overdueCount} 张卡逾期` : ''}。`;
      }
      return '当前计划已超过原定周期。';
    }
    case 'ai_score_decline': {
      const decline = readTriggerMetric(trigger, 'ai_score_decline');
      return decline === undefined
        ? '近期 AI 评分相较此前出现明显回落。'
        : `近期两次平均 AI 评分比此前两次下降 ${decline} 分。`;
    }
    case 'ai_coverage_gap': {
      const coverage = readTriggerMetric(trigger, 'ai_review_coverage');
      return coverage === undefined
        ? '部分完成态练习缺少可用的 AI 单卡复盘。'
        : `当前只有 ${coverage}% 的完成态练习包含可用 AI 单卡复盘。`;
    }
    case 'progress_checkpoint': {
      const count = readTriggerMetric(trigger, 'completed_attempt_count');
      return count === undefined
        ? '当前版本已有有效练习证据持续积累。'
        : `当前版本已完成 ${count} 次有效练习。`;
    }
    case 'manual_request':
      return '用户主动请求重新生成本轮计划诊断。';
    default:
      return undefined;
  }
};

/** 组装一次完整、可直接 JSON 序列化的诊断输入。 */
export const createReviewPlanDiagnosisSnapshot = (input: {
  /** 当前不可变计划版本。 */
  bundle: ReviewPlanVersionBundle;
  /** 当前确定性评估。 */
  evaluation: ReviewPlanEvaluation;
  /** 当前版本的确定性进度聚合。 */
  progress: ReviewPlanProgressAggregation;
  /** 真实阶段标识到短编号的映射。 */
  stageRefById: ReadonlyMap<string, ReviewPlanDiagnosisEvidenceRef>;
  /** 真实卡片标识到短编号的映射。 */
  cardRefById: ReadonlyMap<string, ReviewPlanDiagnosisEvidenceRef>;
  /** 真实练习标识到短编号的映射。 */
  attemptRefById: ReadonlyMap<string, ReviewPlanDiagnosisEvidenceRef>;
  /** 稳定指标标识到短编号的映射。 */
  metricRefById: ReadonlyMap<string, ReviewPlanDiagnosisEvidenceRef>;
  /** 当前计划在今日队列中的条目。 */
  planQueueItems: DailyQueueItem[];
  /** 当前版本已经执行的自然日数。 */
  elapsedDays: number;
  /** 当前预算已经接受的完整卡片证据。 */
  evidenceCards: ReviewPlanDiagnosisMappedCard[];
  /** 预算选择前可用的完整卡片数。 */
  availableCardCount: number;
  /** 当前版本内可用的完成态练习数。 */
  availableAttemptCount: number;
  /** 经过触发器优先级抽样后、预算裁剪前保留的练习数。 */
  policySelectedAttemptCount: number;
  /** 当前队列因每日预算顺延的数量。 */
  deferredCount: number;
}): ReviewPlanDiagnosisTaskInput => {
  const includedAttemptCount = input.evidenceCards.reduce(
    (total, card) => total + card.attempts.length,
    0
  );
  const budgetLimited = input.evidenceCards.length < input.availableCardCount;
  const selectionLimited =
    input.policySelectedAttemptCount < input.availableAttemptCount;
  const selectionReason = budgetLimited
    ? selectionLimited
      ? 'budget_and_priority'
      : 'budget'
    : selectionLimited
      ? 'priority_sampling'
      : undefined;
  const allowedRefs = new Set<string>([
    ...input.stageRefById.values(),
    ...input.metricRefById.values(),
    ...input.evidenceCards.flatMap(card => [
      card.cardRef,
      ...card.attempts.map(attempt => attempt.attemptRef),
    ]),
  ]);
  return {
    plan: {
      title: input.bundle.version.title,
      goal: input.bundle.version.goal,
      durationDays: input.bundle.version.durationDays,
      dailyMinutes: input.bundle.version.dailyMinutes,
      intensity: input.bundle.version.intensity,
      elapsedDays: input.elapsedDays,
      remainingDays: Math.max(
        0,
        input.bundle.version.durationDays - input.elapsedDays
      ),
    },
    execution: {
      planProgress: input.progress.planProgress,
      stageTargetProgress: input.progress.stageTargetProgress,
      todayScheduledCount: input.progress.todayScheduleCount,
      todayCompletedCount: input.progress.completedTodayCount,
      aiReviewCoverage: input.progress.aiCoverage,
      coverage: input.progress.masterySnapshot.coverage,
      mastery: input.progress.masterySnapshot.mastery,
      weakCardRate: input.progress.masterySnapshot.weakCardRate,
      spacedRecallCoverage: input.progress.masterySnapshot.spacedRecallCoverage,
      riskCardCount: input.progress.masterySnapshot.riskCardIds.length,
      memoryCounts: input.progress.memoryCounts,
      queue: {
        readyCount: input.planQueueItems.filter(
          item => item.availability === 'ready'
        ).length,
        laterCount: input.planQueueItems.filter(
          item => item.availability === 'later'
        ).length,
        deferredCount:
          input.planQueueItems.length > 0 ? input.deferredCount : 0,
        overdueCount: input.planQueueItems.filter(item =>
          item.reasonCodes.includes('overdue')
        ).length,
      },
    },
    stages: input.progress.stageProgress.map(item => ({
      stageRef: input.stageRefById.get(item.stage.id) ?? 'S1',
      title: item.stage.title,
      ...(item.stage.policy
        ? {
            stageTemplate: item.stage.policy.template,
            scope: item.stage.policy.scope,
          }
        : {}),
      objective: item.stage.objective,
      kind: item.stage.kind,
      status: item.status,
      progressPercent: item.progressPercent,
      rules: item.ruleEvaluations.map(({ rule, evaluation }) => ({
        type: rule.type,
        currentValue: evaluation.currentValue,
        targetValue: evaluation.targetValue,
        satisfied: evaluation.satisfied,
      })),
      policyGates: item.policyEvaluations.map(evaluation => ({
        type: evaluation.gate,
        currentValue: evaluation.currentValue,
        targetValue: evaluation.targetValue,
        satisfied: evaluation.satisfied,
      })),
    })),
    requiredFindings: input.evaluation.triggerReasons.flatMap(trigger => {
      const factSummary = buildTriggerFactSummary(trigger);
      const evidenceRefs = trigger.evidence.flatMap(evidence => {
        const ref =
          evidence.kind === 'card'
            ? input.cardRefById.get(evidence.cardId)
            : evidence.kind === 'practice_attempt'
              ? input.attemptRefById.get(evidence.attemptId)
              : input.metricRefById.get(evidence.metricId);
        return ref && allowedRefs.has(ref) ? [ref] : [];
      });
      if (evidenceRefs.length === 0) return [];
      return {
        code: trigger.code,
        fact: factSummary ?? trigger.code,
        evidenceRefs,
      };
    }),
    evidenceCards: input.evidenceCards,
    inputCompleteness: {
      availableCardCount: input.availableCardCount,
      includedCardCount: input.evidenceCards.length,
      availableAttemptCount: input.availableAttemptCount,
      includedAttemptCount,
      budgetLimited,
      selectionLimited,
      ...(selectionReason ? { selectionReason } : {}),
    },
  };
};
