// @vitest-environment jsdom
// 中文：主容器通过真实账户组件消费同一认证运行态；不连接外部账户或付费服务。
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { AuthenticatedPro } from 'renderer/features/auth/ui/AuthSessionPanel/__storybooks__/AuthSessionSettingsSection.stories';

const runtime = vi.hoisted(() => ({
  state: null as unknown,
  listener: null as null | ((value: unknown) => void),
  openSettings: vi.fn(),
  login: vi.fn(),
  refresh: vi.fn(),
  logout: vi.fn(),
  saved: vi.fn().mockResolvedValue(null),
}));
vi.mock('renderer/application/runtime/bootstrap/authRuntime', () => {
  const authRuntime = { service: {
    getState: () => runtime.state,
    subscribe: (listener: (value: unknown) => void) => { runtime.listener = listener; return () => { runtime.listener = null; }; },
    getSavedCredentials: runtime.saved,
    getRecentCredentials: async () => [],
    loginPassword: runtime.login,
    refreshSession: runtime.refresh,
    logout: runtime.logout,
  } };
  return { getAuthRuntime: () => authRuntime };
});
vi.mock('../hooks/useMainScreenContainerState', () => ({
  useMainScreenContainerState: () => ({
    openSettings: runtime.openSettings,
    replayState: { viewState: { selectedSession: null }, onUpdateSessionById: vi.fn() },
  }),
}));
vi.mock('../hooks/useInterviewContextSessionController', () => ({
  useInterviewContextSessionController: () => ({}),
}));
vi.mock('renderer/features/demoData', () => ({ seedDemoData: async () => false }));
// 中文：只隔离无关的面试视图，账户插槽渲染真实组件并执行真实 hook。
vi.mock('../MainScreen.view', () => ({
  MainScreenView: ({ accountEntry }: { accountEntry: React.ReactNode }) => <aside>{accountEntry}</aside>,
}));
import { MainScreenContainer } from '../MainScreen.container';

afterEach(() => { cleanup(); vi.clearAllMocks(); });
it('主屏账户直达完整账户分类，运行态更新显示额度而不重复读取预填', async () => {
  runtime.state = AuthenticatedPro.args.state;
  await act(async () => { render(<MemoryRouter><MainScreenContainer /></MemoryRouter>); });
  const trigger = screen.getByTestId('account-entry-trigger');
  expect(trigger.textContent).toContain('pro@example.com');
  expect(trigger.textContent).not.toContain('248.30');
  fireEvent.click(trigger);
  fireEvent.click(screen.getByRole('button', { name: /^(刷新|Refresh)$/ }));
  expect(runtime.refresh).toHaveBeenCalledOnce();
  await act(async () => runtime.listener?.({ ...AuthenticatedPro.args.state, profile: { ...AuthenticatedPro.args.state.profile!, balance: 123.45 } }));
  expect(screen.getByRole('dialog').textContent).toContain('123');
  expect(runtime.saved).toHaveBeenCalledOnce();
  fireEvent.click(screen.getByTestId('account-entry-settings'));
  expect(runtime.openSettings).toHaveBeenCalledWith({ section: 'account' });
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(runtime.logout).not.toHaveBeenCalled();
});

it('快捷键 Preload bridge 尚未提供时主屏仍可启动', async () => {
  runtime.state = AuthenticatedPro.args.state;
  const previousApp = window.App;
  Object.defineProperty(window, 'App', {
    configurable: true,
    value: undefined,
  });

  try {
    await act(async () => {
      render(
        <MemoryRouter>
          <MainScreenContainer />
        </MemoryRouter>
      );
    });
    expect(screen.getByTestId('account-entry-trigger')).toBeTruthy();
  } finally {
    Object.defineProperty(window, 'App', {
      configurable: true,
      value: previousApp,
    });
  }
});
