// ReviewPlanService 测试共享的方向、提案与内存 Facade 夹具。
import { vi } from 'vitest';
import {
  createAiTaskBusinessDelivery,
  type AiTaskBusinessDelivery,
} from 'renderer/application/flows/ai/aiTaskBusinessDelivery';
import { createAiTaskDeliveryContext } from 'renderer/application/flows/ai/aiTaskOutcome';
import { createTestAiTaskPresentationScope } from 'renderer/application/flows/ai/__test__/createTestAiTaskPresentationScope';
import type { AiTaskBusinessFailureReport } from 'renderer/application/flows/ai/aiTaskBusinessAdapter';
import {
  publishAiTaskUserFacingFailure,
  type AiTaskUserFacingStateRegistry,
} from 'renderer/application/flows/ai/aiTaskUserFacingState';
import type {
  ReviewPlan,
  ReviewPlanArtifact,
  ReviewPlanProposal,
  StudyDirectionProposal,
} from 'shared/review-plan/types';
import type { AiTaskPresentationScope } from 'renderer/application/flows/ai/aiTaskPresentationStore';

export const direction: StudyDirectionProposal = {
  id: 'direction-1',
  source: {
    kind: 'session_review',
    sessionId: 'session-1',
    reviewFingerprint: 'review-1',
  },
  suggestion: {
    id: 'suggestion-1',
    title: '补齐失败恢复表达',
    reason: '两张卡缺少异常路径',
    expectedOutcome: '能够完整解释失败闭环',
    relatedEvidenceIds: ['Q1', 'Q2'],
    focusDimensions: ['完整度'],
    priority: 'high',
  },
  relatedCardIds: ['card-1', 'card-2'],
  inputFingerprint: 'fingerprint-1',
  status: 'available',
  createdAt: 1,
};
export const proposal = (/** 计划标题。 */ title = '失败恢复训练'): ReviewPlanProposal => ({
  title,
  goal: '完整说明失败窗口、补偿和验证方式',
  rationale: '方向证据集中暴露失败闭环缺口',
  suggestedDurationDays: 14,
  suggestedDailyMinutes: 25,
  stages: [
    {
      order: 1,
      title: '失败边界',
      objective: '识别并解释失败窗口',
      focusAreas: ['失败窗口'],
      relatedEvidenceIds: ['Q1'],
      successCriteria: [
        { type: 'minimum_attempts', count: 2 },
        { type: 'rating_streak', rating: 'good', count: 2 },
      ],
    },
    {
      order: 2,
      title: '验证闭环',
      objective: '用指标验证补偿是否生效',
      focusAreas: ['验证指标'],
      relatedEvidenceIds: ['Q2'],
      successCriteria: [
        { type: 'card_coverage', rate: 1 },
        {
          type: 'ai_score_threshold',
          score: 75,
          minimumCoverage: 0.8,
        },
      ],
    },
  ],
  cardAssignments: [
    { evidenceId: 'Q1', stageOrder: 1, priority: 'high', reason: '关键缺口' },
    { evidenceId: 'Q2', stageOrder: 2, priority: 'medium', reason: '关联缺口' },
  ],
  newCardIntents: [],
  successCriteria: [{ type: 'card_coverage', rate: 1 }],
});

/** 将测试用计划提案包装为真实业务交付对象，模拟统一执行器的输出。 */
export const proposalDelivery = (
  /** 中文：TaskSpec 已解释出的计划提案。 */
  value: ReviewPlanProposal = proposal()
): AiTaskBusinessDelivery<ReviewPlanProposal> =>
  createAiTaskBusinessDelivery({
    outcome: {
      status: 'complete',
      result: value,
      terminalReason: 'completed',
    },
    context: createAiTaskDeliveryContext(),
    // 中文：测试夹具模拟执行器已经绑定的计划生成请求作用域。
    presentationScope: createTestAiTaskPresentationScope({
      sessionId: 'session-1',
      taskType: 'review-plan-generation',
      target: 'plan',
      requestIdPrefix: 'review-plan-proposal',
    }),
  });

/** 创建测试中的失败交付，模拟公共执行器已经保留了原始请求错误。 */
export const failedProposalDelivery = (
  /** 中文：供业务兜底或错误状态消费的原始失败原因。 */
  error: unknown,
  /** 中文：测试需要验证用户可见终态时使用的真实请求作用域。 */
  presentationScope?: AiTaskPresentationScope,
  /** 中文：测试注入的公共终态注册表；模拟运行时绑定关系。 */
  userFacingStateRegistry?: AiTaskUserFacingStateRegistry
): AiTaskBusinessDelivery<ReviewPlanProposal> =>
  createAiTaskBusinessDelivery({
    outcome: { status: 'failed', error },
    context: createAiTaskDeliveryContext(),
    // 中文：未显式指定时也提供独立作用域，保持失败终态可以被公共层发布。
    presentationScope:
      presentationScope ??
      createTestAiTaskPresentationScope({
        sessionId: 'session-1',
        taskType: 'review-plan-generation',
        target: 'plan',
        requestIdPrefix: 'review-plan-failed',
      }),
    ...(userFacingStateRegistry
      ? { userFacing: { registry: userFacingStateRegistry } }
      : {}),
  });

/** 将测试中的 Delivery 前失败转交同一公共用户终态发布能力。 */
export const reportTestAiTaskFailure = (
  /** 中文：测试使用的独立终态注册表。 */
  registry: AiTaskUserFacingStateRegistry
) => (
  /** 中文：待归一化的计划请求失败及其完整作用域参数。 */
  input: AiTaskBusinessFailureReport
): void => {
  publishAiTaskUserFacingFailure({
    registry,
    scope: {
      ...(input.sessionId ? { sessionId: input.sessionId } : {}),
      taskType: input.taskType,
      ...(input.target ? { target: input.target } : {}),
      ...(input.cardId ? { cardId: input.cardId } : {}),
      requestId: String(input.requestId),
    },
    error: input.error,
    fallbackOrigin: input.fallbackOrigin,
    ...(input.requestContext ? { requestContext: input.requestContext } : {}),
  });
};

/** 创建只记录副作用的计划 Facade。 */
export const createFacade = () => {
  const plans = new Map<string, ReviewPlan>();
  const artifacts = new Map<string, ReviewPlanArtifact>();
  const bundles = new Map<string, any>();
  const jobs = new Map<string, any>();
  return {
    plans,
    artifacts,
    bundles,
    facade: {
      getStudyDirectionProposal: vi.fn(
        async (): Promise<StudyDirectionProposal | null> => direction
      ),
      createPlan: vi.fn(async (plan: ReviewPlan) => {
        if (!plans.has(plan.id)) plans.set(plan.id, plan);
        return plans.get(plan.id)!;
      }),
      getCurrentPlanBundle: vi.fn(async (planId: string) => bundles.get(planId) ?? null),
      saveArtifact: vi.fn(async (artifact: ReviewPlanArtifact) => {
        artifacts.set(artifact.id, artifact);
        return artifact;
      }),
      getArtifact: vi.fn(async (artifactId: string) => artifacts.get(artifactId) ?? null),
      commitPlanVersion: vi.fn(async (input: any) => {
        const currentPlan = plans.get(input.planId);
        if (!currentPlan) throw new Error('review_plan_not_found');
        const plan: ReviewPlan = { ...currentPlan, status: input.nextPlanStatus, currentVersionId: input.version.id, updatedAt: input.committedAt };
        plans.set(input.planId, plan);
        const bundle = { plan, version: input.version, stages: input.stages, cards: input.cards, newCardIntents: input.newCardIntents };
        bundles.set(input.planId, bundle);
        return bundle;
      }),
      updatePlanStatus: vi.fn(async (planId: string, status: ReviewPlan['status'], updatedAt: number) => {
        const plan = { ...plans.get(planId)!, status, updatedAt };
        plans.set(planId, plan);
        return plan;
      }),
      saveGraphCheckpoint: vi.fn(async (checkpoint: any) => checkpoint),
      saveGenerationJob: vi.fn(async (job: any) => {
        jobs.set(job.id, job);
        return job;
      }),
      getGenerationJob: vi.fn(async (id: string) => jobs.get(id) ?? null),
      listGenerationJobs: vi.fn(async () => [...jobs.values()]),
    },
  };
};
