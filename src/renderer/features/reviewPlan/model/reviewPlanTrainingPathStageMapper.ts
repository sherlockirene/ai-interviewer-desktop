// 产品三关的固定文案与真实解锁条件展示，和旧版通用阶段规则映射隔离。
import { createI18nTextProxy } from 'i18n/proxyText';
import type { ReviewPlanTrainingPath } from 'renderer/application/domain/reviewPlan/ReviewPlanTrainingPath';
import type { ReviewPlanStageTemplate } from 'shared/review-plan/types';
import type { ReviewPlanStageCriterionDisplayModel } from './display/reviewPlanOverviewDisplayModel';
import { reviewPlanModelText } from './reviewPlanModelText';

/** 产品三关的稳定名称与目标。 */
export const TRAINING_PATH_STAGE_COPY = createI18nTextProxy(
  'reviewPlan',
  'model.legacy.trainingPath.stage',
  {
    baseline: {
      title: '基线摸底',
      objective: '完成全部计划卡首次作答，识别需要补强的卡片。',
    },
    stabilize: {
      title: '重点强化',
      objective:
        '清除最近两次中的重来卡，并让计划标记的高优先级卡和整体通过率达到标准。',
    },
    transfer: {
      title: '模拟考试',
      objective: '计划卡乱序作答后统一结算，通过后完成本计划。',
    },
  }
);

const TEXT = createI18nTextProxy('reviewPlan', 'model.legacy.trainingPath', {
  baselineLabel: '首次作答',
  baselineTarget: '全部完成',
  baselineExplanation: '全部计划卡完成首次有效作答后进入重点强化。',
  againLabel: '重来卡补强',
  againEmpty: '当前没有待补强卡 · 已清零',
  againTarget: '全部补强',
  againExplanation: '最近两次练习中出现过“重来”的卡片需要先完成补强。',
  againExplanationWithExam:
    '最近两次练习中出现过“重来”的卡片需要先完成补强；考试未通过卡也会计入待补强，修复后才能再次考试。',
  highPriorityLabel: '高优先级卡通过（计划标记）',
  highPriorityNoCards: '本计划未标记高优先级卡',
  allPassed: '全部通过',
  noExtraPass: '无需额外通过',
  highPriorityExplanation:
    '高优先级由计划标记决定，不等同于自评“困难”；“困难”通常仍处于风险，需最终掌握快照达标才算通过。',
  highPriorityNoCardsExplanation:
    '本计划没有标记高优先级卡，不增加额外通过要求。',
  overallLabel: '整体通过率',
  overallExplanation: '按已通过卡片占全部计划卡片的比例计算。',
  examRateLabel: '考试通过率',
  examNotTaken: '尚未考试 · 0 / {{count}} 张 · 0%',
  examRateExplanation: '模拟考试统一结算全部计划卡的累计通过率。',
  examHighPriorityExplanation:
    '高优先级由计划标记决定，不等同于自评“困难”；考试开始前不继承重点强化结果，考试后按累计考试结果计算。',
  system: '系统策略',
});

const toPercentLabel = (/** 0–1 的比例。 */ value: number): string =>
  `${Math.round(value * 100)}%`;

/** 把训练路径的真实状态转为当前值、总指标和进度条。 */
export const buildTrainingPathCriteria = (
  /** 当前产品阶段模板。 */ template: ReviewPlanStageTemplate,
  /** 训练路径的真实状态。 */ path: ReviewPlanTrainingPath,
  /** 计划标记的高优先级卡片，考试条件只从这些卡的考试结果计算。 */
  highPriorityCardIds: readonly string[] = []
): ReviewPlanStageCriterionDisplayModel[] => {
  if (template === 'baseline') {
    const total = path.cardCount;
    const completed = path.baselineCompletedCardCount;
    return [
      {
        id: 'training-path:baseline:first-answer',
        label: TEXT.baselineLabel,
        currentLabel: reviewPlanModelText(
          'legacy.trainingPath.countComplete',
          '{{completed}} / {{total}} 张完成',
          { completed, total }
        ),
        targetLabel: TEXT.baselineTarget,
        progressPercent: total > 0 ? Math.round((completed / total) * 100) : 0,
        status: path.baselineComplete ? 'satisfied' : 'pending',
        explanation: TEXT.baselineExplanation,
        kind: 'exposure',
        sourceLabel: TEXT.system,
      },
    ];
  }
  if (template === 'stabilize') {
    const gates = path.focusGates;
    const hasFailedExam = Boolean(
      path.latestExamResult && !path.latestExamResult.passed
    );
    const againCardCount = gates.againCardCount ?? gates.cardCount;
    const againCompletedCount =
      gates.againClearedCardCount ??
      Math.max(0, againCardCount - gates.againRemainingCount);
    const againProgressPercent =
      againCardCount > 0
        ? Math.round((againCompletedCount / againCardCount) * 100)
        : 100;
    const highPriorityRemainingCount = Math.max(
      0,
      gates.highPriorityCardCount - gates.highPriorityPassedCount
    );
    const highPriorityProgressPercent =
      gates.highPriorityCardCount > 0
        ? Math.round(
            (gates.highPriorityPassedCount / gates.highPriorityCardCount) * 100
          )
        : 100;
    const hasHighPriorityGate = gates.highPriorityCardCount > 0;
    const requiredPassedCardCount = Math.ceil(
      gates.cardCount * gates.minimumOverallPassRate
    );
    const overallRemainingCount = Math.max(
      0,
      requiredPassedCardCount - gates.passedCardCount
    );
    return [
      {
        id: 'training-path:focus:again-clear',
        label: TEXT.againLabel,
        currentLabel:
          againCardCount > 0
            ? reviewPlanModelText(
                'legacy.trainingPath.againProgress',
                '已补强 {{completed}} / {{total}} 张 · {{percent}}% · 还剩 {{remaining}} 张',
                {
                  completed: againCompletedCount,
                  total: againCardCount,
                  percent: againProgressPercent,
                  remaining: gates.againRemainingCount,
                }
              )
            : TEXT.againEmpty,
        targetLabel: TEXT.againTarget,
        progressPercent: againProgressPercent,
        status: gates.againClear ? 'satisfied' : 'pending',
        explanation: hasFailedExam
          ? TEXT.againExplanationWithExam
          : TEXT.againExplanation,
        kind: 'mastery',
        sourceLabel: TEXT.system,
      },
      {
        id: 'training-path:focus:high-priority',
        label: TEXT.highPriorityLabel,
        currentLabel: hasHighPriorityGate
          ? reviewPlanModelText(
              'legacy.trainingPath.highPriorityProgress',
              '已通过 {{passed}} / {{total}} 张 · {{percent}}% · 还剩 {{remaining}} 张',
              {
                passed: gates.highPriorityPassedCount,
                total: gates.highPriorityCardCount,
                percent: highPriorityProgressPercent,
                remaining: highPriorityRemainingCount,
              }
            )
          : TEXT.highPriorityNoCards,
        targetLabel: hasHighPriorityGate ? TEXT.allPassed : TEXT.noExtraPass,
        progressPercent: highPriorityProgressPercent,
        status:
          hasHighPriorityGate && !gates.highPriorityPassed
            ? 'pending'
            : 'satisfied',
        explanation: hasHighPriorityGate
          ? TEXT.highPriorityExplanation
          : TEXT.highPriorityNoCardsExplanation,
        kind: 'mastery',
        sourceLabel: TEXT.system,
      },
      {
        id: 'training-path:focus:overall-rate',
        label: TEXT.overallLabel,
        currentLabel: reviewPlanModelText(
          'legacy.trainingPath.overallProgress',
          '已通过 {{passed}} / {{total}} 张 · 当前 {{rate}} · 还差 {{remaining}} 张',
          {
            passed: gates.passedCardCount,
            total: gates.cardCount,
            rate: toPercentLabel(gates.overallPassRate),
            remaining: overallRemainingCount,
          }
        ),
        targetLabel: reviewPlanModelText(
          'legacy.trainingPath.rateTarget',
          '达到 {{rate}}',
          { rate: toPercentLabel(gates.minimumOverallPassRate) }
        ),
        progressPercent:
          gates.minimumOverallPassRate > 0
            ? Math.min(
                100,
                Math.round(
                  (gates.overallPassRate / gates.minimumOverallPassRate) * 100
                )
              )
            : 100,
        status:
          gates.overallPassRate >= gates.minimumOverallPassRate
            ? 'satisfied'
            : 'pending',
        explanation: TEXT.overallExplanation,
        kind: 'mastery',
        sourceLabel: TEXT.system,
      },
    ];
  }
  // 失败考试只在当前模拟考试阶段计入；回退重点强化或尚未进入考试时，锁定条件从零开始。
  const latest =
    path.stage !== 'completed' &&
    path.latestExamResult &&
    !path.latestExamResult.passed
      ? undefined
      : path.latestExamResult;
  const highPriorityTotal =
    highPriorityCardIds.length > 0
      ? highPriorityCardIds.length
      : path.focusGates.highPriorityCardCount;
  const highPriorityPassed = latest
    ? highPriorityCardIds.filter(cardId =>
        latest.passedCardIds.includes(cardId)
      ).length
    : 0;
  const highPriorityRemaining = Math.max(
    0,
    highPriorityTotal - highPriorityPassed
  );
  const highPriorityProgressPercent =
    highPriorityTotal > 0
      ? Math.round((highPriorityPassed / highPriorityTotal) * 100)
      : 100;
  const hasHighPriorityGate = highPriorityTotal > 0;
  return [
    {
      id: 'training-path:exam:pass-rate',
      label: TEXT.examRateLabel,
      currentLabel: latest
        ? reviewPlanModelText(
            'legacy.trainingPath.examProgress',
            '{{passed}} / {{total}} 张 · {{rate}}',
            {
              passed: latest.passedCardIds.length,
              total: path.cardCount,
              rate: toPercentLabel(latest.passRate),
            }
          )
        : reviewPlanModelText(
            'legacy.trainingPath.examNotTaken',
            TEXT.examNotTaken,
            {
              count: path.cardCount,
            }
          ),
      targetLabel: reviewPlanModelText(
        'legacy.trainingPath.rateTarget',
        '达到 {{rate}}',
        {
          rate: toPercentLabel(
            latest?.minimumPassRate ?? path.focusGates.minimumOverallPassRate
          ),
        }
      ),
      progressPercent: latest ? Math.round(latest.passRate * 100) : 0,
      status:
        latest && latest.passRate >= latest.minimumPassRate
          ? 'satisfied'
          : 'pending',
      explanation: TEXT.examRateExplanation,
      kind: 'mastery',
      sourceLabel: TEXT.system,
    },
    {
      id: 'training-path:exam:high-priority',
      label: TEXT.highPriorityLabel,
      currentLabel: !hasHighPriorityGate
        ? TEXT.highPriorityNoCards
        : latest
          ? reviewPlanModelText(
              'legacy.trainingPath.highPriorityProgress',
              '已通过 {{passed}} / {{total}} 张 · {{percent}}% · 还剩 {{remaining}} 张',
              {
                passed: highPriorityPassed,
                total: highPriorityTotal,
                percent: highPriorityProgressPercent,
                remaining: highPriorityRemaining,
              }
            )
          : reviewPlanModelText(
              'legacy.trainingPath.examNotTaken',
              TEXT.examNotTaken,
              { count: highPriorityTotal }
            ),
      targetLabel: hasHighPriorityGate ? TEXT.allPassed : TEXT.noExtraPass,
      progressPercent: highPriorityProgressPercent,
      countsTowardProgress: hasHighPriorityGate,
      status:
        highPriorityTotal === 0 ||
        Boolean(latest && highPriorityPassed === highPriorityTotal)
          ? 'satisfied'
          : 'pending',
      explanation: TEXT.examHighPriorityExplanation,
      kind: 'mastery',
      sourceLabel: TEXT.system,
    },
  ];
};
