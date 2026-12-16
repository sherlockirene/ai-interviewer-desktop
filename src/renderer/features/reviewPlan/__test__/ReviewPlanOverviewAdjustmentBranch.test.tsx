// 总览调整分支必须把审批、拒绝和恢复动作连接到同一个计划状态源。
// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ReviewPlanOverviewAdjustmentBranch } from '../ReviewPlanOverviewAdjustmentBranch';

vi.mock('../ReviewPlanAdjustmentRoute', () => ({
  ReviewPlanAdjustmentRoute: (props: {
    onApprove: () => void;
    onBackToPlan: () => void;
    onReject: () => void;
    onRestore: () => void;
    onRetry: () => void;
  }) => (
    <div>
      <button onClick={props.onApprove} type="button">
        approve
      </button>
      <button onClick={props.onReject} type="button">
        reject
      </button>
      <button onClick={props.onRestore} type="button">
        restore
      </button>
      <button onClick={props.onRetry} type="button">
        retry
      </button>
      <button onClick={props.onBackToPlan} type="button">
        back
      </button>
    </div>
  ),
}));

const model = {
  planId: 'plan-1',
  planTitle: '测试计划',
  status: 'approval_required' as const,
  patchId: 'patch-1',
  title: '调整建议',
  summary: '测试调整',
  changeLevel: 'minor' as const,
  changes: [],
  baseVersionLabel: 'v1',
  targetVersionLabel: '候选 v2',
  provenance: {
    evidenceLabel: '练习证据',
    proposalLabel: 'AI 建议',
    validationLabel: '规则校验',
    decisionLabel: '等待确认',
  },
  createdAtLabel: '现在',
};

describe('ReviewPlanOverviewAdjustmentBranch', () => {
  it('审批和拒绝后刷新当前计划，恢复动作继续复用恢复回调', async () => {
    const approve = vi.fn(async () => ({ patch: { planId: 'plan-1' } }));
    const reject = vi.fn(async () => ({ patch: { planId: 'plan-1' } }));
    const setAdjustments = vi.fn();
    const loadSafely = vi.fn(async () => undefined);
    const runRecoveryAction = vi.fn();
    const onBackToPlan = vi.fn();

    render(
      <ReviewPlanOverviewAdjustmentBranch
        adjusting={false}
        adjustmentController={{ approve, reject } as never}
        existingAdjustment={{} as never}
        loadSafely={loadSafely}
        model={model}
        onBackToPlan={onBackToPlan}
        recoveryActions={{
          onRestore: vi.fn(async () => undefined),
          onRetry: vi.fn(async () => undefined),
        }}
        runRecoveryAction={runRecoveryAction}
        selectedPlanId="plan-1"
        setAdjustments={setAdjustments}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'approve' }));
    fireEvent.click(screen.getByRole('button', { name: 'reject' }));
    fireEvent.click(screen.getByRole('button', { name: 'restore' }));
    fireEvent.click(screen.getByRole('button', { name: 'retry' }));
    fireEvent.click(screen.getByRole('button', { name: 'back' }));

    await waitFor(() => {
      expect(approve).toHaveBeenCalledTimes(1);
      expect(reject).toHaveBeenCalledTimes(1);
      expect(setAdjustments).toHaveBeenCalledTimes(2);
      expect(loadSafely).toHaveBeenCalledTimes(1);
      expect(runRecoveryAction).toHaveBeenNthCalledWith(
        1,
        expect.any(Function)
      );
      expect(runRecoveryAction).toHaveBeenNthCalledWith(
        2,
        expect.any(Function)
      );
      expect(onBackToPlan).toHaveBeenCalledTimes(1);
    });
  });
});
