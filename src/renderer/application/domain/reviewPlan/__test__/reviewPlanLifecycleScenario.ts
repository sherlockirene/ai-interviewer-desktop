// 为复习计划纵向契约测试提供可复现的多计划、多卡片事实矩阵。
import type {
  CardMemoryState,
  PracticeAttempt,
  ReviewPlan,
  ReviewPlanVersionBundle,
} from 'shared/review-plan/types';

/** 固定场景使用的本地时间锚点。 */
export const LIFECYCLE_NOW = Date.parse('2026-07-26T10:00:00+08:00');

/** 构造一份带两个阶段的真实计划版本。 */
export const buildLifecycleBundle = (input: {
  /** 计划稳定标识。 */
  planId: string;
  /** 当前计划状态。 */
  status: ReviewPlan['status'];
  /** 当前版本创建时间。 */
  createdAt: number;
  /** 当前版本引用的原子卡片标识。 */
  cardIds: string[];
}): ReviewPlanVersionBundle => {
  const versionId = `${input.planId}-version`;
  return {
    plan: {
      id: input.planId,
      status: input.status,
      currentVersionId: versionId,
      graphSchemaVersion: 1,
      createdAt: input.createdAt,
      updatedAt: input.createdAt,
    },
    version: {
      id: versionId,
      planId: input.planId,
      versionNumber: 1,
      title: `${input.planId} 复习计划`,
      goal: '稳定掌握共享卡片',
      rationale: '来自固定生命周期场景',
      durationDays: 14,
      dailyMinutes: 24,
      intensity: 'standard',
      successCriteria: [{ type: 'card_coverage', rate: 1 }],
      createdBy: 'ai',
      createdAt: input.createdAt,
    },
    stages: [1, 2].map(order => ({
      id: `${input.planId}-stage-${order}`,
      planVersionId: versionId,
      order,
      title: order === 1 ? '建立框架' : '稳定迁移',
      objective: order === 1 ? '覆盖核心卡片' : '巩固后续卡片',
      focusAreas: order === 1 ? ['完整度'] : ['可靠性'],
      successCriteria: [{ type: 'minimum_attempts' as const, count: 1 }],
      kind: 'main' as const,
    })),
    cards: input.cardIds.map((cardId, index) => ({
      planVersionId: versionId,
      stageId: `${input.planId}-stage-${index < Math.ceil(input.cardIds.length / 2) ? 1 : 2}`,
      cardId,
      priority: index % 3 === 0 ? ('high' as const) : ('medium' as const),
      reason: '固定测试证据',
      source: 'existing_card' as const,
    })),
    newCardIntents: [],
  };
};

/** 构造一条带有效回答的完成态练习。 */
export const buildLifecycleAttempt = (input: {
  /** 练习稳定标识。 */
  id: string;
  /** 被练习的共享卡片。 */
  cardId: string;
  /** 发起练习的入口计划。 */
  planId: string;
  /** 发起练习时冻结的计划版本。 */
  planVersionId: string;
  /** 练习完成时间。 */
  completedAt: number;
  /** 正式排期或额外强化。 */
  practiceMode?: 'scheduled' | 'reinforcement';
}): PracticeAttempt => ({
  id: input.id,
  cardId: input.cardId,
  planId: input.planId,
  planVersionId: input.planVersionId,
  practiceMode: input.practiceMode ?? 'scheduled',
  answerText: `回答 ${input.cardId}`,
  audioBindings: [],
  selfRating: 'good',
  cardSnapshot: {
    cardId: input.cardId,
    contentVersion: 1,
    questionText: `问题 ${input.cardId}`,
    capturedAt: input.completedAt - 1_000,
  },
  status: 'completed',
  startedAt: input.completedAt - 1_000,
  completedAt: input.completedAt,
});

/** 构造一份全局唯一的卡片记忆状态。 */
export const buildLifecycleMemory = (input: {
  /** 被调度的原子卡片。 */
  cardId: string;
  /** FSRS 已确定的到期时间。 */
  dueAt: number;
  /** 当前并发控制版本。 */
  version?: number;
}): CardMemoryState => ({
  cardId: input.cardId,
  state: 'review',
  dueAt: input.dueAt,
  stability: 2,
  difficulty: 5,
  elapsedDays: 1,
  scheduledDays: 2,
  learningSteps: 0,
  repetitions: input.version ?? 1,
  lapses: 0,
  lastReviewedAt: LIFECYCLE_NOW - 86_400_000,
  schedulerVersion: 'fsrs-v1',
  version: input.version ?? 1,
});

/** 使用固定种子生成多对多计划矩阵，失败时可稳定复现。 */
export const buildSeededLifecycleMatrix = (
  /** 用于复现计划与卡片关联的固定种子。 */ seed: number
): ReviewPlanVersionBundle[] => {
  let state = seed >>> 0;
  const random = () => {
    state = (state * 1_664_525 + 1_013_904_223) >>> 0;
    return state / 0x1_0000_0000;
  };
  const cardIds = Array.from({ length: 20 }, (_, index) => `card-${index + 1}`);
  const statuses: ReviewPlan['status'][] = [
    'active',
    'active',
    'paused',
    'completed',
    'active',
  ];
  return statuses.map((status, planIndex) => {
    const selected = cardIds.filter(() => random() < 0.48);
    if (selected.length < 4) {
      selected.push(...cardIds.slice(planIndex * 2, planIndex * 2 + 4));
    }
    return buildLifecycleBundle({
      planId: `seed-${seed}-plan-${planIndex + 1}`,
      status,
      createdAt: LIFECYCLE_NOW - (planIndex + 1) * 86_400_000,
      cardIds: [...new Set(selected)],
    });
  });
};

/** 构造阶段顺序解锁、阶段条件相互独立的三阶段固定计划。 */
export const buildStageIsolationBundle = (input?: {
  /** 测试计划标识。 */
  planId?: string;
  /** 测试计划版本创建时间。 */
  createdAt?: number;
  /** 测试计划持续天数。 */
  durationDays?: number;
  /** 测试计划每日投入分钟数。 */
  dailyMinutes?: number;
}): ReviewPlanVersionBundle => {
  const planId = input?.planId ?? 'stage-isolation-plan';
  const createdAt = input?.createdAt ?? LIFECYCLE_NOW - 86_400_000;
  const versionId = `${planId}-version`;
  const stages = [
    {
      id: `${planId}-stage-1`,
      planVersionId: versionId,
      order: 1,
      title: '阶段一',
      objective: '建立基础覆盖',
      focusAreas: ['覆盖'],
      successCriteria: [{ type: 'minimum_attempts' as const, count: 1 }],
      kind: 'main' as const,
    },
    {
      id: `${planId}-stage-2`,
      planVersionId: versionId,
      order: 2,
      title: '阶段二',
      objective: '稳定输出',
      focusAreas: ['稳定性'],
      successCriteria: [
        { type: 'rating_streak' as const, rating: 'good' as const, count: 2 },
      ],
      kind: 'main' as const,
    },
    {
      id: `${planId}-stage-3`,
      planVersionId: versionId,
      order: 3,
      title: '阶段三',
      objective: '完成独立覆盖',
      focusAreas: ['完整度'],
      successCriteria: [{ type: 'card_coverage' as const, rate: 1 }],
      kind: 'main' as const,
    },
  ];
  const cards = [
    { cardId: 'stage-card-a', stageId: stages[0].id },
    { cardId: 'stage-card-b', stageId: stages[1].id },
    { cardId: 'stage-card-c', stageId: stages[2].id },
  ].map(card => ({
    planVersionId: versionId,
    stageId: card.stageId,
    cardId: card.cardId,
    priority: 'medium' as const,
    reason: '阶段隔离生命周期测试',
    source: 'existing_card' as const,
  }));
  return {
    plan: {
      id: planId,
      status: 'active',
      currentVersionId: versionId,
      graphSchemaVersion: 1,
      createdAt,
      updatedAt: createdAt,
    },
    version: {
      id: versionId,
      planId,
      versionNumber: 1,
      title: '阶段隔离测试计划',
      goal: '验证阶段按顺序解锁且条件相互独立',
      rationale: '固定测试场景',
      durationDays: input?.durationDays ?? 3,
      dailyMinutes: input?.dailyMinutes ?? 8,
      intensity: 'standard',
      successCriteria: [{ type: 'card_coverage', rate: 1 }],
      createdBy: 'user',
      createdAt,
    },
    stages,
    cards,
    newCardIntents: [],
  };
};
