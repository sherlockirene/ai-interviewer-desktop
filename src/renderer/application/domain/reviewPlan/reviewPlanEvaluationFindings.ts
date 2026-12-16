// 将计划事实翻译为带来源和证据的确定性诊断项。
import type { CardReviewMetadata } from 'renderer/application/domain/replay/review/types';
import type {
  PracticeAttempt,
  ReviewPlanDiagnosis,
  ReviewPlanEvaluationTrigger,
} from 'shared/review-plan/types';
import type { ReviewPlanEvaluationInput } from './ReviewPlanEvaluationService';
import { aggregateReviewPlanProgress } from './reviewPlanProgressAggregation';

const DAY_MS = 86_400_000;

/** 一条同时用于触发记录和用户诊断的确定性发现。 */
interface ReviewPlanEvaluationFinding {
  /** 程序路由消费的触发事实。 */
  trigger: ReviewPlanEvaluationTrigger;
  /** 总览直接展示的证据化诊断。 */
  diagnosis: ReviewPlanDiagnosis;
}

/** 只返回与当前计划有关的全局队列顺延事实。 */
export const resolvePlanDeferredCount = (
  /** 当前完整评估输入。 */ input: ReviewPlanEvaluationInput
): number =>
  input.queue?.items.some(item => item.planIds.includes(input.bundle.plan.id))
    ? (input.queue.deferredCount ?? 0)
    : 0;

/** 计划超过原定周期且仍处于活动状态时生成生命周期诊断。 */
const buildPlanOverdue = (
  /** 当前完整评估输入。 */ input: ReviewPlanEvaluationInput
): ReviewPlanEvaluationFinding[] => {
  if (input.bundle.plan.status !== 'active') return [];
  const elapsedDays = Math.max(
    0,
    Math.floor((input.now - input.bundle.version.createdAt) / DAY_MS)
  );
  if (elapsedDays <= input.bundle.version.durationDays) return [];
  const overdueCount =
    input.queue?.items.filter(
      item =>
        item.planIds.includes(input.bundle.plan.id) &&
        item.reasonCodes.includes('overdue')
    ).length ?? 0;
  const evidence = [
    {
      kind: 'metric' as const,
      metricId: 'plan_elapsed_days',
      value: elapsedDays,
    },
    {
      kind: 'metric' as const,
      metricId: 'plan_duration_days',
      value: input.bundle.version.durationDays,
    },
    ...(overdueCount > 0
      ? [
          {
            kind: 'metric' as const,
            metricId: 'overdue_card_count',
            value: overdueCount,
          },
        ]
      : []),
  ];
  return [
    {
      trigger: { code: 'plan_overdue', tone: 'watch', evidence },
      diagnosis: {
        id: 'plan-overdue',
        kind: 'plan_overdue',
        title: '计划已超过原定周期',
        detail: `当前计划已执行 ${elapsedDays} 天，超过原定周期（${input.bundle.version.durationDays} 天）；${overdueCount > 0 ? `仍有 ${overdueCount} 张卡逾期，` : ''}建议先完成当前计划收尾，再决定顺延或调整。`,
        tone: 'watch',
        source: 'scheduler',
        evidence,
      },
    },
  ];
};

/** 生成连续困难诊断；同一卡最近两次均困难才触发。 */
const buildRepeatedDifficulty = (
  /** 当前版本内的完成态练习。 */ attempts: PracticeAttempt[]
): ReviewPlanEvaluationFinding[] => {
  const byCard = new Map<string, PracticeAttempt[]>();
  for (const attempt of attempts) {
    const values = byCard.get(attempt.cardId) ?? [];
    values.push(attempt);
    byCard.set(attempt.cardId, values);
  }
  const results: ReviewPlanEvaluationFinding[] = [];
  for (const [cardId, values] of byCard) {
    const latest = values.slice(-2);
    if (
      latest.length < 2 ||
      !latest.every(attempt =>
        attempt.selfRating
          ? ['again', 'hard'].includes(attempt.selfRating)
          : false
      )
    )
      continue;
    const evidence = [
      ...latest.map(attempt => ({
        kind: 'practice_attempt' as const,
        attemptId: attempt.id,
      })),
      { kind: 'card' as const, cardId },
    ];
    results.push({
      trigger: { code: 'repeated_difficulty', tone: 'focus', evidence },
      diagnosis: {
        id: `repeated-difficulty:${cardId}`,
        kind: 'repeated_difficulty',
        title: '这张卡连续复习仍然吃力',
        detail:
          '最近两次正式复习都选择了“重来”或“困难”，建议先回到证据和表达结构再继续巩固。',
        tone: 'focus',
        source: 'aggregate',
        evidence,
      },
    });
  }
  return results;
};

/** 从真实顺延数量生成队列负载诊断。 */
const buildQueueOverload = (
  /** 当前完整评估输入。 */ input: ReviewPlanEvaluationInput
): ReviewPlanEvaluationFinding[] => {
  const deferredCount = resolvePlanDeferredCount(input);
  if (deferredCount <= 0) return [];
  const evidence = [
    {
      kind: 'metric' as const,
      metricId: 'deferred_card_count',
      value: deferredCount,
    },
  ];
  return [
    {
      trigger: { code: 'queue_overload', tone: 'watch', evidence },
      diagnosis: {
        id: 'queue-overload',
        kind: 'queue_overload',
        title: '今日负担已触发顺延保护',
        detail: `有 ${deferredCount} 张候选卡因每日时间预算顺延，系统会保留顺序并在后续队列继续安排。`,
        tone: 'watch',
        source: 'scheduler',
        evidence,
      },
    },
  ];
};

/** 在至少三次练习后报告真实 AI 复盘覆盖缺口。 */
const buildAiCoverageGap = (
  /** 当前版本内完成态练习。 */ attempts: PracticeAttempt[],
  /** 已解析的单卡 AI 复盘。 */ reviews: Readonly<
    Record<string, CardReviewMetadata>
  >
): ReviewPlanEvaluationFinding[] => {
  if (attempts.length < 3) return [];
  const readyCount = attempts.filter(
    attempt => reviews[attempt.id]?.status === 'ready'
  ).length;
  const coverage = Math.round((readyCount / attempts.length) * 100);
  if (coverage >= 70) return [];
  const evidence = [
    {
      kind: 'metric' as const,
      metricId: 'ai_review_coverage',
      value: coverage,
    },
  ];
  return [
    {
      trigger: { code: 'ai_coverage_gap', tone: 'watch', evidence },
      diagnosis: {
        id: 'ai-coverage-gap',
        kind: 'ai_coverage_gap',
        title: '跨练习判断缺少足够 AI 复盘',
        detail: `当前只有 ${coverage}% 的完成态练习包含可用 AI 复盘；自评和排期仍有效，但能力趋势的解释会受限。`,
        tone: 'watch',
        source: 'aggregate',
        evidence,
      },
    },
  ];
};

/** 当前阶段已有练习但三天未新增证据时生成停滞诊断。 */
const buildStageStagnation = (
  /** 当前完整评估输入。 */ input: ReviewPlanEvaluationInput,
  /** 当前版本内完成态练习。 */ attempts: PracticeAttempt[]
): ReviewPlanEvaluationFinding[] => {
  if (input.bundle.plan.status !== 'active' || attempts.length === 0) return [];
  const progress = aggregateReviewPlanProgress({
    bundle: input.bundle,
    attempts,
    reviewsByAttemptId: input.reviewsByAttemptId,
    queue: input.queue,
    memoryStates: input.memoryStates,
    reviewLogs: input.reviewLogs,
    now: input.now,
  });
  const activeStage =
    progress.activeStageIndex >= 0
      ? progress.stageProgress[progress.activeStageIndex]
      : undefined;
  if (!activeStage) return [];
  const stageCardIds = new Set(
    activeStage.stage.policy?.scope === 'all_cards'
      ? input.bundle.cards.map(card => card.cardId)
      : input.bundle.cards
          .filter(card => card.stageId === activeStage.stage.id)
          .map(card => card.cardId)
  );
  const latest = attempts
    .filter(attempt => stageCardIds.has(attempt.cardId))
    .at(-1);
  if (!latest) return [];
  const inactiveDays = Math.floor(
    (input.now - (latest.completedAt ?? latest.startedAt)) / DAY_MS
  );
  if (inactiveDays < 3) return [];
  const evidence = [
    { kind: 'practice_attempt' as const, attemptId: latest.id },
    { kind: 'metric' as const, metricId: 'inactive_days', value: inactiveDays },
  ];
  return [
    {
      trigger: { code: 'stage_stagnation', tone: 'watch', evidence },
      diagnosis: {
        id: `stage-stagnation:${activeStage.stage.id}`,
        kind: 'stage_stagnation',
        title: '当前阶段连续多日没有新增证据',
        detail: `“${activeStage.stage.title}”已有 ${inactiveDays} 天没有完成新的有效练习，建议从当前阶段卡片恢复推进。`,
        tone: 'watch',
        source: 'aggregate',
        evidence,
      },
    },
  ];
};

/** 最近两次真实 AI 分数较前两次明显下降时生成趋势诊断。 */
const buildAiScoreDecline = (
  /** 当前版本内完成态练习。 */ attempts: PracticeAttempt[],
  /** 已解析的单卡 AI 复盘。 */ reviews: Readonly<
    Record<string, CardReviewMetadata>
  >
): ReviewPlanEvaluationFinding[] => {
  const scored = attempts.flatMap(attempt => {
    const score = reviews[attempt.id]?.scoreProfile?.totalScore;
    return typeof score === 'number' ? [{ attempt, score }] : [];
  });
  if (scored.length < 4) return [];
  const latest = scored.slice(-4);
  const previousAverage = Math.round((latest[0].score + latest[1].score) / 2);
  const currentAverage = Math.round((latest[2].score + latest[3].score) / 2);
  const decline = previousAverage - currentAverage;
  if (decline < 10) return [];
  const evidence = [
    ...latest.map(item => ({
      kind: 'practice_attempt' as const,
      attemptId: item.attempt.id,
    })),
    { kind: 'metric' as const, metricId: 'ai_score_decline', value: decline },
  ];
  return [
    {
      trigger: { code: 'ai_score_decline', tone: 'focus', evidence },
      diagnosis: {
        id: 'ai-score-decline',
        kind: 'ai_score_decline',
        title: '近期 AI 评分出现明显回落',
        detail: `最近两次平均分比此前两次下降 ${decline} 分，建议核对最近回答中反复丢失的证据或结构。`,
        tone: 'focus',
        source: 'aggregate',
        evidence,
      },
    },
  ];
};

/** 没有风险触发时给出有证据的稳定推进结论。 */
const buildStableProgress = (
  /** 当前版本内完成态练习。 */ attempts: PracticeAttempt[]
): ReviewPlanEvaluationFinding[] => {
  if (attempts.length === 0) return [];
  const evidence = [
    {
      kind: 'metric' as const,
      metricId: 'completed_attempt_count',
      value: attempts.length,
    },
  ];
  return [
    {
      trigger: { code: 'progress_checkpoint', tone: 'stable', evidence },
      diagnosis: {
        id: 'progress-checkpoint',
        kind: 'progress_checkpoint',
        title: '训练证据正在持续积累',
        detail: `当前版本已完成 ${attempts.length} 次有效练习，系统会继续根据新自评、复盘和排期更新诊断。`,
        tone: 'stable',
        source: 'aggregate',
        evidence,
      },
    },
  ];
};

/** 汇总全部触发规则；没有风险时只保留稳定推进结论。 */
export const buildReviewPlanEvaluationFindings = (
  /** 当前完整评估输入。 */ input: ReviewPlanEvaluationInput,
  /** 当前版本内按完成时间排序的有效练习。 */ attempts: PracticeAttempt[]
): ReviewPlanEvaluationFinding[] => {
  const findings = [
    ...buildPlanOverdue(input),
    ...buildRepeatedDifficulty(attempts),
    ...buildStageStagnation(input, attempts),
    ...buildQueueOverload(input),
    ...buildAiScoreDecline(attempts, input.reviewsByAttemptId),
    ...buildAiCoverageGap(attempts, input.reviewsByAttemptId),
  ];
  return findings.length > 0 ? findings : buildStableProgress(attempts);
};
