import { createI18nTextProxy } from 'i18n/proxyText';
import { calculateReviewPlanFutureLoad } from 'renderer/application/domain/reviewPlan/ReviewPlanFutureLoadService';
import type { ReviewPlanTrainingPath } from 'renderer/application/domain/reviewPlan/ReviewPlanTrainingPath';
import {
  type ReviewPlanProgressInput,
  aggregateReviewPlanProgress,
} from 'renderer/application/domain/reviewPlan/reviewPlanProgressAggregation';
// 将真实计划快照映射到已验收总览组件，不合成不存在的练习结果。
import type {
  ReviewPlanAiDiagnosisResult,
  ReviewPlanCompleteness,
  ReviewPlanDiagnosisTaskInput,
  ReviewPlanEvaluation,
  ReviewPlanGenerationJob,
  ReviewPlanVersionBundle,
} from 'shared/review-plan/types';
import { mapNextAction } from './reviewPlanActionMapper';
import { mapReviewPlanCompletionDelta } from './reviewPlanCompletionDeltaMapper';
import { mapReviewPlanDiagnosesToDisplay } from './reviewPlanDiagnosisDisplayMapper';
import type { ReviewPlanOverviewDisplayModel } from './reviewPlanDisplayModels';
import { mapReviewPlanFutureLoadToDisplay } from './reviewPlanFutureLoadMapper';
import { resolveReviewPlanGenerationDisplay } from './reviewPlanGenerationDisplay';
import {
  formatReviewPlanDate,
  reviewPlanModelText,
} from './reviewPlanModelText';
import {
  MEMORY_LABEL,
  describeScheduleSummary,
  formatScheduleTime,
  mapReviewPlanQueue,
} from './reviewPlanQueueMapper';
import { mapReviewPlanStagesToDisplay } from './reviewPlanStageDisplayMapper';
import { mapReviewTodayActivity } from './reviewTodayActivityMapper';
export { mapNextAction } from './reviewPlanActionMapper';
export {
  mapReviewPlanGenerationJobToOverview,
  type MapReviewPlanGenerationJobInput,
} from './reviewPlanGenerationOverviewMapper';

const STATUS_LABEL = createI18nTextProxy(
  'reviewPlan',
  'model.overview.status',
  {
    active: '进行中',
    paused: '已暂停',
    completed: '已完成',
    archived: '已归档',
    generating: '生成中',
    generation_failed: '生成失败',
    generation_cancelled: '生成已取消',
  }
);
const INTENSITY_LABEL = createI18nTextProxy(
  'reviewPlan',
  'model.overview.intensity',
  {
    light: '轻量',
    standard: '标准',
    intensive: '强化',
  }
);

const CALENDAR_DAY_MS = 86_400_000;

const normalizeLocalDay = (
  /** 任意时间戳。 */
  timestamp: number
): Date => {
  const date = new Date(timestamp);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
};

const formatPlanDate = (
  /** 计划起止日期。 */
  date: Date
): string => formatReviewPlanDate(date);

/** 从当前计划版本计算总览头部的周期边界，不调用 AI。 */
const mapScheduleWindow = (
  /** 计划版本、卡片数量和当前时间。 */
  bundle: ReviewPlanVersionBundle,
  now: number
): NonNullable<ReviewPlanOverviewDisplayModel['plan']['scheduleWindow']> => {
  const start = normalizeLocalDay(bundle.version.createdAt);
  const end = new Date(start);
  end.setDate(end.getDate() + Math.max(1, bundle.version.durationDays) - 1);
  const today = normalizeLocalDay(now);
  const remainingStart =
    today.getTime() < start.getTime() ? start.getTime() : today.getTime();
  const remainingDays =
    remainingStart > end.getTime()
      ? 0
      : Math.floor((end.getTime() - remainingStart) / CALENDAR_DAY_MS) + 1;
  return {
    rangeLabel: reviewPlanModelText(
      'overview.range',
      '{{start}}—{{end}}（{{days}}天）',
      {
        start: formatPlanDate(start),
        end: formatPlanDate(end),
        days: bundle.version.durationDays,
      }
    ),
    durationDays: Math.max(1, bundle.version.durationDays),
    remainingDays,
    remainingLabel:
      remainingDays > 0
        ? reviewPlanModelText('overview.remaining', '剩余 {{days}} 天', {
            days: remainingDays,
          })
        : reviewPlanModelText('overview.ended', '计划周期已结束'),
    dailyBudgetLabel: reviewPlanModelText(
      'overview.dailyBudget',
      '{{minutes}} 分钟/天',
      { minutes: bundle.version.dailyMinutes }
    ),
    cardCountLabel: reviewPlanModelText(
      'overview.cardCount',
      '{{count}} 张卡',
      {
        count: bundle.cards.length,
      }
    ),
    cardCount: bundle.cards.length,
  };
};

/** 计划总览映射所需的真实快照与完整度。 */
export interface MapReviewPlanOverviewInput extends ReviewPlanProgressInput {
  /** 可切换的已有计划当前版本。 */ availableBundles: ReviewPlanVersionBundle[];
  /** 对当前版本 AI 原始产物的确定性完整度。 */ completeness: ReviewPlanCompleteness;
  /** 从卡片真相源读取的问题标题。 */
  cardTitles?: Readonly<Record<string, string>>;
  /** 刚从练习页完成并返回的 Attempt，仅用于短期高亮。 */
  freshAttemptId?: string;
  /** 当前计划最近一次已持久化评估。 */
  evaluation?: ReviewPlanEvaluation;
  /** 当前计划最近或显式指定的生成任务，仅用于 active bundle 提示。 */
  generationJob?: ReviewPlanGenerationJob;
  /** 当前评估关联且已恢复的计划级 AI 产物。 */
  aiDiagnosis?: {
    /** 公共解析器恢复的 AI 结果。 */
    result: ReviewPlanAiDiagnosisResult;
    /** 实际输入证据的覆盖数量。 */
    inputCompleteness?: ReviewPlanDiagnosisTaskInput['inputCompleteness'];
  };
  /** 当前训练路径动作与考试卡范围；考试不投影为队列卡片。 */
  trainingPath?: ReviewPlanTrainingPath;
}

/** 生成首版真实总览；练习、排期和诊断缺失时保留空状态。 */
export const mapReviewPlanBundleToOverview = (
  /** 不包含 Story mock 的生产输入。 */ input: MapReviewPlanOverviewInput
): ReviewPlanOverviewDisplayModel => {
  const { bundle } = input;
  const generationDisplay = resolveReviewPlanGenerationDisplay({
    bundle,
    job: input.generationJob,
  });
  const now = input.now ?? Date.now();
  const progress = aggregateReviewPlanProgress(input);
  const currentStage = input.trainingPath?.activeStageId
    ? bundle.stages.find(
        stage => stage.id === input.trainingPath?.activeStageId
      )
    : progress.activeStageIndex >= 0
      ? progress.stageProgress[progress.activeStageIndex]?.stage
      : undefined;
  const mainStageProgress = progress.stageProgress.filter(
    item => item.stage.kind === 'main'
  );
  const allMainStagesCompleted = input.trainingPath
    ? input.trainingPath.stage === 'completed'
    : mainStageProgress.length > 0 &&
      mainStageProgress.every(item => item.status === 'completed');
  const futureLoad = calculateReviewPlanFutureLoad({
    bundle,
    memoryStates: input.memoryStates ?? [],
    currentStageId: currentStage?.id,
    todayQueueCardIds: (input.queue?.items ?? []).map(item => item.cardId),
    now,
  });
  const mappedQueue = mapReviewPlanQueue({
    bundle,
    availableBundles: input.availableBundles,
    queue: input.queue,
    progress,
    memoryStates: input.memoryStates,
    cardTitles: input.cardTitles,
    trainingPath: input.trainingPath,
    now,
  });
  const { queue, readyQueue, laterQueue, nextLaterAt } = mappedQueue;

  const nextAction = mapNextAction({
    planStatus: bundle.plan.status,
    readyQueue,
    laterQueue,
    nextLaterAt,
    now,
    trainingAction: input.trainingPath?.action,
    examCardCount: input.trainingPath?.examCardIds.length ?? 0,
  });
  const displayedStages = mapReviewPlanStagesToDisplay({
    bundle,
    stageProgress: progress.stageProgress,
    cardTitles: input.cardTitles,
    trainingPath: input.trainingPath,
    now,
  });
  const stageTargetProgress = input.trainingPath
    ? input.trainingPath.stage === 'completed'
      ? 100
      : (displayedStages.find(stage => stage.status === 'active')
          ?.progressPercent ?? 0)
    : progress.stageTargetProgress;
  const hasCardCoverageDenominator = bundle.cards.length > 0;
  const hasStageTargetDenominator = input.trainingPath
    ? input.trainingPath.cardCount > 0
    : progress.stageProgress.some(stage => stage.totalRuleCount > 0);
  const noDataLabel = reviewPlanModelText('overview.noData', '暂无');
  return {
    status: 'ready',
    plan: {
      id: bundle.plan.id,
      title: bundle.version.title,
      goal: bundle.version.goal,
      statusLabel: STATUS_LABEL[bundle.plan.status],
      status: bundle.plan.status,
      intensityLabel: reviewPlanModelText(
        'overview.intensitySummary',
        '{{intensity}}强度 · 每日约 {{minutes}} 分钟',
        {
          intensity: INTENSITY_LABEL[bundle.version.intensity],
          minutes: bundle.version.dailyMinutes,
        }
      ),
      currentStageLabel:
        bundle.plan.status === 'completed'
          ? reviewPlanModelText('overview.allStagesCompleted', '全部阶段已完成')
          : allMainStagesCompleted
            ? reviewPlanModelText(
                'overview.allStageGoalsMet',
                '全部阶段目标已达成'
              )
            : currentStage
              ? reviewPlanModelText(
                  'overview.stage',
                  '第 {{order}} 阶段 · {{title}}',
                  { order: currentStage.order, title: currentStage.title }
                )
              : reviewPlanModelText(
                  'overview.noExecutableStage',
                  '暂无可执行阶段'
                ),
      completionAvailable:
        bundle.plan.status === 'active' && allMainStagesCompleted,
      scheduleWindow: mapScheduleWindow(bundle, now),
    },
    completeness: {
      status: 'available',
      percentage: input.completeness.percentage,
      level: input.completeness.level,
      missingLabels: input.completeness.missingLabels,
      ...(generationDisplay.notice
        ? { generationNotice: generationDisplay.notice }
        : {}),
    },
    availablePlans: input.availableBundles.map(item => ({
      id: item.plan.id,
      title: item.version.title,
      status: item.plan.status,
      statusLabel: STATUS_LABEL[item.plan.status],
    })),
    completionDelta: mapReviewPlanCompletionDelta({
      bundle,
      cardTitles: input.cardTitles,
      freshAttemptId: input.freshAttemptId,
      memoryStates: input.memoryStates,
      now,
      progress,
      reviewsByAttemptId: input.reviewsByAttemptId,
      reviewLogs: input.reviewLogs,
    }),
    nextAction,
    scheduleSummary: {
      budgetMinutes: bundle.version.dailyMinutes,
      plannedMinutes: queue.reduce(
        (total, item) =>
          item.status === 'pending' ? total + item.estimatedMinutes : total,
        0
      ),
      readyCount: readyQueue.length,
      laterCount: laterQueue.length,
      earlyExposureCount: queue.filter(
        item =>
          item.status === 'pending' &&
          item.availability === 'ready' &&
          item.reasonCodes?.includes('stage_priority')
      ).length,
      completedCount: progress.completedTodayCount,
      explanation: describeScheduleSummary(
        queue,
        input.queue?.deferredCount ?? 0
      ),
    },
    metrics: [
      {
        id: 'card-coverage',
        label: reviewPlanModelText('overview.metricCardCoverage', '卡片覆盖'),
        value: hasCardCoverageDenominator
          ? `${progress.planProgress}%`
          : noDataLabel,
        numericValue: hasCardCoverageDenominator
          ? progress.planProgress
          : undefined,
        explanation: hasCardCoverageDenominator
          ? reviewPlanModelText(
              'overview.metricCardCoverageExplanation',
              '计划内 {{total}} 张卡已有 {{practiced}} 张产生完成态练习。',
              {
                total: bundle.cards.length,
                practiced: progress.practicedCardIds.size,
              }
            )
          : reviewPlanModelText(
              'overview.metricCardCoverageEmpty',
              '计划尚未纳入卡片，加入卡片后开始计算。'
            ),
        provenance: 'aggregate',
      },
      {
        id: 'stage-target',
        label: reviewPlanModelText(
          'overview.metricStageTarget',
          '阶段目标达成'
        ),
        value: hasStageTargetDenominator
          ? `${stageTargetProgress}%`
          : noDataLabel,
        numericValue: hasStageTargetDenominator
          ? stageTargetProgress
          : undefined,
        explanation: hasStageTargetDenominator
          ? input.trainingPath
            ? reviewPlanModelText(
                'overview.metricStageTargetTrainingPath',
                '按当前训练路径阶段的真实解锁条件计算。'
              )
            : reviewPlanModelText(
                'overview.metricStageTargetRules',
                '按各阶段可计算成功条件的真实满足情况聚合。'
              )
          : reviewPlanModelText(
              'overview.metricStageTargetEmpty',
              '当前没有可计算的阶段通关条件。'
            ),
        provenance: 'aggregate',
      },
      {
        id: 'today-schedule-completion',
        label: reviewPlanModelText(
          'overview.metricTodayCompletion',
          '今日安排完成度'
        ),
        value:
          progress.todayScheduleCount > 0
            ? `${progress.todayScheduleCompletion}%`
            : reviewPlanModelText('overview.noData', '暂无'),
        numericValue:
          progress.todayScheduleCount > 0
            ? progress.todayScheduleCompletion
            : undefined,
        explanation:
          progress.todayScheduleCount > 0
            ? reviewPlanModelText(
                'overview.metricTodayCompletionExplanation',
                '今日正式安排及已练去重后共 {{total}} 张，已完成 {{completed}} 张；包含到期卡、新卡和后续阶段预习。',
                {
                  total: progress.todayScheduleCount,
                  completed: progress.completedTodayCount,
                }
              )
            : reviewPlanModelText(
                'overview.metricTodayEmpty',
                '今天没有正式安排或已完成的卡片。'
              ),
        provenance: 'aggregate',
      },
      {
        id: 'ai-coverage',
        label: reviewPlanModelText('overview.metricAiCoverage', 'AI 评分覆盖'),
        value:
          progress.completedAttempts.length > 0
            ? `${progress.aiCoverage}%`
            : reviewPlanModelText('overview.noData', '暂无'),
        numericValue:
          progress.completedAttempts.length > 0
            ? progress.aiCoverage
            : undefined,
        explanation:
          progress.completedAttempts.length > 0
            ? reviewPlanModelText(
                'overview.metricAiCoverageExplanation',
                '{{completed}} 次完成态练习中，{{reviewed}} 次已有可用 AI 复盘。',
                {
                  completed: progress.completedAttempts.length,
                  reviewed: progress.readyReviewCount,
                }
              )
            : reviewPlanModelText(
                'overview.metricAiEmpty',
                '完成首次带 AI 复盘的练习后开始计算。'
              ),
        provenance: 'aggregate',
      },
    ],
    recentGrowth: {
      title: reviewPlanModelText('overview.recentAiTitle', '近期 AI 评分记录'),
      coverageLabel:
        progress.growthPoints.length > 0
          ? reviewPlanModelText(
              'overview.recentAiCoverage',
              '{{count}} 次真实 AI 评分',
              { count: progress.growthPoints.length }
            )
          : reviewPlanModelText('overview.noPracticeScores', '暂无练习评分'),
      explanation: reviewPlanModelText(
        'overview.recentAiExplanation',
        '只连接真实存在的 AI 评分，不为缺失练习补分。'
      ),
      points: progress.growthPoints,
      provenance: 'aggregate',
    },
    memoryDistribution: {
      title: reviewPlanModelText(
        'overview.memoryDistributionTitle',
        '记忆状态分布'
      ),
      explanation: reviewPlanModelText(
        'overview.memoryDistributionExplanation',
        '由 FSRS 调度状态确定；尚无状态的计划卡按新卡显示。'
      ),
      provenance: 'scheduler',
      items: [
        {
          id: 'new',
          label: MEMORY_LABEL.new,
          count: progress.memoryCounts.new,
          color: 'var(--chart-2)',
        },
        {
          id: 'learning',
          label: MEMORY_LABEL.learning,
          count: progress.memoryCounts.learning,
          color: 'var(--chart-4)',
        },
        {
          id: 'review',
          label: MEMORY_LABEL.review,
          count: progress.memoryCounts.review,
          color: 'var(--chart-1)',
        },
        {
          id: 'relearning',
          label: MEMORY_LABEL.relearning,
          count: progress.memoryCounts.relearning,
          color: 'var(--chart-5)',
        },
      ],
    },
    stages: displayedStages,
    futureLoad: mapReviewPlanFutureLoadToDisplay({
      forecast: futureLoad,
      cardTitles: input.cardTitles,
      now,
    }),
    diagnoses: mapReviewPlanDiagnosesToDisplay({
      diagnoses: input.evaluation?.diagnoses ?? [],
      attempts: progress.completedAttempts,
      cardTitles: input.cardTitles,
      aiResult: input.aiDiagnosis?.result,
      aiInputCompleteness: input.aiDiagnosis?.inputCompleteness,
      planCardIds: bundle.cards.map(card => card.cardId),
    }),
    aiDiagnosisStatus: input.evaluation?.aiStatus,
    queue,
    todayActivity: mapReviewTodayActivity({
      attempts: progress.practiceHistoryAttempts,
      cardTitles: input.cardTitles,
      progressedCriteriaCount: progress.progressedTodayCriteriaCount,
    }),
    queueState:
      bundle.plan.status === 'paused' || bundle.plan.status === 'archived'
        ? 'paused'
        : input.trainingPath?.action === 'exam'
          ? 'ready'
          : readyQueue.some(item => item.reasonCodes?.includes('overdue'))
            ? 'overdue'
            : readyQueue.length > 0
              ? 'ready'
              : laterQueue.length > 0
                ? 'waiting'
                : queue.length > 0 &&
                    queue.every(item => item.status === 'completed_today')
                  ? 'completed'
                  : 'empty',
    queueMessage:
      bundle.plan.status === 'paused' || bundle.plan.status === 'archived'
        ? bundle.plan.status === 'archived'
          ? reviewPlanModelText(
              'overview.queuePausedArchived',
              '计划已归档；恢复后会回到归档前状态并重新计算排期。'
            )
          : reviewPlanModelText(
              'overview.queuePaused',
              '计划已暂停，恢复后重新生成今日队列。'
            )
        : input.trainingPath?.action === 'exam'
          ? undefined
          : readyQueue.length === 0 && laterQueue.length > 0
            ? reviewPlanModelText(
                'overview.queueNextLater',
                '当前没有需要立即复习的卡片，下一张将在{{time}}可练。',
                { time: formatScheduleTime(nextLaterAt, now) }
              )
            : queue.length === 0
              ? reviewPlanModelText(
                  'overview.queueEmpty',
                  '当前没有到期卡，可以开始一轮巩固练习；新的 FSRS 排期出现后会自动进入后续排期。'
                )
              : undefined,
    adjustment: { status: 'none' },
    statusMessage:
      progress.completedAttempts.length > 0
        ? reviewPlanModelText(
            'overview.statusWithAttempts',
            '已记录 {{count}} 次完成态练习；未生成 AI 复盘的记录不会进入成长曲线。',
            { count: progress.completedAttempts.length }
          )
        : reviewPlanModelText(
            'overview.statusFreshPlan',
            '这是刚创建的真实计划结构；成长、诊断和排期会在产生练习记录后逐步出现。'
          ),
  };
};
