// 复习计划 AI 生成硬失败时创建确定性、可执行的系统兜底提案。

import type {
  ReviewPlanCreationDirection,
  ReviewPriority,
  ReviewPlanProposal,
  ReviewPlanStageSkeleton,
  ReviewPlanStageTemplate,
} from 'shared/review-plan/types';

/** 生成系统兜底提案所需的冻结输入。 */
export interface SystemFallbackProposalInput {
  /** 用户确认的训练方向语义。 */
  direction: Pick<
    ReviewPlanCreationDirection,
    'title' | 'reason' | 'expectedOutcome' | 'focusDimensions'
  >;
  /** 程序编译出的至少包含首阶段的阶段骨架。 */
  stageSkeleton: [ReviewPlanStageSkeleton, ...ReviewPlanStageSkeleton[]];
  /** 用户确认纳入计划的真实卡片重点和优先级。 */
  confirmedCards: Array<{ priority: ReviewPriority; reviewFocus: string }>;
  /** 用户覆盖的计划目标。 */
  goal?: string;
  /** Service 已解析的计划持续天数。 */
  durationDays: number;
  /** Service 已解析的每日投入分钟数。 */
  dailyMinutes: number;
}

/** 稳定映射程序阶段模板的中文标题。 */
const FALLBACK_STAGE_TITLES: Record<ReviewPlanStageTemplate, string> = {
  baseline: '建立基线',
  stabilize: '稳定掌握',
  transfer: '迁移验证',
};

/** 为确认卡片生成稳定的短证据编号。 */
const createEvidenceId = (/** 卡片在确认列表中的零基索引。 */ index: number) =>
  `Q${index + 1}`;

/**
 * 根据受信阶段骨架创建不依赖 AI 或 IO 的完整系统兜底提案。
 *
 * @param input 方向、阶段骨架、确认卡片和已解析预算。
 * @returns 可继续经过 normalize、validate 和 commit 的完整提案。
 */
export const createSystemFallbackProposal = (
  input: SystemFallbackProposalInput
): ReviewPlanProposal => {
  const evidenceIds = input.confirmedCards.map((_, index) =>
    createEvidenceId(index)
  );
  const firstStageOrder = input.stageSkeleton[0].order;
  const focusAreas =
    input.direction.focusDimensions.length > 0
      ? [...input.direction.focusDimensions]
      : ['已确认训练方向'];

  return {
    title: `${input.direction.title}复习计划`,
    goal: input.goal || input.direction.expectedOutcome,
    rationale:
      input.direction.reason ||
      'AI 生成不可用，已根据程序阶段骨架创建可执行复习计划。',
    suggestedDurationDays: input.durationDays,
    suggestedDailyMinutes: input.dailyMinutes,
    stages: input.stageSkeleton.map((stage, index) => ({
      order: stage.order,
      title: FALLBACK_STAGE_TITLES[stage.template],
      objective: stage.policySummary,
      focusAreas: [...focusAreas],
      relatedEvidenceIds: index === 0 ? [...evidenceIds] : [],
      successCriteria: [],
    })),
    cardAssignments: input.confirmedCards.map((card, index) => ({
      evidenceId: createEvidenceId(index),
      stageOrder: firstStageOrder,
      priority: card.priority,
      reason: card.reviewFocus || '纳入已确认训练方向',
    })),
    newCardIntents: [],
    successCriteria: [],
  };
};
