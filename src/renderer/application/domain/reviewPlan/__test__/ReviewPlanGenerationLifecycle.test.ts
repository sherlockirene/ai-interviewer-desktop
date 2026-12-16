import { describe, expect, it, vi } from 'vitest';
import {
  ReviewPlanGenerationLifecycle,
  type ResolvedReviewPlanDirection,
} from '../ReviewPlanGenerationLifecycle';
import type {
  ConfirmReviewDirectionInput,
  ReviewPlanServiceDependencies,
} from '../ReviewPlanService';

const direction: ResolvedReviewPlanDirection = {
  proposalId: 'direction-1',
  direction: {
    title: '训练方向',
    reason: '补齐缺口',
    expectedOutcome: '完成训练',
    focusDimensions: ['完整度'],
    priority: 'high',
    provenance: 'ai',
  },
  inputFingerprint: 'fingerprint-1',
};

const input: ConfirmReviewDirectionInput = {
  requestId: 'lifecycle-boundary',
  directionProposalId: direction.proposalId,
  direction: direction.direction,
  directionInputFingerprint: direction.inputFingerprint,
  destination: { kind: 'new_plan' },
  cards: [
    {
      cardId: 'card-1',
      questionTitle: '问题',
      reviewFocus: '重点',
      priority: 'high',
    },
  ],
};

describe('ReviewPlanGenerationLifecycle', () => {
  it('同一任务重复确认时复用同一个后台执行句柄', async () => {
    const jobs = new Map<string, any>();
    const resolve = vi.fn(async () => direction);
    let release: ((value: null) => void) | undefined;
    const completion = new Promise<null>(resolvePromise => {
      release = resolvePromise;
    });
    const execute = vi.fn(
      async (): Promise<null> => completion
    );
    const deps = {
      facade: {
        getGenerationJob: vi.fn(async (jobId: string) => jobs.get(jobId) ?? null),
        saveGenerationJob: vi.fn(async (job: any) => {
          jobs.set(job.id, job);
          return job;
        }),
        createPlan: vi.fn(async (plan: any) => plan),
        updatePlanStatus: vi.fn(async () => undefined),
      },
      now: () => 100,
    } as unknown as ReviewPlanServiceDependencies;
    const lifecycle = new ReviewPlanGenerationLifecycle({
      deps,
      resolveDirection: resolve,
      canReuseExistingVersion: vi.fn(async () => false),
      executeDirectionConfirmation: execute,
    });

    const first = await lifecycle.startDirectionConfirmation(input);
    const second = await lifecycle.startDirectionConfirmation(input);

    expect(second.completion).toBe(first.completion);
    expect(execute).toHaveBeenCalledTimes(1);
    release?.(null);
    await expect(first.completion).resolves.toBeNull();
  });
});
