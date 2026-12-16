// @vitest-environment jsdom
// 永久删除计划前必须清晰说明删除与保留边界。
import 'renderer/__test__/useChineseTestLanguage';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ReviewPlanDeleteDialog } from '../ReviewPlanDeleteDialog';

const roots: ReturnType<typeof createRoot>[] = [];

afterEach(() => {
  for (const root of roots.splice(0)) act(() => root.unmount());
  document.body.innerHTML = '';
});

describe('ReviewPlanDeleteDialog', () => {
  it('明确只删除计划并在二次确认后执行', () => {
    const onConfirm = vi.fn();
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    roots.push(root);
    act(() =>
      root.render(
        <ReviewPlanDeleteDialog
          isDeleting={false}
          isOpen
          onCancel={vi.fn()}
          onConfirm={onConfirm}
          planTitle="缓存一致性补强"
        />
      )
    );

    expect(document.body.textContent).toContain('永久删除“缓存一致性补强”');
    expect(document.body.textContent).toContain('卡片、历次回答、音频、单卡复盘和记忆状态都会保留');
    act(() =>
      document
        .querySelector<HTMLButtonElement>('[data-confirm-delete-review-plan]')
        ?.click()
    );
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
});
