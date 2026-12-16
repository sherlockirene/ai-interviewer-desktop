// @vitest-environment jsdom
// 中文：锁住正式账户入口、操作投影、伸缩与设置分类保留。
import { existsSync, readFileSync } from 'node:fs';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it } from 'vitest';
import { act } from '@testing-library/react';
import { getByokSettingsSteps, getServerSettingsSteps } from 'renderer/features/onboarding/settingsTourSteps';
import workspace, { WorkspaceStory } from '../__storybooks__/SettingsWorkspace.stories';
import { Anonymous, AuthenticatedPro } from 'renderer/features/auth/ui/AuthSessionPanel/__storybooks__/AuthSessionSettingsSection.stories';
import { AuthSessionSettingsSection } from 'renderer/features/auth';

afterEach(cleanup);
it('主菜单不被引导浮层点击抢先关闭，设置引导只切换分类', async () => {
  await mount(AuthenticatedPro.args);
  fireEvent.click(screen.getByTestId('account-entry-trigger'));
  const tooltip = document.createElement('div');
  tooltip.dataset.settingsTourTooltip = 'true';
  const next = document.createElement('button');
  tooltip.append(next);
  document.body.append(tooltip);
  fireEvent.pointerDown(next);
  expect(screen.getByTestId('account-entry-trigger').getAttribute('aria-expanded')).toBe('true');
  const context = { textProviders: [], embeddingProviders: [], sttProviders: [], providerSourceByDomain: {} };
  await act(async () => { await getServerSettingsSteps(context, true).steps[1].before?.({} as never); });
  expect(screen.getByTestId('account-entry-trigger').getAttribute('aria-expanded')).toBe('true');
  tooltip.remove();
});
it('引导复用完整账户分类再打开 BYOK，表单到提交保留，能力步骤无残留浮层', async () => {
  const auth = { ...Anonymous.args, onLoginPassword: () => undefined, onRefresh: () => undefined, onLogout: () => undefined };
  render(<MemoryRouter><WorkspaceStory {...workspace.args} authPanel={<AuthSessionSettingsSection {...auth} />} /></MemoryRouter>);
  const context = { textProviders: [], embeddingProviders: [], sttProviders: [], providerSourceByDomain: {} };
  await act(async () => { await getServerSettingsSteps(context).steps[0].before?.({} as never); });
  expect(screen.getByTestId('settings-section-nav-account').getAttribute('aria-selected')).toBe('true');
  expect(screen.getByTestId('auth-login-email-input')).toBeDefined();
  const steps = getByokSettingsSteps(context).steps;
  await act(async () => { await steps[1].before?.({} as never); });
  expect(screen.getByTestId('settings-section-nav-provider').getAttribute('aria-selected')).toBe('true');
  expect(screen.queryByTestId('account-entry-surface')).toBeNull();
  const form = screen.getByTestId('byok-add-form');
  await act(async () => { await steps[2].before?.({} as never); });
  expect(screen.getByTestId('byok-add-form')).toBe(form);
  await act(async () => { await steps[3].before?.({} as never); });
  expect(screen.queryByTestId('byok-add-dialog')).toBeNull();
});
it('账户入口在同一个底部容器展开和回缩，不另建账户浮层', async () => {
  await mount(AuthenticatedPro.args);
  const trigger = screen.getByTestId('account-entry-trigger');
  const surface = screen.getByTestId('account-entry-morph');
  expect(surface.contains(trigger)).toBe(true);
  expect(surface.getAttribute('data-expanded')).toBe('false');
  fireEvent.click(trigger);
  expect(screen.getByRole('dialog')).toBe(surface);
  expect(screen.queryByTestId('account-entry-surface')).toBeNull();
  expect(surface.getAttribute('data-expanded')).toBe('true');
  fireEvent.click(trigger);
  expect(screen.getByTestId('account-entry-morph')).toBe(surface);
  expect(screen.getByTestId('account-entry-trigger')).toBe(trigger);
  expect(surface.getAttribute('data-expanded')).toBe('false');
  expect(screen.queryByRole('dialog')).toBeNull();
});

it('账户连续面板支持 Escape 和外部点击关闭并恢复入口焦点', async () => {
  await mount(AuthenticatedPro.args);
  fireEvent.click(screen.getByTestId('account-entry-trigger'));
  fireEvent.keyDown(window, { key: 'Escape' });
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(document.activeElement).toBe(screen.getByTestId('account-entry-trigger'));
  fireEvent.click(screen.getByTestId('account-entry-trigger'));
  fireEvent.pointerDown(screen.getByTestId('settings-section-nav-general'));
  expect(screen.queryByRole('dialog')).toBeNull();
});

it('入口伸缩有尺寸过渡且尊重减少动态效果设置', () => {
  const css = readFileSync('src/renderer/globals.css', 'utf8');
  expect(css).toContain('width 240ms');
  expect(css).toContain('height 240ms');
  expect(css).toContain('prefers-reduced-motion: reduce');
  expect(css).toMatch(/\.account-entry-content p\s*\{\s*padding:\s*0;/);
  expect(css).toMatch(/\.account-entry-content input\[type="checkbox"\]\s*\{\s*width:\s*auto;/);
});
it('账户面板保持紧凑间距和入口余额的视觉权重', () => {
  const css = readFileSync('src/renderer/globals.css', 'utf8');
  expect(css).toContain('padding: 16px 0 12px');
  expect(css).toContain('data-authenticated="true"');
});
const previewPath = 'src/renderer/features/settings/ui/SettingsPage/SettingsAccountEntry.tsx';

/** 中文：通过真实组件测试展示行为，未连接外部登录接口。 */
async function mount(auth = Anonymous.args, initialOpen = false) {
  expect(existsSync(previewPath)).toBe(true);
  const { SettingsAccountEntry } = await import('../SettingsAccountEntry');
  return render(<MemoryRouter><WorkspaceStory {...workspace.args} authPanel={undefined} /><SettingsAccountEntry auth={{ ...auth, onLoginPassword: () => undefined, onRefresh: () => undefined, onLogout: () => undefined }} initialOpen={initialOpen} /></MemoryRouter>);
}

it('未登录仅显示侧栏入口，点击后才显示真实登录表单', async () => {
  await mount();
  expect(screen.queryByTestId('settings-section-nav-account')).not.toBeNull();
  expect(screen.queryByTestId('auth-login-email-input')).toBeNull();
  fireEvent.click(screen.getByTestId('account-entry-trigger'));
  expect(screen.getByTestId('auth-login-email-input')).toBeDefined();
  expect(screen.getByRole('dialog')).toBeDefined();
});

it('关闭和 Escape 不改变设置分类，重新打开可用', async () => {
  await mount();
  fireEvent.click(screen.getByTestId('account-entry-trigger'));
  fireEvent.keyDown(window, { key: 'Escape' });
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(screen.getByTestId('settings-section-nav-general').getAttribute('aria-selected')).toBe('true');
  fireEvent.click(screen.getByTestId('account-entry-trigger'));
  fireEvent.click(screen.getByRole('button', { name: /Close account panel|关闭账户面板/ }));
  expect(screen.queryByRole('dialog')).toBeNull();
});

it('登录后余额常驻，账户面板保留切换和取消的正式行为', async () => {
  await mount(AuthenticatedPro.args);
  expect(screen.getByTestId('account-entry-trigger').textContent).toContain('248.30');
  fireEvent.click(screen.getByTestId('account-entry-trigger'));
  fireEvent.click(screen.getByTestId('auth-switch-account-button'));
  expect(screen.getByTestId('auth-login-email-input')).toBeDefined();
  fireEvent.click(screen.getByRole('button', { name: /Cancel switch|取消切换/ }));
  expect(screen.queryByTestId('auth-login-email-input')).toBeNull();
  expect(screen.getByTestId('auth-logout-button')).toBeDefined();
});

it('登录中保留已输入内容并禁用提交', async () => {
  await mount({ ...Anonymous.args, state: { ...Anonymous.args.state, session: { ...Anonymous.args.state.session, status: 'authenticating' }, isBusy: true }, initialLoginInput: { email: 'demo@example.com', password: 'demo-only' } }, true);
  expect((screen.getByTestId('auth-login-email-input') as HTMLInputElement).value).toBe('demo@example.com');
  expect((screen.getByTestId('auth-login-submit-button') as HTMLButtonElement).disabled).toBe(true);
});

it('失败提示仍在弹窗中，关闭后焦点回到账户入口', async () => {
  await mount({ ...Anonymous.args, state: { ...Anonymous.args.state, guidance: { action: 'reauth', message: '请重新登录测试账户' } } }, true);
  expect(screen.getByRole('alert').textContent).toContain('请重新登录测试账户');
  fireEvent.click(screen.getByRole('button', { name: /Close account panel|关闭账户面板/ }));
  expect(document.activeElement).toBe(screen.getByTestId('account-entry-trigger'));
});

it('登录成功但密码未保存时自动展示账户警告', async () => {
  const { SettingsAccountEntry } = await import('../SettingsAccountEntry');
  const actions = { onLoginPassword: () => undefined, onRefresh: () => undefined, onLogout: () => undefined };
  const view = render(<SettingsAccountEntry auth={{ ...Anonymous.args, ...actions }} summary="plan" initialLoginOpen />);
  const state = AuthenticatedPro.args.state;
  await act(async () => {
    view.rerender(<SettingsAccountEntry auth={{ ...AuthenticatedPro.args, ...actions,
      state: { ...state, session: { ...state.session, credentialSaveFailed: true } } }} summary="plan" initialLoginOpen />);
  });
  expect(screen.getByTestId('account-entry-morph').getAttribute('data-expanded')).toBe('true');
  expect(screen.getByRole('alert').textContent).toMatch(/无法在此设备保存密码|Password could not be saved/);
});

it('余额刷新时只更新显示值，不打断切换账户的输入焦点', async () => {
  const { SettingsAccountEntry } = await import('../SettingsAccountEntry');
  const auth = { ...AuthenticatedPro.args, onLoginPassword: () => undefined, onRefresh: () => undefined, onLogout: () => undefined };
  const view = render(<SettingsAccountEntry auth={auth} initialOpen />);
  fireEvent.click(screen.getByTestId('auth-switch-account-button'));
  const email = screen.getByTestId('auth-login-email-input');
  email.focus();
  view.rerender(<SettingsAccountEntry auth={{ ...auth, state: { ...auth.state, profile: { ...auth.state.profile!, balance: 123.45 } } }} initialOpen />);
  expect(screen.getByTestId('account-entry-trigger').textContent).toContain('123.45');
  expect(document.activeElement).toBe(email);
});
