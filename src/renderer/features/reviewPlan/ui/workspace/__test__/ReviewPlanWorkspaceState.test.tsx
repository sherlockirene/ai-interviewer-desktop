// 复习工作区原位异常与恢复提示测试。
// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ReviewPlanWorkspaceState } from '../ReviewPlanWorkspaceState';

const roots: ReturnType<typeof createRoot>[] = [];

afterEach(() => {
  for (const root of roots.splice(0)) act(() => root.unmount());
  document.body.innerHTML = '';
});

describe('ReviewPlanWorkspaceState', () => {
  it('在工作区原位展示原因、影响范围和恢复动作', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    roots.push(root);
    const onAction = vi.fn();
    act(() => {
      root.render(
        <ReviewPlanWorkspaceState
          actionLabel="重新加载"
          description="计划报告加载失败，侧栏中的其他计划仍可正常切换。"
          detail="本地计划数据没有丢失。"
          onAction={onAction}
          status="load_failed"
          title="暂时无法打开这份计划"
        />
      );
    });

    expect(container.textContent).toContain('暂时无法打开这份计划');
    expect(container.textContent).toContain('侧栏中的其他计划仍可正常切换');
    expect(container.textContent).toContain('本地计划数据没有丢失');
    act(() => container.querySelector<HTMLButtonElement>('button')?.click());
    expect(onAction).toHaveBeenCalledOnce();
  });

  it('批量部分失败时同时呈现成功与失败数量', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    roots.push(root);
    act(() => {
      root.render(
        <ReviewPlanWorkspaceState
          actionLabel="重试失败项"
          description="成功项已经移动分组，失败项仍保持选中。"
          metrics={[
            { label: '操作成功', value: '3 份' },
            { label: '需要重试', value: '2 份' },
          ]}
          onAction={() => undefined}
          status="batch_partial_failure"
          title="部分计划未完成操作"
          variant="banner"
        />
      );
    });

    expect(container.textContent).toContain('操作成功3 份');
    expect(container.textContent).toContain('需要重试2 份');
    expect(
      container.querySelector('[data-review-workspace-state]')?.className
    ).not.toContain('min-h-[28rem]');
  });
});
