// @vitest-environment jsdom
// 更新弹层使用真实主题宿主；切换主题不触发下载或重新创建控件。
import * as React from 'react';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ThemeScope } from 'renderer/shared/ui/theme/ThemeScope';
import { UpdateProgressDialog } from '../UpdateProgressDialog';

afterEach(cleanup);

describe('更新弹层主题继承', () => {
  it('两个局部主题的弹层分别保留在自身宿主内', () => {
    const action = vi.fn();
    const close = vi.fn();
    const view = render(
      <>
        {(['light', 'dark'] as const).map(mode => (
          <ThemeScope key={mode} preferences={{ mode, accent: 'blue' }}>
            <UpdateProgressDialog
              isOpen
              updateState={{ status: 'available', version: '0.0.1' }}
              updateBadge={{ label: '更新', ariaLabel: '下载', onClick: action }}
              onClose={close}
            />
          </ThemeScope>
        ))}
      </>
    );
    const dialogs = view.getAllByRole('dialog');
    expect(dialogs).toHaveLength(2);
    expect(dialogs.map(dialog => dialog.closest('[data-ui-theme]')?.getAttribute('data-theme-mode'))).toEqual(['light', 'dark']);
    expect(action).not.toHaveBeenCalled();
    expect(close).not.toHaveBeenCalled();
  });

  it('明暗切换保留已聚焦的动作节点，只有用户点击才执行更新', () => {
    const action = vi.fn();
    const close = vi.fn();
    const content = <UpdateProgressDialog isOpen updateState={{ status: 'available', version: '0.0.1' }} updateBadge={{ label: '更新', ariaLabel: '下载', onClick: action }} onClose={close} />;
    const view = render(<ThemeScope preferences={{ mode: 'dark', accent: 'mint' }}>{content}</ThemeScope>);
    const dialog = view.getByRole('dialog');
    const button = dialog.querySelectorAll('button')[1];
    button.focus();
    view.rerender(<ThemeScope preferences={{ mode: 'light', accent: 'violet' }}>{content}</ThemeScope>);
    expect(view.getByRole('dialog')).toBe(dialog);
    expect(document.activeElement).toBe(button);
    expect(dialog.closest('[data-ui-theme]')?.getAttribute('data-theme-mode')).toBe('light');
    expect(action).not.toHaveBeenCalled();
    fireEvent.click(button);
    expect(action).toHaveBeenCalledTimes(1);
    expect(close).not.toHaveBeenCalled();
  });
});
