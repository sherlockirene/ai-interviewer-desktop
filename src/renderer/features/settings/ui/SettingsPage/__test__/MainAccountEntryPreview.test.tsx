// @vitest-environment jsdom
// 中文：主界面账户摘要与快速设置动作的行为契约，不访问真实账户。
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import {
  Anonymous,
  AuthenticatedPro,
} from 'renderer/features/auth/ui/AuthSessionPanel/__storybooks__/AuthSessionSettingsSection.stories';
import { SettingsAccountEntry } from '../SettingsAccountEntry';
import replay from 'renderer/features/replay/ui/InterviewReplay/__storybooks__/InterviewReplayList.stories';
import { InterviewReplayList } from 'renderer/features/replay/ui/InterviewReplay/core/InterviewReplayList';
import { MemoryRouter } from 'react-router-dom';
import preview from '../__storybooks__/MainAccountEntryPreview.stories';

afterEach(cleanup);

it('通用模块按功能分组，原有控件与专业设置仍在所属卡片内', async () => {
  const Preview = preview.component;
  await act(async () => {
    render(<MemoryRouter initialEntries={['/main/settings']}>
      <Preview state={AuthenticatedPro.args.state} />
    </MemoryRouter>);
  });
  // 中文：逐页检查正式控件所在的分组，不使用替代演示表单。
  const pages = [
    { id: 'behavior', cards: ['voice'] },
    { id: 'knowledge-base', cards: ['memory'] },
    { id: 'diagnostics', cards: ['stream', 'diagnostics'] },
  ];
  for (const page of pages) {
    await act(async () => {
      fireEvent.click(screen.getByTestId(`settings-section-nav-${page.id}`));
    });
    for (const card of page.cards) {
      const element = document.querySelector(`[data-settings-module-card="${card}"]`);
      expect(element, `${page.id}/${card}`).not.toBeNull();
      expect(element?.querySelector('input, button, select')).not.toBeNull();
    }
    if (page.id === 'knowledge-base') {
      // 中文：资料列表与导入区是独立区域，空闲态不再强行嵌套卡片。
      expect(screen.getByTestId('knowledge-base-list-region').querySelector('table input, table button')).not.toBeNull();
      expect(screen.getByTestId('knowledge-base-import-dropzone').querySelector('input')).not.toBeNull();
    }
  }
});

it('账户菜单进入设置后直接展示完整账户信息，并保留账户分类入口', async () => {
  const Preview = preview.component;
  await act(async () => {
    render(
      <MemoryRouter initialEntries={['/main/settings']}>
        <Preview state={AuthenticatedPro.args.state} />
      </MemoryRouter>
    );
  });
  expect(screen.getByTestId('settings-billing-section').textContent).toContain('pro@example.com');
  expect(screen.getByRole('tab', { name: /账户|Account/ }).getAttribute('aria-selected')).toBe('true');
  expect(screen.getAllByRole('tab')[0].getAttribute('data-testid')).toBe('settings-section-nav-account');
  const rows = document.querySelectorAll('[data-auth-advanced-row]');
  expect(rows).toHaveLength(4);
  expect(rows[0].textContent).toContain('user_demo_01');
  expect(rows[1].textContent).toContain('session_demo_01');
  expect(rows[2].textContent).toContain('device_demo_01');
  await act(async () => {
    fireEvent.click(screen.getByTestId('auth-logout-button'));
  });
  expect(screen.getByTestId('auth-login-email-input')).toBeDefined();
  expect(document.querySelectorAll('[data-auth-advanced-row]')).toHaveLength(0);
});

it('正式会话侧栏支持账户页脚且不裁切展开的面板', () => {
  const props = {
    ...replay.args,
    footer: <button type="button">账户测试入口</button>,
  };
  render(<InterviewReplayList {...props} />);
  expect(screen.getByRole('button', { name: '账户测试入口' })).toBeDefined();
  expect(screen.getByTestId('replay-list').className).toContain('overflow-visible');
});

/** 中文：通过同一正式组件使用主界面摘要，不替换账户表单。 */
async function mount(auth = AuthenticatedPro.args, onOpenSettings = vi.fn()) {
  const props = {
    auth: {
      ...auth,
      onLoginPassword: vi.fn(),
      onRefresh: vi.fn(),
      onLogout: vi.fn(),
    },
    summary: 'plan' as const,
    onOpenSettings,
  };
  let view!: ReturnType<typeof render>;
  await act(async () => {
    view = render(<SettingsAccountEntry {...props} />);
  });
  return { ...view, props };
}

it('主界面收起摘要只显示账户和套餐，不显示额度', async () => {
  await mount();
  const trigger = screen.getByTestId('account-entry-trigger');
  expect(trigger.textContent).toContain('pro@example.com');
  expect(trigger.textContent).toMatch(/Pro|专业/);
  expect(trigger.textContent).not.toContain('248.30');
});

it('主界面入口在开闭两态都只有头像，不显示折叠箭头', async () => {
  await mount();
  const trigger = screen.getByTestId('account-entry-trigger');
  expect(trigger.querySelectorAll('svg')).toHaveLength(1);
  fireEvent.click(trigger);
  expect(trigger.querySelectorAll('svg')).toHaveLength(1);
  expect(trigger.getAttribute('aria-expanded')).toBe('true');
});

it('点击同一入口展开额度，刷新复用上层动作', async () => {
  const { props } = await mount();
  const trigger = screen.getByTestId('account-entry-trigger');
  fireEvent.click(trigger);
  expect(screen.getByRole('dialog').textContent).toContain('248');
  fireEvent.click(screen.getByRole('button', { name: /^(Refresh|刷新)$/ }));
  expect(props.auth.onRefresh).toHaveBeenCalledOnce();
  fireEvent.keyDown(window, { key: 'Escape' });
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(document.activeElement).toBe(trigger);
});

it('打开设置通过导航回调且收起账户，不执行退出或刷新', async () => {
  const { props } = await mount();
  fireEvent.click(screen.getByTestId('account-entry-trigger'));
  fireEvent.click(screen.getByTestId('account-entry-settings'));
  expect(props.onOpenSettings).toHaveBeenCalledOnce();
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(props.auth.onLogout).not.toHaveBeenCalled();
  expect(props.auth.onRefresh).not.toHaveBeenCalled();
});

it('匿名入口先展开菜单，再通过登录动作打开正式弹窗', async () => {
  await mount(Anonymous.args);
  expect(screen.getByTestId('account-entry-trigger').textContent).toMatch(/Not signed in|未登录/);
  expect(screen.getByTestId('account-entry-trigger').textContent).not.toContain('248');
  await act(async () => {
    fireEvent.click(screen.getByTestId('account-entry-trigger'));
  });
  expect(screen.queryByTestId('auth-login-email-input')).toBeNull();
  expect(screen.getByTestId('account-entry-settings')).toBeDefined();
  await act(async () => {
    fireEvent.click(screen.getByTestId('account-entry-login'));
  });
  expect(screen.getByTestId('auth-login-email-input')).toBeDefined();
  expect(screen.getByTestId('account-entry-trigger').getAttribute('aria-expanded')).toBe('false');
});

it('匿名菜单允许直接进入设置，不要求登录', async () => {
  const { props } = await mount(Anonymous.args);
  fireEvent.click(screen.getByTestId('account-entry-trigger'));
  fireEvent.click(screen.getByTestId('account-entry-settings'));
  expect(props.onOpenSettings).toHaveBeenCalledOnce();
  expect(screen.queryByTestId('auth-login-email-input')).toBeNull();
  expect(screen.queryByRole('dialog')).toBeNull();
});

it('额度标题旁提供图标刷新，账户操作属于同一菜单列表', async () => {
  await mount();
  fireEvent.click(screen.getByTestId('account-entry-trigger'));
  const refresh = screen.getByRole('button', { name: /^(Refresh|刷新)$/ });
  expect(refresh.closest('[data-auth-balance-heading]')).not.toBeNull();
  expect(refresh.querySelector('svg')).not.toBeNull();
  expect(refresh.textContent).toBe('');
  const actions = screen.getByTestId('account-entry-actions');
  expect(actions.contains(screen.getByTestId('account-entry-settings'))).toBe(true);
  expect(actions.contains(screen.getByTestId('auth-switch-account-button'))).toBe(true);
  expect(actions.contains(screen.getByTestId('auth-logout-button'))).toBe(true);
});

it('主界面将体验邮箱显示为短账号', async () => {
  const auth = AuthenticatedPro.args;
  await mount({ ...auth, state: { ...auth.state, profile: { ...auth.state.profile!, email: 'a2bc3def@account.invalid' } } });
  expect(screen.getByTestId('account-entry-trigger').textContent).toContain('A2BC-3DEF');
  expect(screen.getByTestId('account-entry-trigger').textContent).not.toContain('@account.invalid');
});
