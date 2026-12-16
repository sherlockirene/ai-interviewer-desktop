// 将生成任务和部分候选映射为可读的总览状态，不合成可执行计划。
import { createI18nTextProxy } from 'i18n/proxyText';
import type {
  ReviewPlanGenerationJob,
  ReviewPlanProposal,
} from 'shared/review-plan/types';
import type { ReviewPlanOverviewDisplayModel } from './reviewPlanDisplayModels';
import { reviewPlanModelText } from './reviewPlanModelText';

/** 生成任务映射所需的持久化状态与可读方向。 */
export interface MapReviewPlanGenerationJobInput {
  /** 当前持久化生成任务。 */
  job: ReviewPlanGenerationJob;
  /** 用户确认的方向标题。 */
  title: string;
  /** 用户确认方向的预期改善。 */
  goal: string;
  /** 已经有可用版本的计划选项。 */
  availablePlans: ReviewPlanOverviewDisplayModel['availablePlans'];
  /** 最近一次已解析候选；生成失败时仍用于展示可用部分。 */
  proposal?: ReviewPlanProposal;
}

const PARTIAL_PRIORITY_LABEL = createI18nTextProxy(
  'reviewPlan',
  'model.stages.priority',
  {
    high: '高优先级',
    medium: '中优先级',
    low: '低优先级',
  }
);

const CRITERION_LABEL = createI18nTextProxy(
  'reviewPlan',
  'model.stages.criterion',
  {
    minimum_attempts: '有效练习',
    card_coverage: '卡片覆盖',
    rating_streak: '连续掌握',
    ai_score_threshold: 'AI 评分',
    due_completion_rate: '到期完成率',
  }
);

const TEXT = createI18nTextProxy(
  'reviewPlan',
  'model.legacy.generationOverview',
  {
    waitingStructure: '等待结构补全',
    entryAfterValidation: '计划通过关键校验后进入',
    entryAfterPrevious: '上一阶段完成后进入',
    notExecutable: '当前候选不可执行',
    currentUnavailable: '暂不可计算',
    targetAfterStructure: '结构补全后计算',
    explanation: '该条件来自最近一次候选计划，当前版本尚未激活。',
    system: '系统策略',
    ai: 'AI 规划',
    failed: '生成失败',
    persistenceFailed: '结果未保存',
    cancelled: '生成已取消',
    generating: '生成中',
    intensityWaiting: '等待计划结构',
    waitingRegeneration: '等待重新生成',
    retryAdjustment: '可调整后重试',
    validating: '正在校验训练阶段',
    cancelledCompleteness: '本次生成已取消，方向和卡片选择仍已保留。',
    noStructureCompleteness:
      '本次没有获得可校验的计划结构，方向和卡片选择仍已保留。',
    calculatingCompleteness:
      '完整计划正在生成，完成后将自动校验并进入可复习状态。',
    notExecutableTitle: '计划尚不可执行',
    generatingTitle: '正在生成训练安排',
    blockedDetail: '保留当前方向和卡片选择，调整后重新生成即可开始复习。',
    persistenceFailedDetail:
      '计划结构已生成，但最终版本尚未保存；保留当前内容，重试即可完成保存。',
    generatingDetail: 'AI 返回完整结构并通过校验后，系统会生成今日排期。',
    cancelledSchedule: '当前生成已取消，调整方向后可重新生成完整计划。',
    noExecutableSchedule: '当前没有可执行排期，请先重新生成完整计划。',
    generatingSchedule:
      '计划生成完成后，系统会根据阶段重点和记忆状态安排卡片。',
    growthTitle: '近期成长',
    growthCoverage: '计划生成后开始记录',
    growthExplanation: '只展示真实练习产生的 AI 评分。',
    memoryTitle: '记忆状态分布',
    memoryExplanation: '完成首次复习后由调度器生成。',
    queueFailed: '重新生成成功并通过关键校验后才会产生今日队列。',
    queueReady: '计划生成并通过关键校验后才会产生今日队列。',
    generatingStatus: 'AI 正在生成完整计划，你可以离开此页，任务状态不会丢失。',
  }
);

/** 将失败候选的已有阶段放回正常瀑布流，不把它伪装成可执行版本。 */
const mapPartialProposalStages = (
  /** 生成任务、候选结构和真实卡片标题。 */
  input: MapReviewPlanGenerationJobInput
): ReviewPlanOverviewDisplayModel['stages'] => {
  if (!input.proposal) return [];
  const cardByEvidenceId = new Map(
    input.job.cards.map((card, index) => [`Q${index + 1}`, card])
  );
  return input.proposal.stages.map((stage, index) => {
    const assignments = input.proposal?.cardAssignments.filter(
      assignment => assignment.stageOrder === stage.order
    );
    const cards = (assignments ?? []).flatMap(assignment => {
      const card = cardByEvidenceId.get(assignment.evidenceId);
      return card
        ? [
            {
              cardId: card.cardId,
              title: card.questionTitle,
              priority: assignment.priority,
              priorityLabel: PARTIAL_PRIORITY_LABEL[assignment.priority],
              reason: assignment.reason,
              state: index === 0 ? ('active' as const) : ('locked' as const),
            },
          ]
        : [];
    });
    return {
      id: `partial-stage:${stage.order}`,
      order: stage.order,
      title: stage.title,
      objective: stage.objective,
      status: index === 0 ? ('active' as const) : ('pending' as const),
      progressLabel: TEXT.waitingStructure,
      progressPercent: 0,
      criteriaLabels: [],
      cardTitles: cards.map(card => card.title),
      focusLabels: stage.focusAreas,
      entryConditionLabel:
        index === 0 ? TEXT.entryAfterValidation : TEXT.entryAfterPrevious,
      completionPolicyLabel: TEXT.notExecutable,
      criteria: stage.successCriteria.map((rule, ruleIndex) => ({
        id: `partial-stage:${stage.order}:${ruleIndex}`,
        label:
          rule.type === 'minimum_attempts'
            ? CRITERION_LABEL.minimum_attempts
            : rule.type === 'card_coverage'
              ? CRITERION_LABEL.card_coverage
              : rule.type === 'rating_streak'
                ? CRITERION_LABEL.rating_streak
                : rule.type === 'ai_score_threshold'
                  ? CRITERION_LABEL.ai_score_threshold
                  : CRITERION_LABEL.due_completion_rate,
        currentLabel: TEXT.currentUnavailable,
        targetLabel: TEXT.targetAfterStructure,
        status: 'unavailable' as const,
        explanation: TEXT.explanation,
        kind:
          rule.type === 'minimum_attempts' || rule.type === 'card_coverage'
            ? ('exposure' as const)
            : rule.type === 'due_completion_rate'
              ? ('maintenance' as const)
              : ('mastery' as const),
        sourceLabel:
          rule.provenance === 'system_policy' ? TEXT.system : TEXT.ai,
      })),
      cards,
      detailStatus: 'partial' as const,
      detailMessage: reviewPlanModelText(
        'legacy.generationOverview.missing',
        '候选计划仍缺少：{{labels}}',
        { labels: input.job.missingLabels.join('、') || '可执行结构' }
      ),
    };
  });
};

/** 将后台生成任务映射为已验收总览布局的生成或失败态。 */
export const mapReviewPlanGenerationJobToOverview = (
  /** 不合成训练结果的真实任务输入。 */
  input: MapReviewPlanGenerationJobInput
): ReviewPlanOverviewDisplayModel => {
  const failed = input.job.status === 'failed';
  const cancelled = input.job.status === 'cancelled';
  const persistenceFailed =
    failed &&
    input.job.errorCode === 'review_plan_generation_persistence_failed';
  const percentage = input.job.completenessPercentage;
  const partialStages = failed ? mapPartialProposalStages(input) : [];
  const assignedEvidenceIds = new Set(
    input.proposal?.cardAssignments.map(item => item.evidenceId) ?? []
  );
  const unassignedCardTitles = input.job.cards
    .filter((_, index) => !assignedEvidenceIds.has(`Q${index + 1}`))
    .map(card => card.questionTitle);
  return {
    status: failed || cancelled ? 'error' : 'loading',
    plan: {
      id: input.job.planId,
      title: input.proposal?.title || input.title,
      goal: input.proposal?.goal || input.goal,
      status: failed
        ? 'generation_failed'
        : cancelled
          ? 'generation_cancelled'
          : 'generating',
      statusLabel: failed
        ? persistenceFailed
          ? TEXT.persistenceFailed
          : TEXT.failed
        : cancelled
          ? TEXT.cancelled
          : TEXT.generating,
      intensityLabel: TEXT.intensityWaiting,
      currentStageLabel: failed
        ? TEXT.waitingRegeneration
        : cancelled
          ? TEXT.retryAdjustment
          : TEXT.validating,
    },
    completeness:
      failed || cancelled
        ? typeof percentage === 'number'
          ? {
              status: 'available',
              percentage,
              level: 'blocked',
              missingLabels: input.job.missingLabels,
            }
          : {
              status: 'unavailable',
              message: cancelled
                ? TEXT.cancelledCompleteness
                : TEXT.noStructureCompleteness,
            }
        : {
            status: 'calculating',
            message: TEXT.calculatingCompleteness,
          },
    availablePlans: input.availablePlans,
    nextAction: {
      state: 'waiting',
      title:
        failed || cancelled ? TEXT.notExecutableTitle : TEXT.generatingTitle,
      detail:
        persistenceFailed
          ? TEXT.persistenceFailedDetail
          : failed || cancelled
            ? TEXT.blockedDetail
            : TEXT.generatingDetail,
      remainingCount: 0,
    },
    scheduleSummary: {
      budgetMinutes: 0,
      plannedMinutes: 0,
      readyCount: 0,
      laterCount: 0,
      earlyExposureCount: 0,
      completedCount: 0,
      explanation:
        failed || cancelled
          ? cancelled
            ? TEXT.cancelledSchedule
            : TEXT.noExecutableSchedule
          : TEXT.generatingSchedule,
    },
    metrics: [],
    recentGrowth: {
      title: TEXT.growthTitle,
      coverageLabel: TEXT.growthCoverage,
      explanation: TEXT.growthExplanation,
      points: [],
      provenance: 'aggregate',
    },
    memoryDistribution: {
      title: TEXT.memoryTitle,
      explanation: TEXT.memoryExplanation,
      items: [],
      provenance: 'scheduler',
    },
    stages: partialStages,
    diagnoses: [],
    queue: [],
    queueState: 'empty',
    queueMessage: failed ? TEXT.queueFailed : TEXT.queueReady,
    adjustment: { status: 'none' },
    statusMessage: failed
      ? reviewPlanModelText(
          'legacy.generationOverview.statusMissing',
          '计划仍缺少：{{missing}}。{{unassigned}}',
          {
            missing: input.job.missingLabels.join('、') || '可执行结构',
            unassigned:
              unassignedCardTitles.length > 0
                ? reviewPlanModelText(
                    'legacy.generationOverview.unassigned',
                    '尚未分配：{{cards}}。',
                    { cards: unassignedCardTitles.join('、') }
                  )
                : '',
          }
        )
      : TEXT.generatingStatus,
  };
};
