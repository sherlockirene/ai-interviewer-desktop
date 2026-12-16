// 将领域阶段评估事实格式化为随当前界面语言变化的说明文案。
import type {
  StagePolicyGateEvaluation,
  StageRuleEvaluation,
  StageSuccessRule,
} from 'shared/review-plan/types';
import { reviewPlanModelText } from './reviewPlanModelText';

/** 将一条规则评估的真实数值格式化为本地化说明。 */
export const formatReviewPlanRuleExplanation = (input: {
  rule: StageSuccessRule;
  evaluation: StageRuleEvaluation;
  attemptCount: number;
}): string => {
  const { rule, evaluation, attemptCount } = input;
  if (rule.type === 'minimum_attempts') {
    return reviewPlanModelText(
      'stages.explanation.minimumAttempts',
      '已完成 {{current}} / {{target}} 次有效练习',
      { current: evaluation.currentValue, target: rule.count }
    );
  }
  if (rule.type === 'rating_streak') {
    const rating = reviewPlanModelText(
      `stages.rating.${rule.rating}`,
      rule.rating === 'easy' ? '轻松掌握' : '掌握'
    );
    return reviewPlanModelText(
      'stages.explanation.ratingStreak',
      '已连续 {{current}} / {{target}} 次达到“{{rating}}”',
      { current: evaluation.currentValue, target: rule.count, rating }
    );
  }
  if (rule.type === 'ai_score_threshold') {
    const covered =
      attemptCount > 0
        ? Math.round(
            (evaluation.evidenceAttemptIds.length / attemptCount) * 100
          )
        : 0;
    return reviewPlanModelText(
      'stages.explanation.aiScoreThreshold',
      'AI 平均分 {{score}} / {{target}}，复盘覆盖 {{covered}}% / {{required}}%',
      {
        score: Math.round(evaluation.currentValue),
        target: rule.score,
        covered,
        required: Math.round(rule.minimumCoverage * 100),
      }
    );
  }
  if (rule.type === 'due_completion_rate') {
    return reviewPlanModelText(
      'stages.explanation.dueCompletion',
      '到期卡完成率 {{current}}% / {{target}}%',
      {
        current: Math.round(evaluation.currentValue * 100),
        target: Math.round(rule.rate * 100),
      }
    );
  }
  return reviewPlanModelText(
    'stages.explanation.cardCoverage',
    '已覆盖 {{current}}% / {{target}}% 的计划卡片',
    {
      current: Math.round(evaluation.currentValue * 100),
      target: Math.round(rule.rate * 100),
    }
  );
};

/** 将程序策略门控的真实数值格式化为本地化说明。 */
export const formatReviewPlanPolicyExplanation = (
  evaluation: StagePolicyGateEvaluation
): string => {
  const currentPercent = Math.round(evaluation.currentValue * 100);
  const targetPercent = Math.round(evaluation.targetValue * 100);
  if (evaluation.gate === 'coverage') {
    return reviewPlanModelText(
      'stages.policyExplanation.coverage',
      '有效覆盖 {{current}}% / {{target}}%',
      { current: currentPercent, target: targetPercent }
    );
  }
  if (evaluation.gate === 'mastery') {
    return reviewPlanModelText(
      'stages.policyExplanation.mastery',
      '平均掌握度 {{current}} / {{target}}',
      {
        current: Math.round(evaluation.currentValue),
        target: Math.round(evaluation.targetValue),
      }
    );
  }
  if (
    evaluation.gate === 'weak_card_rate' ||
    evaluation.gate === 'spaced_recall_coverage'
  ) {
    const key =
      evaluation.gate === 'weak_card_rate'
        ? 'stages.policyExplanation.weakCardRate'
        : 'stages.policyExplanation.spacedRecall';
    const fallback =
      evaluation.gate === 'weak_card_rate'
        ? '低掌握卡片 {{current}}% / {{target}}%'
        : '间隔回忆覆盖 {{current}}% / {{target}}%';
    return reviewPlanModelText(key, fallback, {
      current: currentPercent,
      target: targetPercent,
    });
  }
  if (evaluation.gate === 'risk_cards_passed') {
    return reviewPlanModelText(
      'stages.policyExplanation.riskCards',
      '剩余高风险卡 {{count}} 张',
      { count: Math.round(evaluation.currentValue) }
    );
  }
  return reviewPlanModelText(
    'stages.policyExplanation.dueCompletion',
    '到期卡完成率 {{current}}% / {{target}}%',
    { current: currentPercent, target: targetPercent }
  );
};
