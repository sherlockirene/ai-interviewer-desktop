import { describe, expect, it } from 'vitest';
import {
  isReviewPlanGenerationActiveStatus,
  isReviewPlanGenerationTerminalStatus,
  type ReviewPlanGenerationJob,
} from 'shared/review-plan/types';
import { selectReviewPlanGenerationJobs } from '../ReviewPlanGenerationSelection';

const createJob = (
  id: string,
  planId: string,
  status: ReviewPlanGenerationJob['status'],
  updatedAt: number
): ReviewPlanGenerationJob => ({
  id,
  requestId: `request-${id}`,
  planId,
  destination: { kind: 'new_plan' },
  cards: [],
  status,
  attempt: 0,
  missingLabels: [],
  createdAt: updatedAt - 1,
  updatedAt,
});

describe('selectReviewPlanGenerationJobs', () => {
  it('只把四个非终态识别为生成中', () => {
    expect(
      (['queued', 'generating', 'validating', 'repairing'] as const).map(
        isReviewPlanGenerationActiveStatus
      )
    ).toEqual([true, true, true, true]);
    expect(
      (['succeeded', 'failed', 'cancelled'] as const).map(
        isReviewPlanGenerationActiveStatus
      )
    ).toEqual([false, false, false]);
    expect(
      (['succeeded', 'failed', 'cancelled'] as const).map(
        isReviewPlanGenerationTerminalStatus
      )
    ).toEqual([true, true, true]);
    expect(
      (['queued', 'generating', 'validating', 'repairing'] as const).map(
        isReviewPlanGenerationTerminalStatus
      )
    ).toEqual([false, false, false, false]);
  });

  it('优先当前计划的显式任务，并只把进行中任务作为阻塞任务', () => {
    const active = createJob('active', 'plan-1', 'generating', 3);
    const other = createJob('other', 'plan-2', 'generating', 4);

    const selection = selectReviewPlanGenerationJobs({
      jobs: [active, other],
      selectedPlanId: 'plan-1',
      selectedJobId: 'active',
    });

    expect(selection.selectedJob).toBe(active);
    expect(selection.activeGenerationJob).toBe(active);
    expect(selection.blockingGenerationJob).toBeUndefined();
    expect(selection.regenerationJob).toBeUndefined();
  });

  it('没有已选计划时，把路由任务作为生成阻塞源', () => {
    const active = createJob('active', 'plan-1', 'validating', 3);

    const selection = selectReviewPlanGenerationJobs({
      jobs: [active],
      selectedJobId: 'active',
    });

    expect(selection.selectedJob).toBe(active);
    expect(selection.blockingGenerationJob).toBe(active);
    expect(selection.activeGenerationJob).toBe(active);
  });

  it('当前任务结束后只暴露失败、取消或成功任务中的最新一项用于重试/重新生成', () => {
    const oldFailed = createJob('old-failed', 'plan-1', 'failed', 2);
    const latestCancelled = createJob('latest-cancelled', 'plan-1', 'cancelled', 5);
    const unrelated = createJob('unrelated', 'plan-2', 'succeeded', 6);

    const selection = selectReviewPlanGenerationJobs({
      jobs: [oldFailed, latestCancelled, unrelated],
      selectedPlanId: 'plan-1',
    });

    expect(selection.regenerationJob).toBe(latestCancelled);
    expect(selection.activeGenerationJob).toBeUndefined();
  });

  it('路由带有计划标识但计划尚未加载时不误选全局最新任务', () => {
    const latest = createJob('latest', 'plan-2', 'failed', 9);

    const selection = selectReviewPlanGenerationJobs({
      jobs: [latest],
      selectedJobId: 'missing-job',
      routePlanId: 'missing-plan',
    });

    expect(selection.selectedJob).toBeUndefined();
    expect(selection.blockingGenerationJob).toBeUndefined();
    expect(selection.regenerationJob).toBeUndefined();
  });
});
