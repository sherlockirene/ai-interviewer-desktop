// 计划调整异常态必须保留正常详情并禁止覆盖当前版本。
// @vitest-environment jsdom
import 'renderer/__test__/useChineseTestLanguage';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PlanAdjustmentDisplayModel } from '../../../model/reviewPlanDisplayModels';
import { approvalRequiredAdjustmentFixture } from '../__storybooks__/planAdjustmentReadyFixtures';
import {
  PlanAdjustmentRecovery,
  type PlanAdjustmentRecoveryStatus,
} from '../PlanAdjustmentRecovery';

const roots: ReturnType<typeof createRoot>[] = [];

const renderState = (
  status: PlanAdjustmentRecoveryStatus,
  statusMessage: string
) => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  roots.push(root);
  const onRetry = vi.fn();
  const onRestore = vi.fn();
  act(() =>
    root.render(
      <PlanAdjustmentRecovery
        model={{
          ...approvalRequiredAdjustmentFixture,
          status,
          statusMessage,
        }}
        onBackToPlan={vi.fn()}
        onRestore={onRestore}
        onRetry={onRetry}
      />
    )
  );
  return { container, onRestore, onRetry };
};

afterEach(() => {
  for (const root of roots.splice(0)) act(() => root.unmount());
  document.body.innerHTML = '';
});

describe('PlanAdjustment abnormal states', () => {
  it('版本冲突时保留原差异并只允许基于最新版本重新生成', () => {
    const { container, onRetry } = renderState(
      'conflict',
      '当前计划已更新到 v4，这份候选补丁仍基于 v3。'
    );

    expect(container.textContent).toContain('计划版本已经更新');
    expect(container.textContent).toContain('当前版本未被覆盖');
    expect(container.textContent).toContain('基于最新版本重新生成');
    expect(container.querySelectorAll('[data-plan-change]')).toHaveLength(4);
    expect(container.textContent).not.toContain('强制应用');

    act(() => {
      container
        .querySelector<HTMLButtonElement>('[data-retry-plan-adjustment]')
        ?.click();
    });
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it('用户拒绝后保留当前计划与调整记录', () => {
    const { container, onRetry } = renderState(
      'rejected',
      '你选择了保留当前计划，候选 v4 不会应用。'
    );

    expect(container.textContent).toContain('已保留当前计划');
    expect(container.textContent).toContain('重新评估调整');
    expect(container.querySelectorAll('[data-plan-change]')).toHaveLength(4);
    act(() => {
      container
        .querySelector<HTMLButtonElement>('[data-retry-plan-adjustment]')
        ?.click();
    });
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it('请求超时时不影响当前计划并可安全重试', () => {
    const { container, onRetry } = renderState(
      'request_timeout',
      '调整建议生成超时，未创建新计划版本。'
    );

    expect(container.textContent).toContain('调整生成超时');
    expect(container.textContent).toContain('当前计划继续可用');
    expect(container.textContent).toContain('重试生成调整');
    act(() => {
      container
        .querySelector<HTMLButtonElement>('[data-retry-plan-adjustment]')
        ?.click();
    });
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it('恢复中只展示进度且不提供重入操作', () => {
    const { container } = renderState(
      'recovering',
      '正在从业务库的当前计划版本恢复调整流程。'
    );

    expect(container.textContent).toContain('正在恢复调整流程');
    expect(
      container.querySelector('[data-retry-plan-adjustment]')
    ).toBeNull();
    expect(
      container.querySelector('[data-restore-plan-adjustment]')
    ).toBeNull();
  });

  it('checkpoint 异常时以业务版本为准恢复流程', () => {
    const { container, onRestore } = renderState(
      'checkpoint_error',
      'checkpoint 无法继续，业务库中的当前计划和历史版本完整。'
    );

    expect(container.textContent).toContain('调整流程需要恢复');
    expect(container.textContent).toContain('业务计划未受影响');
    expect(container.textContent).toContain('恢复调整流程');
    act(() => {
      container
        .querySelector<HTMLButtonElement>('[data-restore-plan-adjustment]')
        ?.click();
    });
    expect(onRestore).toHaveBeenCalledOnce();
  });
});
