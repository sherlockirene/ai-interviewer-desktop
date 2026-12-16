import { describe, expect, it, vi } from 'vitest';
import type { ProposeReviewPlanAdjustmentInput } from 'renderer/application/domain/reviewPlan/ReviewPlanAdjustmentService';
import { createReviewPlanAdjustmentRecoveryActions } from '../reviewPlanAdjustmentRecoveryActions';

describe('reviewPlanAdjustmentRecoveryActions', () => {
  it('重试重新生成，恢复只继续已有 checkpoint，并把补丁交回页面', async () => {
    const record = { patch: { id: 'patch-2' } } as never;
    const input = { inputFingerprint: 'fingerprint-2' } as ProposeReviewPlanAdjustmentInput;
    const retry = vi.fn(async () => record);
    const resumePending = vi.fn(async () => record);
    const onResolved = vi.fn();
    const actions = createReviewPlanAdjustmentRecoveryActions({
      controller: { retry, resumePending },
      input,
      onResolved,
    });

    await actions.onRetry();
    await actions.onRestore();

    expect(retry).toHaveBeenCalledTimes(1);
    expect(resumePending).toHaveBeenCalledTimes(1);
    expect(retry).toHaveBeenCalledWith(input);
    expect(resumePending).toHaveBeenCalledWith(input);
    expect(onResolved).toHaveBeenCalledTimes(2);
    expect(onResolved).toHaveBeenLastCalledWith(record);
  });
});
