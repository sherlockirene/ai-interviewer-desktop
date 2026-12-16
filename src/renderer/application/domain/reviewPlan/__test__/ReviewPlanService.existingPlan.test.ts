// 加入已有复习计划和版本冲突测试。
import { describe, expect, it, vi } from 'vitest';
import type {
  ReviewPlan,
  ReviewPlanProposal,
} from 'shared/review-plan/types';
import { createAiTaskUserFacingStateRegistry } from 'renderer/application/flows/ai/aiTaskUserFacingState';
import { ReviewPlanService, type ConfirmReviewDirectionInput } from '../ReviewPlanService';
import { createFacade, direction, failedProposalDelivery, proposal, proposalDelivery } from './reviewPlanServiceTestFixtures';
describe('ReviewPlanService · 已有计划合并', () => {
  it('加入已有计划创建下一不可变版本且同一确认请求保持幂等', async () => {
    const state = createFacade();
    state.plans.set('plan-existing', { id: 'plan-existing', status: 'active', currentVersionId: 'version-old', graphSchemaVersion: 1, createdAt: 1, updatedAt: 2 });
    state.bundles.set('plan-existing', {
      plan: state.plans.get('plan-existing'),
      version: { id: 'version-old', planId: 'plan-existing', versionNumber: 2, title: '旧计划', goal: '旧目标', rationale: '旧依据', durationDays: 7, dailyMinutes: 20, intensity: 'standard', successCriteria: [], createdBy: 'ai', createdAt: 2 },
      stages: [], cards: [], newCardIntents: [],
    });
    const service = new ReviewPlanService({ facade: state.facade as any, generateProposal: vi.fn(async () => proposalDelivery(proposal('合并计划'))), now: () => 100, createId: prefix => `${prefix}-new` });
    const input = {
      requestId: 'confirm-merge', directionProposalId: direction.id,
      destination: { kind: 'existing_plan' as const, planId: 'plan-existing' },
      cards: [{ cardId: 'card-1', questionTitle: '缓存一致性', reviewFocus: '失败窗口', priority: 'high' as const }],
    };

    const first = await service.confirmDirection(input);
    const second = await service.confirmDirection(input);

    expect(first?.version.versionNumber).toBe(3);
    expect(first?.version.baseVersionId).toBe('version-old');
    expect(second?.version.id).toBe(first?.version.id);
    expect(state.facade.commitPlanVersion).toHaveBeenCalledTimes(1);
  });
  it('加入已有计划时保留原版本卡片并合并本次确认卡片', async () => {
    const state = createFacade();
    state.plans.set('plan-existing', {
      id: 'plan-existing',
      status: 'active',
      currentVersionId: 'version-old',
      graphSchemaVersion: 1,
      createdAt: 1,
      updatedAt: 2,
    });
    state.bundles.set('plan-existing', {
      plan: state.plans.get('plan-existing'),
      version: {
        id: 'version-old',
        planId: 'plan-existing',
        versionNumber: 2,
        title: '旧计划',
        goal: '旧目标',
        rationale: '旧依据',
        durationDays: 7,
        dailyMinutes: 20,
        intensity: 'standard',
        successCriteria: [],
        createdBy: 'ai',
        createdAt: 2,
      },
      stages: [
        {
          id: 'stage-old',
          planVersionId: 'version-old',
          order: 1,
          title: '旧阶段',
          objective: '保留旧卡',
          focusAreas: ['旧重点'],
          successCriteria: [],
          kind: 'main',
        },
      ],
      cards: [
        {
          planVersionId: 'version-old',
          stageId: 'stage-old',
          cardId: 'card-old',
          priority: 'medium',
          reason: '历史重点',
          source: 'existing_card',
          baselineScore: 61,
        },
      ],
      newCardIntents: [],
    });
    const service = new ReviewPlanService({
      facade: state.facade as any,
      generateProposal: vi.fn(async () => proposalDelivery(proposal('合并计划'))),
      now: () => 100,
      createId: prefix => `${prefix}-new`,
    });

    const input: ConfirmReviewDirectionInput = {
      requestId: 'confirm-merge-preserve-cards',
      directionProposalId: direction.id,
      destination: { kind: 'existing_plan', planId: 'plan-existing' },
      cards: [
        {
          cardId: 'card-1',
          questionTitle: '缓存一致性',
          reviewFocus: '失败窗口',
          priority: 'high',
        },
      ],
    };
    const result = await service.confirmDirection(input);
    const second = await service.confirmDirection(input);

    expect(result?.cards.map(card => card.cardId).sort()).toEqual([
      'card-1',
      'card-old',
    ]);
    expect(result?.cards.find(card => card.cardId === 'card-old')).toMatchObject({
      reason: '历史重点',
      baselineScore: 61,
    });
    expect(result?.version).toMatchObject({
      durationDays: 7,
      dailyMinutes: 4,
      intensity: 'standard',
    });
    expect(second?.version.id).toBe(result?.version.id);
    expect(state.facade.commitPlanVersion).toHaveBeenCalledTimes(1);
  });
  it('加入已有计划生成失败时返回失败且不改变原计划状态和版本', async () => {
    const state = createFacade();
    const malformedProposal: ReviewPlanProposal = {
      ...proposal(),
      stages: proposal().stages.map((stage, index) =>
        index === 0 ? { ...stage, title: ' ', objective: ' ' } : stage
      ),
    };
    state.plans.set('plan-existing', {
      id: 'plan-existing',
      status: 'active',
      currentVersionId: 'version-old',
      graphSchemaVersion: 1,
      createdAt: 1,
      updatedAt: 2,
    });
    state.bundles.set('plan-existing', {
      plan: state.plans.get('plan-existing'),
      version: {
        id: 'version-old',
        planId: 'plan-existing',
        versionNumber: 2,
        title: '旧计划',
        goal: '旧目标',
        rationale: '旧依据',
        durationDays: 7,
        dailyMinutes: 20,
        intensity: 'standard',
        successCriteria: [],
        createdBy: 'ai',
        createdAt: 2,
      },
      stages: [],
      cards: [],
      newCardIntents: [],
    });
    const service = new ReviewPlanService({
      facade: state.facade as any,
      generateProposal: vi.fn(async () => proposalDelivery(malformedProposal)),
      now: () => 100,
    });

    const result = await service.confirmDirection({
      requestId: 'confirm-merge-failed',
      directionProposalId: direction.id,
      destination: { kind: 'existing_plan', planId: 'plan-existing' },
      cards: [
        {
          cardId: 'card-1',
          questionTitle: '缓存一致性',
          reviewFocus: '失败窗口',
          priority: 'high',
        },
      ],
    });

    expect(result).toBeNull();
    expect(state.facade.updatePlanStatus).not.toHaveBeenCalled();
    expect(state.plans.get('plan-existing')).toMatchObject({
      status: 'active',
      currentVersionId: 'version-old',
    });
    expect(state.facade.commitPlanVersion).not.toHaveBeenCalled();
  });
  it('已有计划的 AI 硬失败只标记任务失败并保留旧版本', async () => {
    const state = createFacade();
    const oldPlan: ReviewPlan = {
      id: 'plan-existing-ai-failed',
      status: 'active',
      currentVersionId: 'version-old',
      graphSchemaVersion: 1,
      createdAt: 1,
      updatedAt: 2,
    };
    state.plans.set(oldPlan.id, oldPlan);
    const oldBundle = {
      plan: oldPlan,
      version: {
        id: 'version-old',
        planId: oldPlan.id,
        versionNumber: 2,
        title: '旧计划',
        goal: '旧目标',
        rationale: '旧依据',
        durationDays: 7,
        dailyMinutes: 20,
        intensity: 'standard' as const,
        successCriteria: [],
        createdBy: 'ai' as const,
        createdAt: 2,
      },
      stages: [],
      cards: [],
      newCardIntents: [],
    };
    state.bundles.set(oldPlan.id, oldBundle);
    const service = new ReviewPlanService({
      facade: state.facade as any,
      generateProposal: vi.fn(async () => {
        throw new Error('provider_merge_failed');
      }),
      now: () => 100,
    });

    const handle = await service.startDirectionConfirmation({
      requestId: 'confirm-existing-ai-failed',
      directionProposalId: direction.id,
      destination: { kind: 'existing_plan', planId: oldPlan.id },
      cards: [
        {
          cardId: 'card-1',
          questionTitle: '缓存一致性',
          reviewFocus: '失败窗口',
          priority: 'high',
        },
      ],
    });

    await expect(handle.completion).rejects.toThrow('provider_merge_failed');
    expect(state.facade.commitPlanVersion).not.toHaveBeenCalled();
    expect(state.bundles.get(oldPlan.id)).toBe(oldBundle);
    expect(state.plans.get(oldPlan.id)).toMatchObject({
      status: 'active',
      currentVersionId: 'version-old',
    });
    expect(await state.facade.getGenerationJob(handle.jobId)).toMatchObject({
      status: 'failed',
    });
  });

  it('已有计划收到失败交付时发布 failed 终态而不是静默 discarded', async () => {
    const state = createFacade();
    const oldPlan: ReviewPlan = {
      id: 'plan-existing-delivery-failed',
      status: 'active',
      currentVersionId: 'version-old',
      graphSchemaVersion: 1,
      createdAt: 1,
      updatedAt: 2,
    };
    state.plans.set(oldPlan.id, oldPlan);
    state.bundles.set(oldPlan.id, {
      plan: oldPlan,
      version: {
        id: 'version-old',
        planId: oldPlan.id,
        versionNumber: 2,
        title: '旧计划',
        goal: '旧目标',
        rationale: '旧依据',
        durationDays: 7,
        dailyMinutes: 20,
        intensity: 'standard' as const,
        successCriteria: [],
        createdBy: 'ai' as const,
        createdAt: 2,
      },
      stages: [],
      cards: [],
      newCardIntents: [],
    });
    const userFacingStateRegistry = createAiTaskUserFacingStateRegistry();
    const requestId = 'confirm-existing-delivery-failed';
    const providerError = Object.assign(
      new Error('provider_merge_failed'),
      { aiTaskPhase: 'provider_transport' as const }
    );
    const scope = {
      taskType: 'review-plan-generation',
      target: 'plan',
      requestId,
    };
    const service = new ReviewPlanService({
      facade: state.facade as any,
      generateProposal: vi.fn(async () =>
        failedProposalDelivery(providerError, scope, userFacingStateRegistry)
      ),
      now: () => 100,
    });

    const handle = await service.startDirectionConfirmation({
      requestId,
      directionProposalId: direction.id,
      destination: { kind: 'existing_plan', planId: oldPlan.id },
      cards: [
        {
          cardId: 'card-1',
          questionTitle: '缓存一致性',
          reviewFocus: '失败窗口',
          priority: 'high',
        },
      ],
    });

    await expect(handle.completion).rejects.toThrow('provider_merge_failed');
    expect(userFacingStateRegistry.get(scope)).toMatchObject({
      status: 'failed',
      hasUsableResult: false,
      failure: { origin: 'provider' },
    });
  });
});
