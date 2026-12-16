// 复习计划已有版本重生成与旧版本保护测试。
import { describe, expect, it, vi } from 'vitest';
import type {
  ReviewPlanProposal,
} from 'shared/review-plan/types';
import { ReviewPlanService } from '../ReviewPlanService';
import { createFacade, direction, failedProposalDelivery, proposal, proposalDelivery } from './reviewPlanServiceTestFixtures';
describe('ReviewPlanService · 已有版本重生成', () => {
  it('retry 与 regenerate 在 queued 写入竞态下复用同一个生成句柄', async () => {
    const state = createFacade();
    await state.facade.createPlan({
      id: 'plan-restart-race',
      status: 'generation_failed',
      graphSchemaVersion: 1,
      createdAt: 1,
      updatedAt: 2,
    });
    await state.facade.saveGenerationJob({
      id: 'job-restart-race',
      requestId: 'confirm-restart-race',
      planId: 'plan-restart-race',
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
      missingLabels: ['训练阶段'],
      errorCode: 'review_plan_incomplete',
      createdAt: 1,
      updatedAt: 2,
    });
    let release: ((value: ReviewPlanProposal) => void) | undefined;
    const generateProposal = vi.fn(
      () =>
        new Promise<ReturnType<typeof proposalDelivery>>(resolve => {
          release = value => resolve(proposalDelivery(value));
        })
    );
    const service = new ReviewPlanService({
      facade: state.facade as any,
      generateProposal,
      now: () => 100,
    });

    const first = service.retryGenerationJob('job-restart-race');
    const second = service.regenerateGenerationJob('job-restart-race');

    expect(second).toBe(first);
    await vi.waitFor(() => expect(generateProposal).toHaveBeenCalledTimes(1));
    release?.(proposal('竞态后成功'));
    const [firstHandle, secondHandle] = await Promise.all([first, second]);

    expect(firstHandle.completion).toBe(secondHandle.completion);
    await firstHandle.completion;
    expect(generateProposal).toHaveBeenCalledTimes(1);
    expect(state.facade.commitPlanVersion).toHaveBeenCalledTimes(1);

    const next = service.regenerateGenerationJob('job-restart-race');
    expect(next).not.toBe(first);
    await vi.waitFor(() => expect(generateProposal).toHaveBeenCalledTimes(2));
    release?.(proposal('锁释放后成功'));
    const nextHandle = await next;
    await nextHandle.completion;
    expect(state.facade.commitPlanVersion).toHaveBeenCalledTimes(2);
  });
  it('fallback active bundle 重生成成功时创建不可变 AI 版本并清理旧来源标记', async () => {
    const state = createFacade();
    const generateProposal = vi
      .fn()
      .mockResolvedValueOnce(failedProposalDelivery(new Error('initial_provider_failed')))
      .mockResolvedValueOnce(proposalDelivery(proposal('AI 重生成计划')));
    const service = new ReviewPlanService({
      facade: state.facade as any,
      generateProposal,
      now: () => 100,
    });

    const fallback = await service.confirmDirection({
      requestId: 'confirm-regenerate-fallback',
      directionProposalId: direction.id,
      destination: { kind: 'new_plan' },
      cards: [
        {
          cardId: 'card-1',
          questionTitle: '缓存一致性',
          reviewFocus: '失败窗口',
          priority: 'high',
        },
        {
          cardId: 'card-2',
          questionTitle: '消息补偿',
          reviewFocus: '验证闭环',
          priority: 'medium',
        },
      ],
    });
    if (!fallback) throw new Error('expected_fallback_plan');
    const fallbackCards = [...fallback.cards];
    const fallbackStages = [...fallback.stages];
    const fallbackVersion = { ...fallback.version };
    const jobId = 'review-plan-job:confirm-regenerate-fallback';
    const fallbackJob = await state.facade.getGenerationJob(jobId);
    expect(fallbackJob).toMatchObject({
      status: 'succeeded',
      resultMode: 'system_fallback',
      warningCode: 'review_plan_ai_generation_fallback',
    });

    const restart = service.regenerateGenerationJob(jobId);
    await vi.waitFor(() =>
      expect(state.facade.saveGenerationJob).toHaveBeenCalledWith(
        expect.objectContaining({
          id: jobId,
          status: 'queued',
          missingLabels: [],
          completenessPercentage: undefined,
          proposalArtifactId: undefined,
          resultMode: undefined,
          warningCode: undefined,
          errorCode: undefined,
        })
      )
    );
    const handle = await restart;
    const regenerated = await handle.completion;
    if (!regenerated) throw new Error('expected_regenerated_plan');

    expect(regenerated.version).toMatchObject({
      versionNumber: fallbackVersion.versionNumber + 1,
      baseVersionId: fallbackVersion.id,
      createdBy: 'ai',
    });
    expect(regenerated.version.id).not.toBe(fallbackVersion.id);
    expect(regenerated.cards.map(card => card.cardId)).toEqual(
      fallbackCards.map(card => card.cardId)
    );
    expect(fallback.version).toEqual(fallbackVersion);
    expect(fallback.cards).toEqual(fallbackCards);
    expect(fallback.stages).toEqual(fallbackStages);
    expect(state.facade.commitPlanVersion).toHaveBeenCalledTimes(2);
    expect(state.facade.commitPlanVersion.mock.calls[1]?.[0]).toMatchObject({
      expectedBaseVersionId: fallbackVersion.id,
      version: {
        baseVersionId: fallbackVersion.id,
        versionNumber: fallbackVersion.versionNumber + 1,
        createdBy: 'ai',
      },
    });
    expect(await state.facade.getGenerationJob(jobId)).toMatchObject({
      status: 'succeeded',
      resultMode: 'ai_generated',
      warningCode: undefined,
    });
  });
  it('fallback active bundle 重生成失败时不创建第二个兜底并保留练习事实', async () => {
    const state = createFacade();
    const generateProposal = vi
      .fn()
      .mockResolvedValueOnce(failedProposalDelivery(new Error('initial_provider_failed')))
      .mockResolvedValueOnce(failedProposalDelivery(new Error('regenerate_provider_failed')));
    const service = new ReviewPlanService({
      facade: state.facade as any,
      generateProposal,
      now: () => 100,
    });

    const fallback = await service.confirmDirection({
      requestId: 'confirm-regenerate-fallback-failed',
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
    const fallbackWithPracticeFacts = {
      ...fallback,
      practiceFacts: { answeredCardIds: ['card-1'] },
      fsrsFacts: { 'card-1': { due: 123 } },
    };
    state.bundles.set(planId, fallbackWithPracticeFacts);

    const handle = await service.regenerateGenerationJob(
      'review-plan-job:confirm-regenerate-fallback-failed'
    );
    await expect(handle.completion).rejects.toThrow(
      'regenerate_provider_failed'
    );

    expect(state.facade.commitPlanVersion).toHaveBeenCalledTimes(1);
    expect(state.bundles.get(planId)).toBe(fallbackWithPracticeFacts);
    expect(state.bundles.get(planId)).toMatchObject({
      practiceFacts: { answeredCardIds: ['card-1'] },
      fsrsFacts: { 'card-1': { due: 123 } },
      version: { createdBy: 'system' },
    });
    expect(state.plans.get(planId)).toMatchObject({
      status: 'active',
      currentVersionId: fallback.version.id,
    });
    expect(
      await state.facade.getGenerationJob(
        'review-plan-job:confirm-regenerate-fallback-failed'
      )
    ).toMatchObject({
      status: 'failed',
      resultMode: undefined,
      warningCode: undefined,
    });
  });
  it('成功任务可从冻结输入重新生成下一版本且生成期间保留旧版本可用', async () => {
    const state = createFacade();
    const generateProposal = vi.fn(async () => proposalDelivery());
    const service = new ReviewPlanService({
      facade: state.facade as any,
      generateProposal,
      now: () => 100,
    });
    const first = await service.confirmDirection({
      requestId: 'confirm-regenerate-ready',
      directionProposalId: direction.id,
      destination: { kind: 'new_plan' },
      cards: [
        {
          cardId: 'card-1',
          questionTitle: '缓存一致性',
          reviewFocus: '失败窗口',
          priority: 'high',
        },
        {
          cardId: 'card-2',
          questionTitle: '消息补偿',
          reviewFocus: '验证闭环',
          priority: 'medium',
        },
      ],
    });
    if (!first) throw new Error('expected_first_plan');

    const handle = await service.regenerateGenerationJob(
      'review-plan-job:confirm-regenerate-ready'
    );

    expect(state.plans.get(first.plan.id)).toMatchObject({
      status: 'active',
      currentVersionId: first.version.id,
    });
    const regenerated = await handle.completion;
    expect(regenerated?.version.versionNumber).toBe(2);
    expect(regenerated?.version.baseVersionId).toBe(first.version.id);
  });
});
