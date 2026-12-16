// 复习计划生成句柄恢复、并发去重和取消测试。
import { describe, expect, it, vi } from 'vitest';
import type {
  ReviewPlanProposal,
} from 'shared/review-plan/types';
import { ReviewPlanService, type ConfirmReviewDirectionInput } from '../ReviewPlanService';
import { createFacade, direction, proposal, proposalDelivery } from './reviewPlanServiceTestFixtures';
describe('ReviewPlanService · 生成生命周期', () => {
  it('取消生成会持久化终态并阻止迟到结果覆盖取消', async () => {
    const state = createFacade();
    const cancelGenerationAiRequest = vi.fn();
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
      cancelGenerationAiRequest,
      now: () => 100,
    });

    const handle = await service.startDirectionConfirmation({
      requestId: 'confirm-cancel',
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
    await vi.waitFor(() => expect(generateProposal).toHaveBeenCalledTimes(1));

    const cancelled = await (service as any).cancelGenerationJob(handle.jobId);

    expect(cancelled).toMatchObject({
      id: handle.jobId,
      status: 'cancelled',
    });
    expect(await state.facade.getGenerationJob(handle.jobId)).toMatchObject({
      status: 'cancelled',
    });
    expect(state.plans.get(handle.planId)?.status).toBe('generation_cancelled');
    expect(cancelGenerationAiRequest).toHaveBeenCalledWith(handle.planId);

    release?.(proposal());
    await expect(handle.completion).rejects.toThrow(
      'review_plan_generation_cancelled'
    );
    expect(state.bundles.get(handle.planId)).toBeUndefined();
    expect(await state.facade.getGenerationJob(handle.jobId)).toMatchObject({
      status: 'cancelled',
    });
  });
  it('同一计划连续取消并重试不会被上一轮迟到结果或任务锁阻塞', async () => {
    const state = createFacade();
    const releases: Array<(value: ReviewPlanProposal) => void> = [];
    const generateProposal = vi.fn(
      () =>
        new Promise<ReturnType<typeof proposalDelivery>>(resolve => {
          releases.push(value => resolve(proposalDelivery(value)));
        })
    );
    const service = new ReviewPlanService({
      facade: state.facade as any,
      generateProposal,
      now: () => 100,
    });
    const input: ConfirmReviewDirectionInput = {
      requestId: 'confirm-cancel-repeat',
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
    };

    const first = await service.startDirectionConfirmation(input);
    await vi.waitFor(() => expect(generateProposal).toHaveBeenCalledTimes(1));
    await service.cancelGenerationJob(first.jobId);

    const second = await service.retryGenerationJob(first.jobId);
    await vi.waitFor(() => expect(generateProposal).toHaveBeenCalledTimes(2));
    await service.cancelGenerationJob(second.jobId);

    expect(await state.facade.getGenerationJob(first.jobId)).toMatchObject({
      status: 'cancelled',
      attempt: 1,
    });
    releases.forEach(release => release(proposal()));
    await expect(first.completion).rejects.toThrow(
      'review_plan_generation_cancelled'
    );
    await expect(second.completion).rejects.toThrow(
      'review_plan_generation_cancelled'
    );

    const third = await service.retryGenerationJob(first.jobId);
    expect(third.jobId).toBe(first.jobId);
    expect(await state.facade.getGenerationJob(first.jobId)).toMatchObject({
      status: 'queued',
      attempt: 2,
    });
  });
  it('新服务实例可以恢复持久化中的生成任务并完成一次幂等生成', async () => {
    const state = createFacade();
    await state.facade.createPlan({
      id: 'plan-resume',
      status: 'generating',
      graphSchemaVersion: 1,
      createdAt: 1,
      updatedAt: 1,
    });
    await state.facade.saveGenerationJob({
      id: 'job-resume',
      requestId: 'request-resume',
      planId: 'plan-resume',
      directionProposalId: direction.id,
      direction: {
        title: '补齐失败恢复表达',
        reason: '两张卡缺少异常路径',
        expectedOutcome: '能够完整解释失败闭环',
        focusDimensions: ['完整度'],
        priority: 'high',
        provenance: 'ai',
      },
      directionInputFingerprint: direction.inputFingerprint,
      destination: { kind: 'new_plan' },
      cards: [
        {
          cardId: 'card-1',
          questionTitle: '缓存一致性',
          reviewFocus: '失败窗口',
          priority: 'high',
        },
      ],
      status: 'generating',
      attempt: 0,
      missingLabels: [],
      createdAt: 1,
      updatedAt: 10,
    });
    const generateProposal = vi.fn(async () => proposalDelivery());
    const service = new ReviewPlanService({
      facade: state.facade as any,
      generateProposal,
      now: () => 20,
    });

    const handles = await service.resumePendingGenerationJobs();

    expect(handles).toHaveLength(1);
    await expect(handles[0]?.completion).resolves.toBeTruthy();
    expect(generateProposal).toHaveBeenCalledTimes(1);
    expect((await state.facade.getGenerationJob('job-resume'))?.status).toBe(
      'succeeded'
    );
  });
  it('同一生成任务仍在执行时复用原句柄，不重复发起 AI 请求', async () => {
    const state = createFacade();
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
    const input: ConfirmReviewDirectionInput = {
      requestId: 'confirm-in-flight',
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
    };

    const first = await service.startDirectionConfirmation(input);
    await vi.waitFor(() => expect(generateProposal).toHaveBeenCalledTimes(1));
    const second = await service.startDirectionConfirmation(input);

    expect(second.completion).toBe(first.completion);
    expect(generateProposal).toHaveBeenCalledTimes(1);
    release?.(proposal());
    await expect(first.completion).resolves.toMatchObject({
      plan: { status: 'active' },
    });
  });
});
