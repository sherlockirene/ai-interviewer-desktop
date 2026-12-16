// 从现有计划事实构建预算化、无敏感正文的 AI 诊断快照。

import {
  aiContextBudgetTools,
  type AiContextBudgetTools,
} from 'lib/ai/context/aiContextBudget';
import type { CardReviewMetadata } from 'renderer/application/domain/replay/review/types';
import type {
  CardMemoryState,
  CardReviewLog,
  DailyQueueSnapshot,
  PracticeAttempt,
  ReviewPlanDiagnosisTaskInput,
  ReviewPlanEvaluation,
  ReviewPlanVersionBundle,
  ReviewPracticeCard,
} from 'shared/review-plan/types';
import { aggregateReviewPlanProgress } from './reviewPlanProgressAggregation';
import { selectReviewPlanDiagnosisEvidence } from './reviewPlanDiagnosisEvidenceSelector';
import { selectReviewPlanCompatibleAttempts } from './reviewPlanAttemptEvidenceSelector';
import {
  createReviewPlanDiagnosisSnapshot,
  mapReviewPlanDiagnosisAttempt,
  type ReviewPlanDiagnosisMappedCard,
} from './reviewPlanDiagnosisSnapshotMapping';

/** 快照短编号与真实业务标识的本地映射，不进入 AI 正文。 */
export interface ReviewPlanDiagnosisReferenceMap {
  /** 阶段短编号到真实阶段标识。 */
  stages: Record<string, string>;
  /** 卡片短编号到真实卡片标识。 */
  cards: Record<string, string>;
  /** 练习短编号到真实练习标识。 */
  attempts: Record<string, string>;
  /** 指标短编号到稳定指标标识。 */
  metrics: Record<string, string>;
}

/** 构建诊断快照所需的全部现有真相源。 */
export interface BuildReviewPlanDiagnosisSnapshotInput {
  /** 当前不可变计划版本。 */
  bundle: ReviewPlanVersionBundle;
  /** 当前版本的确定性评估结果。 */
  evaluation: ReviewPlanEvaluation;
  /** 可能包含其他计划或旧版本的练习集合。 */
  attempts: PracticeAttempt[];
  /** 按练习标识索引的既有单卡复盘。 */
  reviewsByAttemptId: Readonly<Record<string, CardReviewMetadata>>;
  /** 按真实卡片标识索引的当前卡片内容。 */
  cardsById: Readonly<Record<string, ReviewPracticeCard>>;
  /** 当前计划卡片的 FSRS 记忆状态。 */
  memoryStates: CardMemoryState[];
  /** 当前计划卡片的不可变 FSRS 状态迁移日志。 */
  reviewLogs?: CardReviewLog[];
  /** 最近生成的确定性今日队列。 */
  queue?: DailyQueueSnapshot;
  /** 本次快照计算时间。 */
  now: number;
  /** 统一 AI 策略为当前 Provider、模型和任务解析出的输入预算。 */
  inputBudgetTokens: number;
  /** 测试可注入的公共 token 预算工具。 */
  budgetTools?: AiContextBudgetTools;
}

/** 快照可用或核心结构超过预算的显式结果。 */
export type ReviewPlanDiagnosisSnapshotBuildResult =
  | {
      /** 已生成完整可序列化快照。 */
      status: 'ready';
      /** 实际发送给 AI 的诊断输入。 */
      snapshot: ReviewPlanDiagnosisTaskInput;
      /** 仅留在客户端的短编号映射。 */
      referenceMap: ReviewPlanDiagnosisReferenceMap;
      /** 最终快照的估算 token 数。 */
      estimatedTokens: number;
    }
  | {
      /** 不可拆分核心结构已超过预算。 */
      status: 'budget_insufficient';
      /** 供通知和 debug 使用的稳定错误码。 */
      errorCode: 'diagnosis_input_budget_insufficient';
      /** 核心结构需要的估算 token 数。 */
      requiredTokens: number;
      /** 当前任务允许的输入 token 数。 */
      budgetTokens: number;
    };

const DAY_MS = 86_400_000;

/** 构建快照与本地引用映射，预算不足时仅舍弃完整卡片对象。 */
export const buildReviewPlanDiagnosisSnapshot = (
  /** 计划事实、当前时钟和统一输入预算。 */
  input: BuildReviewPlanDiagnosisSnapshotInput
): ReviewPlanDiagnosisSnapshotBuildResult => {
  const tools = input.budgetTools ?? aiContextBudgetTools;
  const eligibleAttempts = selectReviewPlanCompatibleAttempts({
    bundle: input.bundle,
    attempts: input.attempts,
  });
  const attemptById = new Map(
    eligibleAttempts.map(attempt => [attempt.id, attempt])
  );
  const progress = aggregateReviewPlanProgress({
    bundle: input.bundle,
    queue: input.queue,
    attempts: eligibleAttempts,
    reviewsByAttemptId: input.reviewsByAttemptId,
    memoryStates: input.memoryStates,
    reviewLogs: input.reviewLogs,
    now: input.now,
  });
  const orderedStages = [...input.bundle.stages].sort(
    (left, right) => left.order - right.order
  );
  const stageRefById = new Map(
    orderedStages.map((stage, index) => [stage.id, `S${index + 1}` as const])
  );
  const cardRefById = new Map(
    input.bundle.cards.map((card, index) => [
      card.cardId,
      `C${index + 1}` as const,
    ])
  );
  const attemptRefById = new Map(
    eligibleAttempts.map((attempt, index) => [
      attempt.id,
      `A${index + 1}` as const,
    ])
  );
  const metricIds = [
    ...new Set(
      input.evaluation.triggerReasons.flatMap(trigger =>
        trigger.evidence.flatMap(evidence =>
          evidence.kind === 'metric' ? [evidence.metricId] : []
        )
      )
    ),
  ];
  const metricRefById = new Map(
    metricIds.map((metricId, index) => [metricId, `M${index + 1}` as const])
  );
  const selectedCandidates = selectReviewPlanDiagnosisEvidence({
    bundle: input.bundle,
    evaluation: input.evaluation,
    attempts: eligibleAttempts,
    activeStageId:
      progress.activeStageIndex >= 0
        ? progress.stageProgress[progress.activeStageIndex]?.stage.id
        : undefined,
  });
  const memoryByCardId = new Map(
    input.memoryStates.map(memory => [memory.cardId, memory])
  );
  const candidateCards: ReviewPlanDiagnosisMappedCard[] =
    selectedCandidates.flatMap(candidate => {
      const relation = input.bundle.cards.find(
        card => card.cardId === candidate.cardId
      );
      const card = input.cardsById[candidate.cardId];
      const cardRef = cardRefById.get(candidate.cardId);
      const stageRef = relation
        ? stageRefById.get(relation.stageId)
        : undefined;
      if (!relation || !card || !cardRef || !stageRef) return [];
      const memory = memoryByCardId.get(candidate.cardId);
      return [
        {
          cardRef,
          stageRef,
          priority: relation.priority,
          questionTitle: card.questionText,
          ...(typeof relation.baselineScore === 'number'
            ? { baselineScore: relation.baselineScore }
            : {}),
          ...(candidate.attemptIds
            .map(id => input.reviewsByAttemptId[id]?.reviewFocus?.trim())
            .find(Boolean)
            ? {
                reviewFocus: candidate.attemptIds
                  .map(id => input.reviewsByAttemptId[id]?.reviewFocus?.trim())
                  .find(Boolean),
              }
            : {}),
          ...(memory
            ? {
                memory: {
                  state: memory.state,
                  stability: memory.stability,
                  difficulty: memory.difficulty,
                  lapses: memory.lapses,
                },
              }
            : {}),
          attempts: candidate.attemptIds.flatMap(attemptId => {
            const attempt = attemptById.get(attemptId);
            const attemptRef = attemptRefById.get(attemptId);
            return attempt && attemptRef
              ? [
                  mapReviewPlanDiagnosisAttempt(
                    attempt,
                    input.reviewsByAttemptId[attemptId],
                    attemptRef
                  ),
                ]
              : [];
          }),
        },
      ];
    });
  const planQueueItems = (input.queue?.items ?? []).filter(item =>
    item.planIds.includes(input.bundle.plan.id)
  );
  const policySelectedAttemptCount = candidateCards.reduce(
    (total, card) => total + card.attempts.length,
    0
  );
  const elapsedDays = Math.max(
    0,
    Math.floor((input.now - input.bundle.version.createdAt) / DAY_MS)
  );
  const buildSnapshot = (evidenceCards: ReviewPlanDiagnosisMappedCard[]) =>
    createReviewPlanDiagnosisSnapshot({
      bundle: input.bundle,
      evaluation: input.evaluation,
      progress,
      stageRefById,
      cardRefById,
      attemptRefById,
      metricRefById,
      planQueueItems,
      elapsedDays,
      evidenceCards,
      availableCardCount: candidateCards.length,
      availableAttemptCount: eligibleAttempts.length,
      policySelectedAttemptCount,
      deferredCount: input.queue?.deferredCount ?? 0,
    });
  const coreSnapshot = buildSnapshot([]);
  const budgetTokens = Math.max(0, Math.floor(input.inputBudgetTokens));
  const coreTokens = tools.estimateTokens(JSON.stringify(coreSnapshot));
  if (coreTokens > budgetTokens) {
    return {
      status: 'budget_insufficient',
      errorCode: 'diagnosis_input_budget_insufficient',
      requiredTokens: coreTokens,
      budgetTokens,
    };
  }
  const includedCards: typeof candidateCards = [];
  for (const card of candidateCards) {
    const candidateSnapshot = buildSnapshot([...includedCards, card]);
    if (
      tools.estimateTokens(JSON.stringify(candidateSnapshot)) <= budgetTokens
    ) {
      includedCards.push(card);
    }
  }
  const snapshot = buildSnapshot(includedCards);
  const includedCardRefs = new Set(includedCards.map(card => card.cardRef));
  const includedAttemptRefs = new Set(
    includedCards.flatMap(card =>
      card.attempts.map(attempt => attempt.attemptRef)
    )
  );
  return {
    status: 'ready',
    snapshot,
    referenceMap: {
      stages: Object.fromEntries(
        [...stageRefById].map(([id, ref]) => [ref, id])
      ),
      cards: Object.fromEntries(
        [...cardRefById]
          .filter(([, ref]) => includedCardRefs.has(ref))
          .map(([id, ref]) => [ref, id])
      ),
      attempts: Object.fromEntries(
        [...attemptRefById]
          .filter(([, ref]) => includedAttemptRefs.has(ref))
          .map(([id, ref]) => [ref, id])
      ),
      metrics: Object.fromEntries(
        [...metricRefById].map(([id, ref]) => [ref, id])
      ),
    },
    estimatedTokens: tools.estimateTokens(JSON.stringify(snapshot)),
  };
};
