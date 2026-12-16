import { describe, expect, it, vi } from 'vitest';
import { loadReviewPlanOverviewData } from '../ReviewPlanOverviewDataLoader';

describe('ReviewPlanOverviewDataLoader', () => {
  it('装载总览前先恢复尚未收敛的生成任务', async () => {
    const resumePendingGenerationJobs = vi.fn(async () => []);
    const facade = {
      listPlans: vi.fn(async () => []),
      listGenerationJobs: vi.fn(async () => []),
      getDailyQueueSnapshot: vi.fn(async () => null),
      saveDailyQueueSnapshot: vi.fn(async (snapshot: unknown) => snapshot),
    };

    const data = await loadReviewPlanOverviewData({
      facade: facade as never,
      resumePendingGenerationJobs,
      diagnosisController: { loadArtifact: vi.fn(async () => null) },
      adjustmentController: {
        loadLatest: vi.fn(async () => null),
        resumePending: vi.fn(async () => null),
        loadCheckpoint: vi.fn(async () => null),
      },
      now: () => 100,
    });

    expect(resumePendingGenerationJobs).toHaveBeenCalledOnce();
    expect(data.bundles).toEqual([]);
    expect(data.jobs).toEqual([]);
  });
});
