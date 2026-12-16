// @vitest-environment jsdom
// 真实弹框在主题作用域内保持隔离、焦点与输入状态。
import * as React from 'react';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Modal } from '../../Modal/Modal';
import { ThemeScope } from '../ThemeScope';

afterEach(cleanup);

describe('ThemeScope', () => {
  it('只在自身根节点应用解析后的主题，不修改文档根', () => {
    const rootClass = document.documentElement.className;
    const view = render(
      <ThemeScope preferences={{ mode: 'system', accent: 'blue' }} systemDark={false}>
        <span>内容</span>
      </ThemeScope>
    );
    const scope = view.container.querySelector('[data-ui-theme]');
    expect(scope?.getAttribute('data-theme-mode')).toBe('light');
    expect(scope?.getAttribute('data-theme-accent')).toBe('blue');
    expect(document.documentElement.className).toBe(rootClass);
    view.unmount();
    expect(document.querySelector('[data-ui-theme]')).toBeNull();
    expect(document.documentElement.className).toBe(rootClass);
  });

  it('主题切换保留输入节点、值及焦点，不调用用户回调', () => {
    const onChange = vi.fn();
    const content = <input aria-label="别名" defaultValue="我的模型" onChange={onChange} />;
    const view = render(
      <ThemeScope preferences={{ mode: 'dark', accent: 'mint' }}>{content}</ThemeScope>
    );
    const input = view.getByLabelText('别名') as HTMLInputElement;
    input.focus();
    fireEvent.change(input, { target: { value: '保留输入' } });
    view.rerender(
      <ThemeScope preferences={{ mode: 'light', accent: 'violet' }}>{content}</ThemeScope>
    );
    expect(view.getByLabelText('别名')).toBe(input);
    expect(input.value).toBe('保留输入');
    expect(document.activeElement).toBe(input);
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(view.container.querySelector('[data-ui-theme]')?.getAttribute('data-theme-mode')).toBe('light');
  });

  it('两个窗口级弹框分别挂到自己的主题内，不抢其他宿主', () => {
    const unrelatedHost = document.createElement('div');
    unrelatedHost.setAttribute('data-modal-mount', '');
    document.body.append(unrelatedHost);
    const onClose = vi.fn();
    try {
      const view = render(
        <>
          {(['light', 'dark'] as const).map(mode => (
            <ThemeScope key={mode} preferences={{ mode, accent: 'blue' }}>
              <Modal isOpen title={mode} ariaLabel={mode} closeLabel={`关闭 ${mode}`} mountScope="window" onClose={onClose}>
                <input aria-label={`${mode} 输入`} />
              </Modal>
            </ThemeScope>
          ))}
        </>
      );
      for (const mode of ['light', 'dark']) {
        const dialog = view.getByRole('dialog', { name: mode });
        expect(dialog.closest('[data-ui-theme]')?.getAttribute('data-theme-mode')).toBe(mode);
      }
      expect(unrelatedHost.childElementCount).toBe(0);
      fireEvent.click(view.getByLabelText('关闭 light'));
      expect(onClose).toHaveBeenCalledTimes(1);
      view.unmount();
      expect(document.querySelector('[data-theme-portal-host]')).toBeNull();
    } finally {
      unrelatedHost.remove();
    }
  });
});
