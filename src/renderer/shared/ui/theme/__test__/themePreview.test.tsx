// @vitest-environment jsdom
// 组合预览验收使用真实组件，操作仅改变内存，不接入外部业务。
import * as React from 'react';
import { cleanup, fireEvent, render, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ThemeComponentsPreview } from '../__storybooks__/ThemeComponentsPreview';

afterEach(cleanup);

describe('真实组件主题预览', () => {
  it('切换明暗和操作色保留登录草稿与参数，不重挂载输入', () => {
    const view = render(<ThemeComponentsPreview mode="dark" accent="mint" state="normal" />);
    const email = view.getByTestId('auth-login-email-input') as HTMLInputElement;
    fireEvent.change(email, { target: { value: 'preview@example.com' } });
    fireEvent.click(view.getByRole('button', { name: '最大生成 Token：16384' }));
    email.focus();
    view.rerender(<ThemeComponentsPreview mode="light" accent="violet" state="normal" />);
    expect(view.getByTestId('auth-login-email-input')).toBe(email);
    expect(email.value).toBe('preview@example.com');
    expect(document.activeElement).toBe(email);
    expect(view.getByRole('slider', { name: '最大生成 Token' }).getAttribute('aria-valuetext')).toBe('16384');
  });

  it('失效卡片保留选择，重新验证后恢复并移除异常提示', () => {
    const view = render(<ThemeComponentsPreview mode="dark" accent="blue" state="error" />);
    const card = view.container.querySelector('[data-embedding-provider-id="ollama"]') as HTMLElement;
    expect(card.getAttribute('data-selected')).toBe('true');
    expect(within(card).getByText(/无法连接 Ollama/)).toBeTruthy();
    fireEvent.click(within(card).getByRole('button', { name: /重新验证|Revalidate/ }));
    expect(within(card).queryByText(/无法连接 Ollama/)).toBeNull();
    expect(card.getAttribute('data-selected')).toBe('true');
  });

  it('弹框继承自己的主题，切换后输入保留，Escape 关闭', () => {
    const view = render(<ThemeComponentsPreview mode="dark" accent="mint" state="normal" />);
    fireEvent.click(view.getByRole('button', { name: '检查弹窗' }));
    const input = view.getByLabelText('模型别名') as HTMLInputElement;
    fireEvent.change(input, { target: { value: '继续保留' } });
    view.rerender(<ThemeComponentsPreview mode="light" accent="blue" state="normal" />);
    expect(view.getByLabelText('模型别名')).toBe(input);
    expect(input.value).toBe('继续保留');
    expect(input.closest('[data-ui-theme]')?.getAttribute('data-theme-mode')).toBe('light');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(view.queryByRole('dialog')).toBeNull();
  });
});
