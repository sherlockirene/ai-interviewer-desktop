// 在 AI 语义提案与可执行计划之间补齐可由客户端确定的机械约束。

import type { ReviewPlanGenerationTaskInput } from 'lib/ai/taskSpecs/reviewPlanTaskSpecs';
import type {
  ReviewPlanCreationDirection,
  ReviewPlanProposal,
  ReviewPlanProposalNormalizationWarning,
  ReviewPlanStageSkeleton,
  StageSuccessRule,
} from 'shared/review-plan/types';

/** 归一化完整计划候选所需的冻结输入。 */
export interface NormalizeReviewPlanProposalInput {
  /** AI 已解析但尚未信任的候选计划。 */
  proposal: ReviewPlanProposal;
  /** 本次确认纳入计划的全部真实短编号证据。 */
  evidence: ReviewPlanGenerationTaskInput['evidence'];
  /** 用户已经确认的训练方向。 */
  direction: ReviewPlanCreationDirection;
  /** 用户明确覆盖的目标和时间投入。 */
  userOverrides?: ReviewPlanGenerationTaskInput['userOverrides'];
  /** 程序根据卡量和阶段窗口派生的计划建议，优先于旧 AI 字段。 */
  recommendation?: {
    durationDays: number;
    dailyMinutes: number;
  };
  /** 程序预先编译的新计划阶段骨架。 */
  stageSkeleton?: ReviewPlanStageSkeleton[];
}

const hasExposureRule = (/** 阶段规则。 */ rules: StageSuccessRule[]) =>
  rules.some(rule => ['minimum_attempts', 'card_coverage'].includes(rule.type));

const hasMasteryRule = (/** 阶段规则。 */ rules: StageSuccessRule[]) =>
  rules.some(rule =>
    ['rating_streak', 'ai_score_threshold'].includes(rule.type)
  );

/** 为已有语义阶段补齐程序能够稳定执行的最低退出策略。 */
const normalizeStageRules = (
  /** AI 返回的可识别规则。 */ rules: StageSuccessRule[]
): StageSuccessRule[] => {
  const normalized = [...rules];
  if (!hasExposureRule(normalized)) {
    normalized.push({
      type: 'card_coverage',
      rate: 1,
      provenance: 'system_policy',
    });
  }
  if (!hasMasteryRule(normalized)) {
    normalized.push({
      type: 'rating_streak',
      rating: 'good',
      count: 2,
      provenance: 'system_policy',
    });
  }
  return normalized;
};

/** 把弱模型提案稳定恢复为可校验候选，不虚构训练阶段或内容。 */
export const normalizeReviewPlanProposal = (
  /** 候选计划及其真实输入边界。 */ input: NormalizeReviewPlanProposalInput
): ReviewPlanProposal => {
  const evidenceById = new Map(
    input.evidence.map(item => [item.evidenceId, item])
  );
  const assignedIds = new Set<string>();
  const normalizationWarnings: ReviewPlanProposalNormalizationWarning[] = [
    ...(input.proposal.normalizationWarnings ?? []),
  ];
  const warningKeys = new Set(
    normalizationWarnings.map(warning => JSON.stringify(warning))
  );
  const addWarning = (
    /** 被丢弃的字段警告。 */ warning: ReviewPlanProposalNormalizationWarning
  ) => {
    const key = JSON.stringify(warning);
    if (warningKeys.has(key)) return;
    warningKeys.add(key);
    normalizationWarnings.push(warning);
  };
  const collectRelatedEvidenceIds = (
    /** AI 提供的一个阶段语义。 */ stage: ReviewPlanProposal['stages'][number]
  ): string[] => {
    const seen = new Set<string>();
    return stage.relatedEvidenceIds.flatMap(evidenceId => {
      if (!evidenceById.has(evidenceId)) {
        addWarning({
          code: 'unknown_evidence_id',
          evidenceId,
          stageOrder: stage.order,
        });
        return [];
      }
      if (seen.has(evidenceId)) {
        addWarning({
          code: 'duplicate_evidence_id',
          evidenceId,
          stageOrder: stage.order,
        });
        return [];
      }
      seen.add(evidenceId);
      return [evidenceId];
    });
  };

  const sortedProposalStages = input.proposal.stages
    .slice()
    .sort((left, right) => left.order - right.order)
    .slice(0, 5);
  const stages = input.stageSkeleton?.length
    ? input.stageSkeleton.map(skeleton => {
        const semantic = sortedProposalStages.find(
          stage => stage.order === skeleton.order
        );
        const relatedEvidenceIds = semantic
          ? collectRelatedEvidenceIds(semantic)
          : [];
        return {
          order: skeleton.order,
          title:
            semantic?.title ||
            (skeleton.template === 'baseline'
              ? '建立基线'
              : skeleton.template === 'stabilize'
                ? '稳定掌握'
                : '迁移验证'),
          objective: semantic?.objective || skeleton.policySummary,
          focusAreas: semantic?.focusAreas ?? [],
          relatedEvidenceIds,
          successCriteria: semantic?.successCriteria ?? [],
        };
      })
    : sortedProposalStages.map((stage, index) => ({
        ...stage,
        order: index + 1,
        relatedEvidenceIds: [] as string[],
        successCriteria: normalizeStageRules(stage.successCriteria),
      }));
  const stageByOriginalOrder = new Map(
    stages.map(stage => [stage.order, stage])
  );

  if (input.stageSkeleton?.length) {
    const skeletonOrders = new Set(
      input.stageSkeleton.map(skeleton => skeleton.order)
    );
    for (const originalStage of input.proposal.stages) {
      if (!skeletonOrders.has(originalStage.order)) {
        addWarning({
          code: 'unknown_stage_order',
          stageOrder: originalStage.order,
        });
      }
    }
  } else {
    for (const originalStage of input.proposal.stages) {
      const stage = stageByOriginalOrder.get(originalStage.order);
      if (!stage) {
        addWarning({
          code: 'unknown_stage_order',
          stageOrder: originalStage.order,
        });
        continue;
      }
      for (const evidenceId of originalStage.relatedEvidenceIds) {
        if (!evidenceById.has(evidenceId)) {
          addWarning({
            code: 'unknown_evidence_id',
            evidenceId,
            stageOrder: originalStage.order,
          });
          continue;
        }
        if (
          stage.relatedEvidenceIds.includes(evidenceId) ||
          assignedIds.has(evidenceId)
        ) {
          addWarning({
            code: 'duplicate_evidence_id',
            evidenceId,
            stageOrder: originalStage.order,
          });
          continue;
        }
        stage.relatedEvidenceIds.push(evidenceId);
        assignedIds.add(evidenceId);
      }
    }
  }

  if (!input.stageSkeleton?.length) {
    // 旧契约缺失归属只做稳定分配：优先放入卡片数最少的阶段。
    for (const evidence of input.evidence) {
      if (assignedIds.has(evidence.evidenceId) || stages.length === 0) continue;
      const target = stages.reduce((least, stage) =>
        stage.relatedEvidenceIds.length < least.relatedEvidenceIds.length
          ? stage
          : least
      );
      target.relatedEvidenceIds.push(evidence.evidenceId);
      assignedIds.add(evidence.evidenceId);
    }
  }

  const cardAssignments = stages.flatMap(stage =>
    stage.relatedEvidenceIds.flatMap(evidenceId => {
      const evidence = evidenceById.get(evidenceId);
      const previousAssignment = input.proposal.cardAssignments.find(
        assignment =>
          assignment.evidenceId === evidenceId &&
          stageByOriginalOrder.get(assignment.stageOrder)?.order === stage.order
      );
      return evidence
        ? [
            {
              evidenceId,
              stageOrder: stage.order,
              priority: evidence.priority,
              reason:
                previousAssignment?.reason ||
                evidence.reviewFocus ||
                '纳入已确认训练方向',
            },
          ]
        : [];
    })
  );
  const validStageOrders = new Set(stages.map(stage => stage.order));
  const fallbackStageOrder = stages[0]?.order ?? 0;
  const successCriteria = input.proposal.successCriteria.length
    ? input.proposal.successCriteria
    : [
        {
          type: 'card_coverage' as const,
          rate: 1,
          provenance: 'system_policy' as const,
        },
        {
          type: 'due_completion_rate' as const,
          rate: 0.9,
          provenance: 'system_policy' as const,
        },
      ];

  return {
    ...input.proposal,
    title: input.proposal.title || input.direction.title,
    goal:
      input.userOverrides?.goal ||
      input.proposal.goal ||
      input.direction.expectedOutcome,
    rationale: input.proposal.rationale || input.direction.reason,
    suggestedDurationDays:
      input.recommendation?.durationDays ??
      input.userOverrides?.durationDays ??
      input.proposal.suggestedDurationDays,
    suggestedDailyMinutes:
      input.recommendation?.dailyMinutes ??
      input.proposal.suggestedDailyMinutes,
    stages,
    cardAssignments,
    newCardIntents: input.proposal.newCardIntents.map(intent => ({
      ...intent,
      stageOrder: validStageOrders.has(intent.stageOrder)
        ? intent.stageOrder
        : fallbackStageOrder,
    })),
    successCriteria,
    ...(normalizationWarnings.length > 0
      ? { normalizationWarnings }
      : {}),
  };
};
