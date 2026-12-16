// @vitest-environment jsdom
// 中文：锁住正式设置页的真实新增表单与档案管理，不接触真实密钥。
import { act } from 'react';
import { fireEvent, within } from '@testing-library/dom';
import { expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { getByokAddProviderFieldBindings, listByokAddProviderIds } from 'renderer/features/settings/model/settingsProviderUiRegistry';
import { renderSection, afterEachCleanup } from './SettingsProviderSection.fixtures';

afterEachCleanup();

it.each(listByokAddProviderIds())('紧凑表单 %s 保留注册字段和原字段动作', provider => {
  const change = vi.fn();
  const { container } = renderSection({ byokAddProvider: provider, onByokAddFieldValueChange: change });
  act(() => fireEvent.click(within(container).getByTestId('byok-add-toggle')));
  for (const field of getByokAddProviderFieldBindings(provider)) {
    const input = within(container).getByTestId(`byok-field-${field.bindingKey.replace('.', '-')}`);
    act(() => fireEvent.change(input, { target: { value: 'preview-only' } }));
    expect(change).toHaveBeenLastCalledWith(field.bindingKey, 'preview-only');
  }
});

it('正式新增直接显示可选别名、必需字段和取消动作', () => {
  const { container } = renderSection({});
  act(() => fireEvent.click(within(container).getByTestId('byok-add-toggle')));
  expect(within(container).getByLabelText(/Alias|别名/).closest('details')).toBeNull();
  expect(within(container).getByRole('dialog')).toBeDefined();
  expect(within(container).getByTestId('byok-field-openai-apiKey').closest('details')).toBeNull();
  expect(within(container).getByTestId('byok-add-cancel')).toBeDefined();
});

it('紧凑新增验证期间锁定草稿和关闭动作', () => {
  const cancel = vi.fn();
  const { container } = renderSection({ byokAddStatus: 'validating', onByokAddCancel: cancel });
  act(() => fireEvent.click(within(container).getByTestId('byok-add-toggle')));
  expect(container.querySelector('fieldset:disabled')).not.toBeNull();
  act(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })));
  expect(within(container).getByRole('dialog')).toBeDefined();
  expect(cancel).not.toHaveBeenCalled();
});

it('紧凑预览只在添加动作后打开表单，取消清理草稿', () => {
  const cancel = vi.fn();
  const { container } = renderSection({ onByokAddCancel: cancel });
  expect(container.querySelector('[data-testid="byok-add-form"]')).toBeNull();
  act(() => fireEvent.click(within(container).getByTestId('byok-add-toggle')));
  expect(within(container).getByRole('dialog')).toBeDefined();
  expect(within(container).getByTestId('byok-field-openai-apiKey').getAttribute('type')).toBe('password');
  act(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })));
  expect(within(container).queryByRole('dialog')).toBeNull();
  expect(cancel).toHaveBeenCalledOnce();
});

it('正式新增入口仅保留简短按钮，不靠 CSS 隐藏旧横幅说明和折叠状态', () => {
  const { container } = renderSection({});
  const entry = within(container).getByTestId('byok-add-toggle');
  expect(entry.textContent?.trim()).toBe('Add credential');
  expect(entry.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
});

it('紧凑预览的档案管理只在管理凭据中出现', () => {
  const { container } = renderSection({});
  expect(container.querySelector('[data-testid="byok-profile-create"]')).toBeNull();
  act(() => fireEvent.click(container.querySelector('.settings-credential-manager-toggle') as HTMLElement));
  expect(document.querySelector('[data-testid="byok-profile-create"]')).not.toBeNull();
});

it('正式样式锁住登录复选框紧邻、密码内嵌和顶部安全区，不依赖预览开关', () => {
  const css = readFileSync('src/renderer/globals.css', 'utf8');
  expect(css).toContain('.settings-account-entry [data-auth-remember-row]');
  expect(css).toContain('.settings-account-entry [data-auth-password-row]');
  expect(css).not.toContain('.settings-entry-polish');
});
