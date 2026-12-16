// 持久化调整补丁到已确认 UI 模型的映射测试。
import 'renderer/__test__/useChineseTestLanguage';
import type {
  ReviewPlanGraphState,
  ReviewPlanPendingPatchRecord,
  ReviewPlanVersionBundle,
} from 'shared/review-plan/types';
import { describe, expect, it } from 'vitest';
import {
  mapReviewPlanAdjustmentCheckpointToDisplay,
  mapReviewPlanAdjustmentToDisplay,
} from '../reviewPlanAdjustmentDisplayMapper';
import 'renderer/__test__/useChineseTestLanguage';

describe('mapReviewPlanAdjustmentToDisplay', () => {
  it('区分待确认、已应用与冲突并生成可读差异', () => {
    const bundle = {
      version: {
        id: 'version-3', versionNumber: 3, durationDays: 7, dailyMinutes: 20,
        intensity: 'standard', title: '计划',
      },
    } as ReviewPlanVersionBundle;
    const record = {
      patch: {
        id: 'patch-1', planId: 'plan-1', baseVersionId: 'version-3',
        proposalArtifactId: 'artifact-1', summary: '延长计划', rationale: '时间不足',
        changeLevel: 'major', status: 'pending', createdAt: 100,
      },
      validatedPatch: {
        summary: '延长计划', rationale: '时间不足',
        actions: [{ kind: 'change_plan_contract', durationDays: 14 }],
      },
    } as ReviewPlanPendingPatchRecord;

    const model = mapReviewPlanAdjustmentToDisplay(record, bundle);

    expect(model.status).toBe('approval_required');
    expect(model.baseVersionLabel).toBe('v3');
    expect(model.targetVersionLabel).toBe('候选 v4');
    expect(model.changes).toEqual([
      expect.objectContaining({ label: '计划周期', before: '7 天', after: '14 天' }),
    ]);
    expect(mapReviewPlanAdjustmentToDisplay({
      ...record, patch: { ...record.patch, status: 'conflict' },
    }, bundle).status).toBe('conflict');
  });

  it('将失败的调整 checkpoint 映射为可恢复的错误展示，不伪造补丁差异', () => {
    const bundle = {
      plan: { id: 'plan-1' },
      version: { id: 'version-3', versionNumber: 3, title: '计划' },
    } as ReviewPlanVersionBundle;
    const state: ReviewPlanGraphState = {
      planId: 'plan-1',
      baseVersionId: 'version-3',
      operation: 'adjust',
      inputFingerprint: 'fingerprint-1',
      retryCount: 1,
      validationStatus: 'blocked',
      errorCode: 'review_plan_adjustment_failed',
      graphSchemaVersion: 1,
    };

    const model = mapReviewPlanAdjustmentCheckpointToDisplay(state, bundle, 100);

    expect(model.status).toBe('error');
    expect(model.patchId).toContain('checkpoint');
    expect(model.changes).toEqual([]);
    expect(model.statusMessage).toContain('review_plan_adjustment_failed');
  });
});
