import { createI18nTextProxy } from 'i18n/proxyText';
import { REVIEW_PLAN_ESTIMATED_MINUTES_PER_CARD } from 'renderer/application/domain/reviewPlan/ReviewPlanRecommendationSchedule';
import { calculateReviewPlanStageTimeline } from 'renderer/application/domain/reviewPlan/ReviewPlanStageTimeline';
import type { ReviewPlanTrainingPath } from 'renderer/application/domain/reviewPlan/ReviewPlanTrainingPath';
import type { ReviewPlanProgressAggregation } from 'renderer/application/domain/reviewPlan/reviewPlanProgressAggregation';
import type {
  ReviewPlanStageTemplate,
  ReviewPlanVersionBundle,
  StagePolicyGateEvaluation,
  StageSuccessRule,
} from 'shared/review-plan/types';
// 将阶段规则与卡片归属事实转换为可解释的总览展示模型。
import type {
  ReviewPlanStageCriterionDisplayModel,
  ReviewPlanStageDisplayModel,
} from './display/reviewPlanOverviewDisplayModel';
import {
  formatReviewPlanDate,
  reviewPlanModelText,
} from './reviewPlanModelText';
import {
  formatReviewPlanPolicyExplanation,
  formatReviewPlanRuleExplanation,
} from './reviewPlanStageExplanationText';
import {
  TRAINING_PATH_STAGE_COPY,
  buildTrainingPathCriteria,
} from './reviewPlanTrainingPathStageMapper';

/** 阶段展示映射所需的真实业务事实。 */
export interface MapReviewPlanStagesToDisplayInput {
  /** 当前生效的不可变计划版本。 */
  bundle: ReviewPlanVersionBundle;
  /** 根据真实练习与复盘算出的逐阶段进度。 */
  stageProgress: ReviewPlanProgressAggregation['stageProgress'];
  /** 按卡片标识索引的真实问题标题。 */
  cardTitles?: Readonly<Record<string, string>>;
  /** 产品训练路径的真实状态和解锁指标。 */
  trainingPath?: ReviewPlanTrainingPath;
  /** 用于判断当前是否处于建议日期窗口。 */
  now?: number;
}

const PRIORITY_LABEL = createI18nTextProxy(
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

const POLICY_LABEL = createI18nTextProxy('reviewPlan', 'model.stages.policy', {
  coverage: '覆盖率',
  mastery: '掌握度',
  weak_card_rate: '低掌握卡',
  spaced_recall_coverage: '间隔回忆',
  due_completion: '到期卡处理',
  risk_card_pass: '风险卡通过',
  risk_cards_passed: '风险卡通过',
});

const toPercentLabel = (/** 0–1 的比例。 */ value: number): string =>
  `${Math.round(value * 100)}%`;

const getCriterionKind = (
  /** 阶段退出规则。 */ rule: StageSuccessRule
): ReviewPlanStageCriterionDisplayModel['kind'] => {
  if (rule.type === 'minimum_attempts' || rule.type === 'card_coverage')
    return 'exposure';
  if (rule.type === 'due_completion_rate') return 'maintenance';
  return 'mastery';
};

const getCriterionLabel = (/** 阶段退出规则。 */ rule: StageSuccessRule) => {
  return CRITERION_LABEL[rule.type];
};

const formatCriterionValue = (
  /** 阶段退出规则。 */ rule: StageSuccessRule,
  /** 确定性计算得到的当前值或目标值。 */ value: number
): string => {
  if (rule.type === 'card_coverage' || rule.type === 'due_completion_rate')
    return toPercentLabel(value);
  if (rule.type === 'ai_score_threshold')
    return reviewPlanModelText('stages.value.score', '{{value}} 分', {
      value: Math.round(value),
    });
  return reviewPlanModelText('stages.value.count', '{{value}} 次', {
    value: Math.round(value),
  });
};

const getPolicyCriterionKind = (
  /** 程序策略门控。 */ gate: StagePolicyGateEvaluation['gate']
): ReviewPlanStageCriterionDisplayModel['kind'] => {
  if (gate === 'coverage') return 'exposure';
  if (gate === 'spaced_recall_coverage' || gate === 'due_completion')
    return 'maintenance';
  return 'mastery';
};

const getPolicyCriterionLabel = (
  /** 程序策略门控。 */ gate: StagePolicyGateEvaluation['gate']
): string => {
  return POLICY_LABEL[gate];
};

const formatPolicyCriterionValue = (
  /** 程序策略门控。 */ gate: StagePolicyGateEvaluation['gate'],
  /** 确定性计算得到的当前值或目标值。 */ value: number
): string => {
  if (
    gate === 'coverage' ||
    gate === 'weak_card_rate' ||
    gate === 'spaced_recall_coverage' ||
    gate === 'due_completion'
  ) {
    return toPercentLabel(value);
  }
  if (gate === 'mastery')
    return reviewPlanModelText('stages.value.score', '{{value}} 分', {
      value: Math.round(value),
    });
  return reviewPlanModelText('stages.value.cards', '{{value}} 张', {
    value: Math.round(value),
  });
};

const formatWindowDate = (/** 日期窗口中的本地时间。 */ value: number) => {
  return formatReviewPlanDate(new Date(value));
};

const DAY_MS = 86_400_000;

const localDayStart = (/** 任意时间戳。 */ timestamp: number): number => {
  const date = new Date(timestamp);
  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate()
  ).getTime();
};

const buildRecommendationSummary = (input: {
  /** 当前阶段模板。 */
  template: ReviewPlanStageTemplate;
  /** 当前不可变计划版本。 */
  bundle: ReviewPlanVersionBundle;
  /** 当前训练路径。 */
  trainingPath?: ReviewPlanTrainingPath;
  /** 当前时间。 */
  now: number;
}): string | undefined => {
  if (input.template !== 'stabilize' || input.trainingPath?.stage !== 'focus')
    return undefined;
  const cardCount = new Set(input.trainingPath.focusCardIds).size;
  if (cardCount === 0) return undefined;
  const planStart = localDayStart(input.bundle.version.createdAt);
  const currentDay = localDayStart(input.now);
  const planEnd =
    planStart + Math.max(0, input.bundle.version.durationDays - 1) * DAY_MS;
  const remainingDays = Math.max(
    1,
    Math.floor((planEnd - Math.max(currentDay, planStart)) / DAY_MS) + 1
  );
  const dailyCount = Math.max(1, Math.ceil(cardCount / remainingDays));
  return reviewPlanModelText(
    'stages.recommendation',
    '重点强化：{{cards}} 张卡 · 剩余 {{days}} 天建议每天 {{daily}} 张（约 {{minutes}} 分钟）',
    {
      cards: cardCount,
      days: remainingDays,
      daily: dailyCount,
      minutes: dailyCount * REVIEW_PLAN_ESTIMATED_MINUTES_PER_CARD,
    }
  );
};

/** 使用真实阶段规则和唯一卡片归属构建总览阶段。 */
export const mapReviewPlanStagesToDisplay = (
  /** 计划版本、阶段评估和卡片标题。 */ input: MapReviewPlanStagesToDisplayInput
): ReviewPlanStageDisplayModel[] => {
  const timeline = calculateReviewPlanStageTimeline({
    createdAt: input.bundle.version.createdAt,
    durationDays: input.bundle.version.durationDays,
    dailyMinutes: input.bundle.version.dailyMinutes,
    cardCount: input.bundle.cards.length,
  });
  return input.stageProgress.map((item, index) => {
    const template =
      item.stage.policy?.template ??
      (['baseline', 'stabilize', 'transfer'] as const)[index] ??
      'transfer';
    const pathCopy = TRAINING_PATH_STAGE_COPY[template];
    const timelineItem = timeline.find(entry => entry.template === template);
    const stageCards = input.bundle.cards.filter(
      card => card.stageId === item.stage.id
    );
    const unavailableTitleCount = stageCards.filter(
      card => !input.cardTitles?.[card.cardId]
    ).length;
    const previousStage = input.stageProgress[index - 1]?.stage;
    const criteria: ReviewPlanStageCriterionDisplayModel[] = input.trainingPath
      ? buildTrainingPathCriteria(
          template,
          input.trainingPath,
          input.bundle.cards
            .filter(card => card.priority === 'high')
            .map(card => card.cardId)
        )
      : item.policyEvaluations.length > 0
        ? item.policyEvaluations.map(evaluation => ({
            id: `${item.stage.id}:${evaluation.gate}`,
            label: getPolicyCriterionLabel(evaluation.gate),
            currentLabel: formatPolicyCriterionValue(
              evaluation.gate,
              evaluation.currentValue
            ),
            targetLabel: formatPolicyCriterionValue(
              evaluation.gate,
              evaluation.targetValue
            ),
            status: evaluation.satisfied
              ? ('satisfied' as const)
              : ('pending' as const),
            explanation: formatReviewPlanPolicyExplanation(evaluation),
            kind: getPolicyCriterionKind(evaluation.gate),
            sourceLabel: reviewPlanModelText('stages.sourceSystem', '系统策略'),
          }))
        : item.ruleEvaluations.map(({ rule, evaluation }) => ({
            id: `${item.stage.id}:${evaluation.ruleIndex}`,
            label: getCriterionLabel(rule),
            currentLabel: formatCriterionValue(rule, evaluation.currentValue),
            targetLabel: formatCriterionValue(rule, evaluation.targetValue),
            status: evaluation.satisfied
              ? ('satisfied' as const)
              : ('pending' as const),
            explanation: formatReviewPlanRuleExplanation({
              rule,
              evaluation,
              attemptCount: item.attemptCount ?? 0,
            }),
            kind: getCriterionKind(rule),
            sourceLabel:
              rule.provenance === 'system_policy'
                ? reviewPlanModelText('stages.sourceSystem', '系统策略')
                : reviewPlanModelText('stages.sourceAi', 'AI 规划'),
          }));
    const pathStageIndex = input.trainingPath
      ? ['baseline', 'focus', 'exam'].indexOf(input.trainingPath.stage)
      : -1;
    const status = input.trainingPath
      ? input.trainingPath.stage === 'completed' || index < pathStageIndex
        ? ('completed' as const)
        : index === pathStageIndex
          ? ('active' as const)
          : ('pending' as const)
      : item.status;
    const progressCriteria = criteria.filter(
      criterion => criterion.countsTowardProgress !== false
    );
    const satisfiedCount = progressCriteria.filter(
      criterion => criterion.status === 'satisfied'
    ).length;
    const progressPercent = input.trainingPath
      ? status === 'completed'
        ? 100
        : status === 'pending'
          ? 0
          : template === 'baseline'
            ? (criteria[0]?.progressPercent ?? 0)
            : progressCriteria.length > 0
              ? Math.round((satisfiedCount / progressCriteria.length) * 100)
              : 0
      : item.progressPercent;
    const displayedSatisfiedCount = status === 'pending' ? 0 : satisfiedCount;
    const trainingProgressLabel = input.trainingPath
      ? status === 'pending'
        ? reviewPlanModelText(
            'stages.pendingProgress',
            '尚未解锁 · {{satisfied}} / {{total}} 项通关条件',
            {
              satisfied: displayedSatisfiedCount,
              total: progressCriteria.length,
            }
          )
        : reviewPlanModelText(
            'stages.completedProgress',
            '已达成 {{satisfied}} / {{total}} 项通关条件',
            {
              satisfied: displayedSatisfiedCount,
              total: progressCriteria.length,
            }
          )
      : '';
    const now = input.now ?? Date.now();
    const timingStatusLabel = timelineItem
      ? now < timelineItem.startsAt
        ? reviewPlanModelText('stages.timingBefore', '尚未到建议窗口')
        : now > timelineItem.endsAt + 86_399_999
          ? reviewPlanModelText(
              'stages.timingAfter',
              '已超过建议窗口，仍可继续推进'
            )
          : reviewPlanModelText('stages.timingWithin', '建议窗口内')
      : undefined;
    const latestExamResult = input.trainingPath?.latestExamResult;
    const highPriorityCardIds = input.bundle.cards
      .filter(card => card.priority === 'high')
      .map(card => card.cardId);
    const currentFocusCardIds = input.trainingPath?.focusCardIds ?? [];
    const currentFailedCardIds =
      currentFocusCardIds.length > 0
        ? currentFocusCardIds
        : (latestExamResult?.failedCardIds ?? []);
    const lastExamResultNotice =
      input.trainingPath &&
      template === 'stabilize' &&
      latestExamResult &&
      !latestExamResult.passed
        ? {
            status: 'failed' as const,
            title: reviewPlanModelText(
              'stages.examFailed',
              '上次模拟考试未通过'
            ),
            detail: reviewPlanModelText(
              'stages.examDetail',
              '通过 {{passed}} / {{total}} 张 · {{rate}}%；高优先级卡 {{highPassed}} / {{highTotal}} 张通过；还有 {{failed}} 张失败卡待补强。',
              {
                passed: latestExamResult.passedCardIds.length,
                total: input.trainingPath.cardCount,
                rate: Math.round(latestExamResult.passRate * 100),
                highPassed: highPriorityCardIds.filter(cardId =>
                  latestExamResult.passedCardIds.includes(cardId)
                ).length,
                highTotal: highPriorityCardIds.length,
                failed: currentFailedCardIds.length,
              }
            ),
            failedCards: currentFailedCardIds.map(cardId => ({
              cardId,
              title:
                input.cardTitles?.[cardId] ??
                reviewPlanModelText(
                  'stages.missingCardTitle',
                  '题目内容暂不可用'
                ),
            })),
          }
        : undefined;
    return {
      id: item.stage.id,
      order: item.stage.order,
      title: input.trainingPath ? pathCopy.title : item.stage.title,
      objective: input.trainingPath ? pathCopy.objective : item.stage.objective,
      status,
      progressLabel: input.trainingPath
        ? trainingProgressLabel
        : item.totalRuleCount > 0
          ? reviewPlanModelText(
              'stages.progress',
              '{{satisfied}} / {{total}} 项条件已达成',
              {
                satisfied: item.satisfiedRuleCount,
                total: item.totalRuleCount,
              }
            )
          : reviewPlanModelText(
              'stages.noProgress',
              '该阶段没有可计算成功条件'
            ),
      progressPercent,
      plannedWindowLabel: timelineItem
        ? timelineItem.startDay === timelineItem.endDay
          ? formatWindowDate(timelineItem.startsAt)
          : `${formatWindowDate(timelineItem.startsAt)}—${formatWindowDate(timelineItem.endsAt)}`
        : undefined,
      timingStatusLabel,
      recommendationSummary: buildRecommendationSummary({
        template,
        bundle: input.bundle,
        trainingPath: input.trainingPath,
        now,
      }),
      criteriaLabels: criteria.map(criterion => criterion.explanation),
      cardTitles: stageCards.map(
        card =>
          input.cardTitles?.[card.cardId] ??
          reviewPlanModelText('stages.missingCardTitle', '题目内容暂不可用')
      ),
      evaluationScopeLabel: item.stage.policy
        ? item.stage.policy.scope === 'all_cards'
          ? reviewPlanModelText('stages.scopeAll', '晋级条件评估全部计划卡片')
          : reviewPlanModelText('stages.scopeStage', '晋级条件评估阶段重点卡片')
        : reviewPlanModelText('stages.scopeCurrent', '晋级条件评估本阶段卡片'),
      focusLabels: item.stage.focusAreas,
      entryConditionLabel: previousStage
        ? reviewPlanModelText(
            'stages.entryAfter',
            '“{{title}}”全部条件达成后进入',
            { title: previousStage.title }
          )
        : reviewPlanModelText('stages.entryActivated', '计划激活后进入'),
      completionPolicyLabel:
        input.trainingPath && template === 'stabilize'
          ? reviewPlanModelText(
              'stages.completionExam',
              '以下 {{count}} 项全部满足后解锁模拟考试',
              { count: criteria.length }
            )
          : reviewPlanModelText(
              'stages.completionAll',
              '以下 {{count}} 项需全部满足',
              { count: criteria.length }
            ),
      criteria,
      cards: stageCards.map(card => ({
        cardId: card.cardId,
        title:
          input.cardTitles?.[card.cardId] ??
          reviewPlanModelText('stages.missingCardTitle', '题目内容暂不可用'),
        priority: card.priority,
        priorityLabel: PRIORITY_LABEL[card.priority],
        reason: card.reason,
        state:
          item.status === 'completed'
            ? ('completed' as const)
            : item.status === 'active'
              ? ('active' as const)
              : ('locked' as const),
      })),
      detailStatus: unavailableTitleCount > 0 ? 'partial' : 'ready',
      detailMessage:
        unavailableTitleCount > 0
          ? reviewPlanModelText(
              'stages.detailMissing',
              '{{count}} 张卡片的题目内容暂不可用',
              { count: unavailableTitleCount }
            )
          : undefined,
      lastExamResultNotice,
    };
  });
};
