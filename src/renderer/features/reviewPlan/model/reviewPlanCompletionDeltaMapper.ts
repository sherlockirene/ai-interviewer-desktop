// 将最近一次完成练习映射为总览中的单卡变化摘要。
import type { CardReviewMetadata } from 'renderer/application/domain/replay/review/types';
import { REVIEW_DIMENSION_DEFINITIONS } from 'renderer/application/domain/replay/scoring';
import type { ReviewPlanProgressAggregation } from 'renderer/application/domain/reviewPlan/reviewPlanProgressAggregation';
import type {
  CardMemoryState,
  CardReviewLog,
  ReviewPlanVersionBundle,
} from 'shared/review-plan/types';
import type { ReviewPlanOverviewDisplayModel } from './reviewPlanDisplayModels';
import {
  formatReviewPlanDateTime,
  reviewPlanModelText,
} from './reviewPlanModelText';
import {
  formatReviewPlanPolicyExplanation,
  formatReviewPlanRuleExplanation,
} from './reviewPlanStageExplanationText';
import {
  MEMORY_STAGE_LABEL,
  RATING_LABEL,
  formatScheduleTime,
} from './reviewPlanQueueMapper';

/** 最近一次完成变化映射所需的真实事实。 */
export interface MapReviewPlanCompletionDeltaInput {
  /** 当前计划结构。 */
  bundle: ReviewPlanVersionBundle;
  /** 已聚合的完成态练习和阶段证据。 */
  progress: ReviewPlanProgressAggregation;
  /** 当前卡片的 FSRS 记忆状态。 */
  memoryStates?: CardMemoryState[];
  /** 按 Attempt 标识索引的真实 AI 复盘。 */
  reviewsByAttemptId?: Readonly<Record<string, CardReviewMetadata>>;
  /** 不可变 FSRS 状态迁移日志。 */
  reviewLogs?: CardReviewLog[];
  /** 卡片真相源标题。 */
  cardTitles?: Readonly<Record<string, string>>;
  /** 刚完成并返回总览的 Attempt 标识。 */
  freshAttemptId?: string;
  /** 当前聚合时间。 */
  now: number;
}

/** 映射最近一次真实完成记录；没有记录时返回空，不合成 UI 数据。 */
export const mapReviewPlanCompletionDelta = ({
  bundle,
  cardTitles,
  freshAttemptId,
  memoryStates,
  now,
  progress,
  reviewsByAttemptId,
  reviewLogs,
}: MapReviewPlanCompletionDeltaInput):
  | NonNullable<ReviewPlanOverviewDisplayModel['completionDelta']>
  | undefined => {
  const latestCompletedAttempt =
    progress.completedAttempts[progress.completedAttempts.length - 1];
  if (!latestCompletedAttempt) return undefined;

  const memoryByCardId = new Map(
    (memoryStates ?? []).map(memory => [memory.cardId, memory])
  );
  const latestMemory = memoryByCardId.get(latestCompletedAttempt.cardId);
  const latestReview = reviewsByAttemptId?.[latestCompletedAttempt.id];
  const latestReviewLog = reviewLogs?.find(
    log => log.attemptId === latestCompletedAttempt.id
  );
  const latestStage = progress.stageProgress.find(item =>
    bundle.cards.some(
      card =>
        card.cardId === latestCompletedAttempt.cardId &&
        card.stageId === item.stage.id
    )
  );
  const latestPlanCard = bundle.cards.find(
    card => card.cardId === latestCompletedAttempt.cardId
  );
  const latestAiScore = latestReview?.scoreProfile?.totalScore;
  const scoreDimensions = latestReview?.scoreProfile?.dimensions
    ? REVIEW_DIMENSION_DEFINITIONS.flatMap(({ id }) => {
        const score = latestReview.scoreProfile?.dimensions?.[id]?.score;
        return typeof score === 'number' && Number.isFinite(score)
          ? [{ id, score }]
          : [];
      })
    : undefined;
  const stageRuleEvaluations = latestStage?.ruleEvaluations ?? [];
  const stagePolicyEvaluations = latestStage?.policyEvaluations ?? [];
  const stageEvaluations =
    stageRuleEvaluations.length > 0
      ? stageRuleEvaluations.map(({ rule, evaluation }) => ({
          explanation: formatReviewPlanRuleExplanation({
            rule,
            evaluation,
            attemptCount: latestStage?.attemptCount ?? 0,
          }),
          satisfied: evaluation.satisfied,
        }))
      : stagePolicyEvaluations.map(evaluation => ({
          explanation: formatReviewPlanPolicyExplanation(evaluation),
          satisfied: evaluation.satisfied,
        }));
  const practiceMode = latestCompletedAttempt.practiceMode ?? 'scheduled';
  const isNonFsrsPractice =
    practiceMode === 'reinforcement' || practiceMode === 'consolidation';
  const isFsrsPractice = practiceMode === 'scheduled';
  const completedAtTimestamp =
    latestCompletedAttempt.completedAt ?? latestCompletedAttempt.startedAt;
  const nextReviewAtTimestamp =
    isFsrsPractice && latestMemory && Number.isFinite(latestMemory.dueAt)
      ? latestMemory.dueAt
      : undefined;

  return {
    cardTitle:
      cardTitles?.[latestCompletedAttempt.cardId] ??
      latestCompletedAttempt.cardSnapshot.questionText,
    selfRatingLabel: latestCompletedAttempt.selfRating
      ? RATING_LABEL[latestCompletedAttempt.selfRating]
      : reviewPlanModelText('completion.selfRatingMissing', '未自评'),
    selfRating: latestCompletedAttempt.selfRating,
    aiScoreLabel:
      typeof latestAiScore === 'number'
        ? reviewPlanModelText('completion.aiScore', 'AI 评分 {{score}}', {
            score: latestAiScore,
          })
        : undefined,
    aiScore: typeof latestAiScore === 'number' ? latestAiScore : undefined,
    baselineScore: latestPlanCard?.baselineScore,
    scoreDelta:
      typeof latestAiScore === 'number' &&
      typeof latestPlanCard?.baselineScore === 'number'
        ? latestAiScore - latestPlanCard.baselineScore
        : undefined,
    scoreDimensions,
    practiceMode,
    completedAtLabel: formatReviewPlanDateTime(new Date(completedAtTimestamp)),
    completedAtTimestamp,
    memoryTransitionLabel: isNonFsrsPractice
      ? practiceMode === 'consolidation'
        ? reviewPlanModelText(
            'completion.mode.consolidation',
            '巩固练习 · 不改变 FSRS'
          )
        : reviewPlanModelText(
            'completion.mode.reinforcement',
            '额外强化 · 不改变 FSRS'
          )
      : practiceMode === 'exam'
        ? reviewPlanModelText('completion.mode.exam', '模拟考试 · 不改变 FSRS')
        : latestMemory
          ? latestReviewLog
            ? reviewPlanModelText(
                'completion.memoryTransition',
                '{{before}} → {{after}}',
                {
                  before: MEMORY_STAGE_LABEL[latestReviewLog.stateBefore.state],
                  after: MEMORY_STAGE_LABEL[latestReviewLog.stateAfter.state],
                }
              )
            : reviewPlanModelText(
                'completion.memoryUpdated',
                '记忆状态已更新为{{state}}',
                { state: MEMORY_STAGE_LABEL[latestMemory.state] }
              )
          : reviewPlanModelText('completion.memoryMissing', '尚未生成记忆状态'),
    memoryStateBeforeLabel:
      isFsrsPractice && latestReviewLog
        ? MEMORY_STAGE_LABEL[latestReviewLog.stateBefore.state]
        : undefined,
    memoryStabilityBeforeDays:
      isFsrsPractice && latestReviewLog
        ? latestReviewLog.stateBefore.stability
        : undefined,
    memoryStabilityAfterDays:
      isFsrsPractice && latestReviewLog
        ? latestReviewLog.stateAfter.stability
        : undefined,
    memoryDifficultyBefore:
      isFsrsPractice && latestReviewLog
        ? latestReviewLog.stateBefore.difficulty
        : undefined,
    memoryDifficultyAfter:
      isFsrsPractice && latestReviewLog
        ? latestReviewLog.stateAfter.difficulty
        : undefined,
    memoryStateAfterLabel: isFsrsPractice
      ? latestReviewLog
        ? MEMORY_STAGE_LABEL[latestReviewLog.stateAfter.state]
        : latestMemory
          ? MEMORY_STAGE_LABEL[latestMemory.state]
          : undefined
      : undefined,
    nextReviewLabel: isNonFsrsPractice
      ? reviewPlanModelText(
          'completion.nextReviewUnchanged',
          '保持原正式排期不变'
        )
      : practiceMode === 'exam'
        ? reviewPlanModelText(
            'completion.nextReviewExam',
            '考试结算后由训练路径决定下一步'
          )
        : latestMemory
          ? formatScheduleTime(latestMemory.dueAt, now)
          : reviewPlanModelText(
              'completion.nextReviewMissing',
              '尚未排定下次复习'
            ),
    nextReviewAtTimestamp,
    nextReviewIntervalDays:
      isFsrsPractice && latestReviewLog
        ? latestReviewLog.stateAfter.scheduledDays
        : undefined,
    stageImpactLabel:
      practiceMode === 'consolidation'
        ? reviewPlanModelText(
            'completion.stageConsolidation',
            '巩固练习 · 不改变训练路径'
          )
        : latestStage
          ? reviewPlanModelText(
              'completion.stageProgress',
              '{{title}}：已达成 {{satisfied}} / {{total}} 项条件',
              {
                title: latestStage.stage.title,
                satisfied: latestStage.satisfiedRuleCount,
                total: latestStage.totalRuleCount,
              }
            )
          : reviewPlanModelText(
              'completion.stageMissing',
              '本次练习未关联可计算阶段'
            ),
    stageLabel:
      practiceMode === 'consolidation' ? undefined : latestStage?.stage.title,
    stageProgressPercent:
      practiceMode === 'consolidation'
        ? undefined
        : latestStage?.progressPercent,
    stageSatisfiedRuleCount:
      practiceMode === 'consolidation'
        ? undefined
        : latestStage?.satisfiedRuleCount,
    stageTotalRuleCount:
      practiceMode === 'consolidation'
        ? undefined
        : latestStage?.totalRuleCount,
    stageCriteria:
      practiceMode === 'consolidation'
        ? undefined
        : stageEvaluations.map(evaluation => ({
            label: evaluation.explanation,
            satisfied: evaluation.satisfied,
          })),
    isFresh: latestCompletedAttempt.id === freshAttemptId,
  };
};
