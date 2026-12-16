// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PlanAdjustmentDisplayModel } from '../model/reviewPlanDisplayModels';
import { ReviewPlanAdjustmentRoute } from '../ReviewPlanAdjustmentRoute';

const roots: ReturnType<typeof createRoot>[] = [];

const baseModel = {
  planId: 'plan-1',
  planTitle: '复习计划',
  patchId: 'patch-1',
  title: '调整建议',
  summary: '集中补强薄弱卡片。',
  changeLevel: 'major',
  changes: [
    { id: 'change-1', label: '每日投入', before: '20 分钟', after: '25 分钟' },
  ],
  baseVersionLabel: 'v1',
  targetVersionLabel: '候选 v2',
  provenance: {
    evidenceLabel: '练习记录',
    proposalLabel: 'AI 建议',
    validationLabel: '客户端规则',
    decisionLabel: '等待确认',
  },
  createdAtLabel: '刚刚',
} satisfies Omit<PlanAdjustmentDisplayModel, 'status'>;

afterEach(() => {
  for (const root of roots.splice(0)) act(() => root.unmount());
  document.body.innerHTML = '';
});

const renderRoute = (
  model: PlanAdjustmentDisplayModel,
  overrides?: Partial<{
    onApprove: () => void;
    onReject: () => void;
    onRestore: () => void;
    onRetry: () => void;
  }>
) => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  roots.push(root);
  act(() =>
    root.render(
      <ReviewPlanAdjustmentRoute
        adjusting={false}
        model={model}
        onApprove={overrides?.onApprove ?? vi.fn()}
        onBackToPlan={vi.fn()}
        onReject={overrides?.onReject ?? vi.fn()}
        onRestore={overrides?.onRestore ?? vi.fn()}
        onRetry={overrides?.onRetry ?? vi.fn()}
      />
    )
  );
  return container;
};

describe('ReviewPlanAdjustmentRoute', () => {
  it('审批态只展示审批动作并透传批准回调', () => {
    const onApprove = vi.fn();
    const container = renderRoute(
      { ...baseModel, status: 'approval_required' },
      { onApprove }
    );

    expect(container.querySelector('[data-plan-change-approval]')).toBeTruthy();
    const approve = container.querySelector<HTMLButtonElement>(
      '[data-approve-plan-change]'
    );
    act(() => approve?.click());
    expect(onApprove).toHaveBeenCalledTimes(1);
  });

  it('异常态保留恢复入口，生成中显示全屏等待遮罩', () => {
    const onRetry = vi.fn();
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    roots.push(root);
    act(() =>
      root.render(
        <ReviewPlanAdjustmentRoute
          adjusting
          model={{ ...baseModel, status: 'error', targetVersionLabel: 'v1' }}
          onApprove={vi.fn()}
          onBackToPlan={vi.fn()}
          onReject={vi.fn()}
          onRestore={vi.fn()}
          onRetry={onRetry}
        />
      )
    );

    expect(container.querySelector('[data-plan-adjustment-recovery]')).toBeTruthy();
    expect(container.querySelector('[data-plan-adjustment-generating]')).toBeTruthy();
    const retry = container.querySelector<HTMLButtonElement>(
      '[data-retry-plan-adjustment]'
    );
    act(() => retry?.click());
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
