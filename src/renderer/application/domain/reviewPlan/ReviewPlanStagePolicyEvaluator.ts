// 使用程序策略把阶段掌握快照转换为固定门控结果。
import type { CardReviewMetadata } from 'renderer/application/domain/replay/review/types';
import type {
  CardReviewLog,
  PracticeAttempt,
  ReviewPlanVersionBundle,
  StagePolicyGate,
  StagePolicyGateEvaluation,
} from 'shared/review-plan/types';
import {
  type ReviewPlanMasterySnapshot,
  aggregateReviewPlanMastery,
} from './ReviewPlanMasteryAggregator';

/** 为一条程序策略门控创建统一的展示事实。 */
const createPolicyGate = (
  /** 阶段标识。 */ stageId: string,
  /** 稳定门控类型。 */ gate: StagePolicyGate,
  /** 是否满足门控。 */ satisfied: boolean,
  /** 当前实际值。 */ currentValue: number,
  /** 门控目标值。 */ targetValue: number,
  /** 面向用户的简短说明。 */ explanation: string,
  /** 支撑判断的练习标识。 */ evidenceAttemptIds: string[],
  /** 当前评估时间。 */ evaluatedAt: number
): StagePolicyGateEvaluation => ({
  stageId,
  gate,
  satisfied,
  currentValue,
  targetValue,
  explanation,
  evidenceAttemptIds,
  evaluatedAt,
});

/** 根据掌握快照生成程序阶段门控。 */
const buildPolicyGateEvaluations = (
  /** 阶段标识。 */ stageId: string,
  /** 当前阶段程序策略。 */ policy: NonNullable<
    ReviewPlanVersionBundle['stages'][number]['policy']
  >,
  /** 当前范围掌握快照。 */ mastery: ReviewPlanMasterySnapshot,
  /** 当前计划进入到期集合的卡片。 */ dueCardIds: Set<string>,
  /** 当前计划已经完成的到期卡片。 */ completedDueCardIds: Set<string>,
  /** 当前策略实际评估的卡片范围。 */ scopedCardIds: Set<string>,
  /** 当前评估时间。 */ evaluatedAt: number
): StagePolicyGateEvaluation[] => {
  const hasPracticeEvidence = mastery.practicedCardCount > 0;
  const evidenceFor = (
    /** 用于筛选支撑卡片的谓词。 */ predicate: (
      card: ReviewPlanMasterySnapshot['cards'][number]
    ) => boolean
  ): string[] =>
    mastery.cards.flatMap(card =>
      predicate(card) && card.latestAttemptId ? [card.latestAttemptId] : []
    );
  const evaluations: StagePolicyGateEvaluation[] = [
    createPolicyGate(
      stageId,
      'coverage',
      hasPracticeEvidence && mastery.coverage >= policy.minCoverage,
      mastery.coverage,
      policy.minCoverage,
      `有效覆盖 ${Math.round(mastery.coverage * 100)}% / ${Math.round(policy.minCoverage * 100)}%`,
      evidenceFor(card => card.practiced),
      evaluatedAt
    ),
    createPolicyGate(
      stageId,
      'mastery',
      hasPracticeEvidence && mastery.mastery >= policy.minMastery,
      mastery.mastery,
      policy.minMastery,
      `平均掌握度 ${mastery.mastery} / ${policy.minMastery}`,
      evidenceFor(card => typeof card.score === 'number'),
      evaluatedAt
    ),
    createPolicyGate(
      stageId,
      'weak_card_rate',
      hasPracticeEvidence && mastery.weakCardRate <= policy.maxWeakCardRate,
      mastery.weakCardRate,
      policy.maxWeakCardRate,
      `低掌握卡片 ${Math.round(mastery.weakCardRate * 100)}% / ${Math.round(policy.maxWeakCardRate * 100)}%`,
      evidenceFor(card => card.score !== undefined && card.score < 60),
      evaluatedAt
    ),
    createPolicyGate(
      stageId,
      'spaced_recall_coverage',
      hasPracticeEvidence &&
        mastery.spacedRecallCoverage >= policy.minSpacedRecallCoverage,
      mastery.spacedRecallCoverage,
      policy.minSpacedRecallCoverage,
      `间隔回忆覆盖 ${Math.round(mastery.spacedRecallCoverage * 100)}% / ${Math.round(policy.minSpacedRecallCoverage * 100)}%`,
      evidenceFor(card => card.spacedRecall),
      evaluatedAt
    ),
    createPolicyGate(
      stageId,
      'risk_cards_passed',
      hasPracticeEvidence &&
        (!policy.requireRecentPassForRiskCards ||
          mastery.riskCardIds.length === 0),
      mastery.riskCardIds.length,
      0,
      policy.requireRecentPassForRiskCards
        ? `高风险卡剩余 ${mastery.riskCardIds.length} 张`
        : '当前阶段不要求风险卡额外通过',
      evidenceFor(card => card.risk),
      evaluatedAt
    ),
  ];
  if (policy.template === 'transfer') {
    const scopedDueCardIds = [...dueCardIds].filter(cardId =>
      scopedCardIds.has(cardId)
    );
    const dueCount = scopedDueCardIds.length;
    const completedCount = scopedDueCardIds.filter(cardId =>
      completedDueCardIds.has(cardId)
    ).length;
    const completionRate = dueCount > 0 ? completedCount / dueCount : 1;
    evaluations.push(
      createPolicyGate(
        stageId,
        'due_completion',
        hasPracticeEvidence && completionRate >= 1,
        completionRate,
        1,
        dueCount > 0
          ? `到期卡已完成 ${completedCount} / ${dueCount} 张`
          : '当前没有待处理到期卡',
        evidenceFor(card => completedDueCardIds.has(card.cardId)),
        evaluatedAt
      )
    );
  }
  return evaluations;
};

/** 用程序策略评估一个阶段的覆盖、掌握、间隔回忆与风险门控。 */
export const evaluateReviewPlanStagePolicy = (
  /** 当前计划版本快照。 */ bundle: ReviewPlanVersionBundle,
  /** 当前阶段。 */ stage: ReviewPlanVersionBundle['stages'][number],
  /** 当前阶段卡片标识。 */ stageCardIds: string[],
  /** 已完成且有真实回答证据的练习。 */ completedAttempts: PracticeAttempt[],
  /** 按练习标识索引的 AI 复盘。 */ reviewsByAttemptId: Readonly<
    Record<string, CardReviewMetadata>
  >,
  /** FSRS 状态迁移日志。 */ reviewLogs: CardReviewLog[],
  /** 当前评估时间。 */ evaluatedAt: number,
  /** 当前计划进入到期集合的卡片。 */ dueCardIds: string[] = [],
  /** 当前计划已经完成的到期卡片。 */ completedDueCardIds: string[] = []
): StagePolicyGateEvaluation[] => {
  const policy = stage.policy;
  if (!policy) return [];
  const scopedCardIds =
    policy.scope === 'all_cards'
      ? bundle.cards.map(card => card.cardId)
      : stageCardIds;
  const mastery = aggregateReviewPlanMastery({
    bundle,
    attempts: completedAttempts,
    reviewsByAttemptId,
    reviewLogs,
    cardIds: scopedCardIds,
    evaluatedAt,
  });
  return buildPolicyGateEvaluations(
    stage.id,
    policy,
    mastery,
    new Set(dueCardIds),
    new Set(completedDueCardIds),
    new Set(scopedCardIds),
    evaluatedAt
  );
};
