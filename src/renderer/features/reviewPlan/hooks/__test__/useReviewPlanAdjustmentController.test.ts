// 总览调整控制器的 Graph 恢复和确认转发测试。
import type { ReviewPlanPendingPatchRecord } from 'shared/review-plan/types';
import { describe, expect, it, vi } from 'vitest';
import { createReviewPlanAdjustmentController } from '../useReviewPlanAdjustmentController';

const record = {
  patch: {
    id: 'patch-1', planId: 'plan-1', baseVersionId: 'version-1',
    proposalArtifactId: 'artifact-1', summary: '调整', rationale: '诊断',
    changeLevel: 'major', status: 'pending', createdAt: 1,
  },
  validatedPatch: { summary: '调整', rationale: '诊断', actions: [] },
} as ReviewPlanPendingPatchRecord;

describe('createReviewPlanAdjustmentController', () => {
  it('可从 checkpoint 恢复补丁，批准和拒绝都通过 Graph 保存游标', async () => {
    const facade = {
      getGraphCheckpoint: vi.fn(async () => null),
      saveGraphCheckpoint: vi.fn(async value => value),
      getPendingPatch: vi.fn(async () => record),
      getLatestPendingPatch: vi.fn(async () => record),
    };
    const service = {
      propose: vi.fn(async () => record),
      approve: vi.fn(async () => ({
        ...record, patch: { ...record.patch, status: 'applied' as const },
      })),
      reject: vi.fn(async () => ({
        ...record, patch: { ...record.patch, status: 'rejected' as const },
      })),
    };
    const controller = createReviewPlanAdjustmentController({
      facade: facade as never,
      adjustmentService: service as never,
      now: () => 10,
    });

    await expect(controller.loadLatest('plan-1')).resolves.toEqual(record);
    await expect(controller.approve(record)).resolves.toMatchObject({
      patch: { status: 'applied' },
    });
    await expect(controller.reject(record)).resolves.toMatchObject({
      patch: { status: 'rejected' },
    });
    expect(facade.saveGraphCheckpoint).toHaveBeenCalledTimes(2);
  });

  it('检测到 pending 调整 checkpoint 时可在重启后恢复同一业务输入', async () => {
    const input = {
      bundle: { plan: { id: 'plan-1' }, version: { id: 'version-1' } },
      inputFingerprint: 'fingerprint-1',
    } as never;
    const facade = {
      getGraphCheckpoint: vi.fn(async () => ({
        threadId: 'review-plan:adjust:plan-1:fingerprint-1',
        graphSchemaVersion: 1,
        state: {
          planId: 'plan-1',
          baseVersionId: 'version-1',
          operation: 'adjust' as const,
          inputFingerprint: 'fingerprint-1',
          retryCount: 0,
          graphSchemaVersion: 1,
          validationStatus: 'pending' as const,
        },
        updatedAt: 1,
      })),
      saveGraphCheckpoint: vi.fn(async value => value),
      getPendingPatch: vi.fn(async () => record),
    };
    const service = {
      propose: vi.fn(async () => record),
      approve: vi.fn(async () => record),
      reject: vi.fn(async () => record),
    };
    const controller = createReviewPlanAdjustmentController({
      facade: facade as never,
      adjustmentService: service as never,
      now: () => 10,
    });

    await expect(controller.resumePending(input)).resolves.toEqual(record);
    expect(service.propose).toHaveBeenCalledWith(input);
  });

  it('重试调整时忽略旧 checkpoint，重新执行一次 AI 候选生成', async () => {
    const input = {
      bundle: { plan: { id: 'plan-1' }, version: { id: 'version-1' } },
      inputFingerprint: 'fingerprint-1',
    } as never;
    const facade = {
      getGraphCheckpoint: vi.fn(async () => ({
        threadId: 'review-plan:adjust:plan-1:fingerprint-1',
        graphSchemaVersion: 1,
        state: {
          planId: 'plan-1',
          baseVersionId: 'version-1',
          operation: 'adjust' as const,
          inputFingerprint: 'fingerprint-1',
          pendingPatchId: 'patch-old',
          retryCount: 1,
          graphSchemaVersion: 1,
          validationStatus: 'blocked' as const,
        },
        updatedAt: 1,
      })),
      saveGraphCheckpoint: vi.fn(async value => value),
      getPendingPatch: vi.fn(async () => record),
    };
    const service = {
      propose: vi.fn(async () => record),
      approve: vi.fn(async () => record),
      reject: vi.fn(async () => record),
    };
    const controller = createReviewPlanAdjustmentController({
      facade: facade as never,
      adjustmentService: service as never,
      now: () => 10,
    });

    await expect(controller.retry(input)).resolves.toEqual(record);
    expect(service.propose).toHaveBeenCalledTimes(1);
    expect(facade.saveGraphCheckpoint).toHaveBeenCalledWith(
      expect.objectContaining({
        state: expect.objectContaining({
          validationStatus: 'pending',
          pendingPatchId: undefined,
          retryCount: 2,
        }),
      })
    );
  });

  it('可以读取失败 checkpoint 供总览展示恢复入口', async () => {
    const input = {
      bundle: { plan: { id: 'plan-1' }, version: { id: 'version-1' } },
      inputFingerprint: 'fingerprint-1',
    } as never;
    const checkpoint = {
      threadId: 'review-plan:adjust:plan-1:fingerprint-1',
      graphSchemaVersion: 1,
        state: {
          planId: 'plan-1',
          baseVersionId: 'version-1',
          operation: 'adjust' as const,
        inputFingerprint: 'fingerprint-1',
        retryCount: 1,
        validationStatus: 'blocked' as const,
        errorCode: 'review_plan_adjustment_failed',
        graphSchemaVersion: 1,
      },
      updatedAt: 100,
    };
    const facade = {
      getGraphCheckpoint: vi.fn(async () => checkpoint),
      saveGraphCheckpoint: vi.fn(async value => value),
      getPendingPatch: vi.fn(async () => null),
    };
    const controller = createReviewPlanAdjustmentController({
      facade: facade as never,
      adjustmentService: { propose: vi.fn(), approve: vi.fn(), reject: vi.fn() } as never,
      now: () => 10,
    });

    await expect(controller.loadCheckpoint(input)).resolves.toEqual(checkpoint);
  });

  it('checkpoint 身份与当前计划版本或指纹不一致时重新生成候选', async () => {
    const input = {
      bundle: { plan: { id: 'plan-1' }, version: { id: 'version-1' } },
      diagnosisArtifactId: 'diagnosis-new',
      inputFingerprint: 'fingerprint-new',
    } as never;
    const facade = {
      getGraphCheckpoint: vi.fn(async () => ({
        threadId: 'review-plan:adjust:plan-1:fingerprint-new',
        graphSchemaVersion: 1,
        state: {
          planId: 'plan-old',
          baseVersionId: 'version-old',
          operation: 'adjust' as const,
          inputFingerprint: 'fingerprint-old',
          pendingPatchId: 'patch-old',
          retryCount: 2,
          validationStatus: 'valid' as const,
          graphSchemaVersion: 1,
        },
        updatedAt: 1,
      })),
      saveGraphCheckpoint: vi.fn(async value => value),
      getPendingPatch: vi.fn(async () => record),
      getLatestPendingPatch: vi.fn(async () => record),
    };
    const service = {
      propose: vi.fn(async () => record),
      approve: vi.fn(async () => record),
      reject: vi.fn(async () => record),
    };
    const controller = createReviewPlanAdjustmentController({
      facade: facade as never,
      adjustmentService: service as never,
      now: () => 10,
    });

    await expect(controller.propose(input)).resolves.toEqual(record);
    expect(service.propose).toHaveBeenCalledWith(input);
  });
});
