// 复习计划失败任务重试与恢复测试。
import { describe, expect, it, vi } from 'vitest';
import { bindAiTaskTerminalNotifications } from 'renderer/application/flows/ai/aiTaskTerminalNotification';
import { createAiTaskUserFacingStateRegistry } from 'renderer/application/flows/ai/aiTaskUserFacingState';
import { ReviewPlanService } from '../ReviewPlanService';
import { createFacade, direction, failedProposalDelivery, proposal, proposalDelivery } from './reviewPlanServiceTestFixtures';
describe('ReviewPlanService · 失败任务重试', () => {
  it('regenerate 的 selection 配置错误不创建第二版本并保留冻结输入和练习事实', async () => {
    const state = createFacade();
    const notify = vi.fn();
    const userFacingStateRegistry = createAiTaskUserFacingStateRegistry();
    const disposeNotifications = bindAiTaskTerminalNotifications({
      registry: userFacingStateRegistry,
      notificationCenter: { notify } as any,
    });
    const generateProposal = vi
      .fn()
      .mockResolvedValueOnce(
        failedProposalDelivery(
          new Error('provider_call_failed')
        )
      )
      .mockResolvedValueOnce(
        failedProposalDelivery(
          {
            code: 'provider_not_configured',
            phase: 'selection',
          },
          {
            taskType: 'review-plan-generation',
            target: 'plan',
            requestId: 'confirm-selection-regenerate:regenerate:1',
          },
          userFacingStateRegistry
        )
      );
    const service = new ReviewPlanService({
      facade: state.facade as any,
      generateProposal,
      now: () => 100,
    });

    const fallback = await service.confirmDirection({
      requestId: 'confirm-selection-regenerate',
      directionProposalId: direction.id,
      destination: { kind: 'new_plan' },
      cards: [
        {
          cardId: 'card-1',
          questionTitle: '缓存一致性',
          reviewFocus: '失败窗口',
          priority: 'high',
        },
      ],
    });
    if (!fallback) throw new Error('expected_fallback_plan');
    const planId = fallback.plan.id;
    const frozenBundle = {
      ...fallback,
      practiceFacts: { answeredCardIds: ['card-1'] },
      fsrsFacts: { 'card-1': { due: 123 } },
    };
    state.bundles.set(planId, frozenBundle);
    const originalJob = await state.facade.getGenerationJob(
      'review-plan-job:confirm-selection-regenerate'
    );

    const handle = await service.regenerateGenerationJob(
      'review-plan-job:confirm-selection-regenerate'
    );
    await expect(handle.completion).rejects.toMatchObject({
      code: 'provider_not_configured',
      phase: 'selection',
    });

    expect(state.facade.commitPlanVersion).toHaveBeenCalledTimes(1);
    expect(state.bundles.get(planId)).toBe(frozenBundle);
    expect(state.bundles.get(planId)).toMatchObject({
      practiceFacts: { answeredCardIds: ['card-1'] },
      fsrsFacts: { 'card-1': { due: 123 } },
    });
    expect(await state.facade.getGenerationJob(handle.jobId)).toMatchObject({
      status: 'failed',
      errorCode: 'provider_not_configured',
      direction: originalJob?.direction,
      cards: originalJob?.cards,
      userOverrides: originalJob?.userOverrides,
      optionalContext: originalJob?.optionalContext,
    });
    expect(notify).toHaveBeenCalledTimes(1);
    expect(
      userFacingStateRegistry.get({
        taskType: 'review-plan-generation',
        target: 'plan',
        requestId: 'confirm-selection-regenerate:regenerate:1',
      })
    ).toMatchObject({ status: 'failed', failure: { category: 'configuration' } });
    disposeNotifications();
  });
  it('配置修复后 retry 使用失败 Job 冻结输入并提交 AI 版本', async () => {
    const state = createFacade();
    const frozenDirection = {
      title: '补齐失败恢复表达',
      reason: '两张卡缺少异常路径',
      expectedOutcome: '能够完整解释失败闭环',
      focusDimensions: ['完整度'],
      priority: 'high' as const,
      provenance: 'ai' as const,
    };
    await state.facade.createPlan({
      id: 'plan-selection-retry',
      status: 'generation_failed',
      graphSchemaVersion: 1,
      createdAt: 1,
      updatedAt: 2,
    });
    await state.facade.saveGenerationJob({
      id: 'job-selection-retry',
      requestId: 'confirm-selection-retry',
      planId: 'plan-selection-retry',
      directionProposalId: direction.id,
      direction: frozenDirection,
      directionInputFingerprint: 'frozen-selection-retry',
      destination: { kind: 'new_plan' },
      cards: [
        {
          cardId: 'card-1',
          questionTitle: '缓存一致性',
          reviewFocus: '失败窗口',
          priority: 'high',
        },
      ],
      status: 'failed',
      attempt: 1,
      missingLabels: [],
      errorCode: 'provider_not_configured',
      createdAt: 1,
      updatedAt: 2,
    });
    const generateProposal = vi.fn(async () => proposalDelivery(proposal('重试成功计划')));
    const service = new ReviewPlanService({
      facade: state.facade as any,
      generateProposal,
      now: () => 100,
    });

    const handle = await service.retryGenerationJob('job-selection-retry');
    const result = await handle.completion;

    expect(generateProposal).toHaveBeenCalledWith(
      expect.objectContaining({
        direction: expect.objectContaining({
          title: frozenDirection.title,
          reason: frozenDirection.reason,
          expectedOutcome: frozenDirection.expectedOutcome,
          focusDimensions: frozenDirection.focusDimensions,
          priority: frozenDirection.priority,
        }),
        evidence: [expect.objectContaining({ questionTitle: '缓存一致性' })],
      })
    );
    expect(result?.version.createdBy).toBe('ai');
    expect(await state.facade.getGenerationJob(handle.jobId)).toMatchObject({
      status: 'succeeded',
      resultMode: 'ai_generated',
      errorCode: undefined,
    });
  });
  it('失败任务可用原计划和已保存输入重新生成', async () => {
    const state = createFacade();
    await state.facade.createPlan({
      id: 'plan-failed', status: 'generation_failed', graphSchemaVersion: 1,
      createdAt: 1, updatedAt: 2,
    });
    await state.facade.saveGenerationJob({
      id: 'job-failed', requestId: 'confirm-failed', planId: 'plan-failed',
      directionProposalId: direction.id, destination: { kind: 'new_plan' },
      cards: [{ cardId: 'card-1', questionTitle: '缓存一致性', reviewFocus: '失败窗口', priority: 'high' }],
      status: 'failed', attempt: 1, missingLabels: ['训练阶段'],
      completenessPercentage: 60, createdAt: 1, updatedAt: 2,
    });
    const generateProposal = vi.fn(async () => proposalDelivery());
    const service = new ReviewPlanService({
      facade: state.facade as any, generateProposal, now: () => 100,
    });

    const handle = await service.retryGenerationJob('job-failed');
    const result = await handle.completion;

    expect(handle.planId).toBe('plan-failed');
    expect(generateProposal).toHaveBeenCalledWith(
      expect.objectContaining({ repairRequirements: ['训练阶段'] })
    );
    expect(result?.plan.status).toBe('active');
  });
  it('取消任务保留冻结输入并允许之后按原草稿重试', async () => {
    const state = createFacade();
    await state.facade.createPlan({
      id: 'plan-cancelled',
      status: 'generation_cancelled',
      graphSchemaVersion: 1,
      createdAt: 1,
      updatedAt: 2,
    });
    await state.facade.saveGenerationJob({
      id: 'job-cancelled',
      requestId: 'confirm-cancelled',
      planId: 'plan-cancelled',
      directionProposalId: direction.id,
      destination: { kind: 'new_plan' },
      cards: [
        {
          cardId: 'card-1',
          questionTitle: '缓存一致性',
          reviewFocus: '失败窗口',
          priority: 'high',
        },
      ],
      status: 'cancelled',
      attempt: 1,
      missingLabels: [],
      errorCode: 'review_plan_generation_cancelled',
      createdAt: 1,
      updatedAt: 2,
    });
    const generateProposal = vi.fn(async () => proposalDelivery(proposal('取消后重试计划')));
    const service = new ReviewPlanService({
      facade: state.facade as any,
      generateProposal,
      now: () => 100,
    });

    const handle = await service.retryGenerationJob('job-cancelled');
    const result = await handle.completion;

    expect(result?.plan.status).toBe('active');
    expect(generateProposal).toHaveBeenCalledWith(
      expect.objectContaining({
        evidence: [expect.objectContaining({ questionTitle: '缓存一致性' })],
      })
    );
  });
  it('用户主动重新生成时清空旧缺口和旧候选，不误进入定向修复', async () => {
    const state = createFacade();
    await state.facade.createPlan({
      id: 'plan-regenerate-fresh',
      status: 'generation_failed',
      graphSchemaVersion: 1,
      createdAt: 1,
      updatedAt: 2,
    });
    await state.facade.saveArtifact({
      id: 'artifact-incomplete',
      kind: 'plan_proposal',
      payload: proposal('旧的不完整计划'),
      inputFingerprint: 'old-input',
      createdAt: 1,
    });
    await state.facade.saveGenerationJob({
      id: 'job-regenerate-fresh',
      requestId: 'confirm-regenerate-fresh',
      planId: 'plan-regenerate-fresh',
      directionProposalId: direction.id,
      destination: { kind: 'new_plan' },
      cards: [
        {
          cardId: 'card-1',
          questionTitle: '缓存一致性',
          reviewFocus: '失败窗口',
          priority: 'high',
        },
      ],
      status: 'failed',
      attempt: 1,
      missingLabels: ['阶段退出条件'],
      completenessPercentage: 65,
      proposalArtifactId: 'artifact-incomplete',
      resultMode: 'system_fallback',
      warningCode: 'review_plan_ai_generation_fallback',
      errorCode: 'review_plan_incomplete',
      createdAt: 1,
      updatedAt: 2,
    });
    const generateProposal = vi.fn(async () => proposalDelivery(proposal('全新生成计划')));
    const service = new ReviewPlanService({
      facade: state.facade as any,
      generateProposal,
      now: () => 100,
    });

    const handle = await service.regenerateGenerationJob(
      'job-regenerate-fresh'
    );
    await handle.completion;

    expect(generateProposal).toHaveBeenCalledWith(
      expect.objectContaining({
        repairRequirements: [],
        previousProposal: undefined,
      })
    );
    expect(state.facade.saveGenerationJob).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'job-regenerate-fresh',
        status: 'queued',
        missingLabels: [],
        completenessPercentage: undefined,
        proposalArtifactId: undefined,
        resultMode: undefined,
        warningCode: undefined,
        errorCode: undefined,
      })
    );
  });
});
