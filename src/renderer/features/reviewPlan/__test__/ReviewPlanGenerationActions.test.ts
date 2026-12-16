import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import type { ReviewPlanService } from 'renderer/application/domain/reviewPlan/ReviewPlanService';
import type { ReviewPlanGenerationJob } from 'shared/review-plan/types';
import { createReviewPlanGenerationActions } from '../ReviewPlanGenerationActions';

const modulePath = resolve(
  process.cwd(),
  'src/renderer/features/reviewPlan/ReviewPlanGenerationActions.ts'
);

const createJob = (
  id: string,
  planId: string,
  status: ReviewPlanGenerationJob['status']
): ReviewPlanGenerationJob => ({
  id,
  requestId: `request-${id}`,
  planId,
  destination: { kind: 'new_plan' },
  cards: [],
  status,
  attempt: 0,
  missingLabels: [],
  createdAt: 1,
  updatedAt: 2,
});

const createService = () =>
  ({
    retryGenerationJob: vi.fn().mockResolvedValue({
      completion: Promise.resolve(null),
      jobId: 'retry-job',
      planId: 'plan-1',
    }),
    regenerateGenerationJob: vi.fn().mockResolvedValue({
      completion: Promise.resolve(null),
      jobId: 'regenerate-job',
      planId: 'plan-1',
    }),
    cancelGenerationJob: vi.fn().mockResolvedValue(createJob('job-1', 'plan-1', 'cancelled')),
  }) as unknown as Pick<
    ReviewPlanService,
    'retryGenerationJob' | 'regenerateGenerationJob' | 'cancelGenerationJob'
  >;

describe('ReviewPlanGenerationActions', () => {
  it('把生成任务动作抽成独立模块', () => {
    expect(existsSync(modulePath)).toBe(true);
    const source = readFileSync(modulePath, 'utf8');
    expect(source).toContain('createReviewPlanGenerationActions');
    expect(source).not.toContain("from 'react'");
  });

  it('失败或取消任务走重试，成功任务走重新生成并导航到新任务', async () => {
    const service = createService();
    const setParams = vi.fn();
    const load = vi.fn().mockResolvedValue(undefined);
    const bump = vi.fn();

    const retryActions = createReviewPlanGenerationActions({
      createService: () => service,
      load,
      onBumpMutationVersion: bump,
      regenerationJob: createJob('failed', 'plan-1', 'failed'),
      setParams,
    });
    await retryActions.onRegeneratePlan?.();

    expect(service.retryGenerationJob).toHaveBeenCalledWith('failed');
    expect(setParams).toHaveBeenCalledWith({
      jobId: 'retry-job',
      planId: 'plan-1',
    });
    expect(load).toHaveBeenCalledTimes(1);

    const regenerateActions = createReviewPlanGenerationActions({
      createService: () => service,
      load,
      onBumpMutationVersion: bump,
      regenerationJob: createJob('succeeded', 'plan-1', 'succeeded'),
      setParams,
    });
    await regenerateActions.onRegeneratePlan?.();
    expect(service.regenerateGenerationJob).toHaveBeenCalledWith('succeeded');
    expect(bump).toHaveBeenCalledTimes(2);
  });

  it('取消时调用真实服务、清理旧任务参数并刷新；重复点击不发起第二次请求', async () => {
    const service = createService();
    const setParams = vi.fn();
    const load = vi.fn().mockResolvedValue(undefined);
    const replaceJob = vi.fn();
    const setCancellingJobId = vi.fn();
    const bump = vi.fn();

    const actions = createReviewPlanGenerationActions({
      activeGenerationJob: createJob('job-1', 'plan-1', 'generating'),
      cancellingJobId: 'job-1',
      createService: () => service,
      load,
      onBumpMutationVersion: bump,
      onReplaceJob: replaceJob,
      regenerationJob: undefined,
      setCancellingJobId,
      setParams,
    });
    await actions.onCancelGeneration?.();

    expect(service.cancelGenerationJob).not.toHaveBeenCalled();

    const freshActions = createReviewPlanGenerationActions({
      activeGenerationJob: createJob('job-1', 'plan-1', 'generating'),
      createService: () => service,
      load,
      onBumpMutationVersion: bump,
      onReplaceJob: replaceJob,
      regenerationJob: undefined,
      setCancellingJobId,
      setParams,
    });
    await freshActions.onCancelGeneration?.();

    expect(service.cancelGenerationJob).toHaveBeenCalledWith('job-1');
    expect(replaceJob).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'cancelled' })
    );
    expect(setParams).toHaveBeenCalledWith({ planId: 'plan-1' });
    expect(load).toHaveBeenCalledTimes(1);
    expect(setCancellingJobId).toHaveBeenLastCalledWith(undefined);
  });
});
