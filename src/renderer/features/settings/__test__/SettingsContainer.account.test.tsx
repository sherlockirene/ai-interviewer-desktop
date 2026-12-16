// @vitest-environment jsdom
// 中文：真实容器→正式账户入口→真实表单，认证边界仅使用虚构数据和回调。
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import {
  Anonymous,
  AuthenticatedPro,
} from 'renderer/features/auth/ui/AuthSessionPanel/__storybooks__/AuthSessionSettingsSection.stories';
import workspace from '../ui/SettingsPage/__storybooks__/SettingsWorkspace.stories';
import type { AuthSessionViewState } from 'renderer/application/domain/auth/AuthSessionService';

/** 中文：稳定动作与可替换账户投影；不连接真实服务或凭据仓库。 */
const harness = vi.hoisted(() => ({
  state: null as AuthSessionViewState | null,
  settings: {} as object,
  login: vi.fn(),
  refresh: vi.fn(),
  logout: vi.fn(),
  saved: vi.fn().mockResolvedValue(null),
}));
vi.mock('../hooks/useSettingScreenState', () => ({
  useSettingScreenState: () => harness.settings,
}));
vi.mock('renderer/application/runtime/bootstrap/interviewRuntime', () => ({
  getInterviewRuntime: () => ({
    service: {
      getMainScreenViewState: () => ({ stt: { status: 'idle' } }),
      subscribeMainScreenState: () => () => {},
    },
  }),
}));
vi.mock('renderer/application/runtime/bootstrap/authRuntime', () => ({
  getAuthRuntime: () => ({ service: { getRecentCredentials: async () => [] } }),
}));
vi.mock('renderer/features/auth/hooks/useAuthSessionState', () => ({
  useAuthSessionState: () => ({
    state: harness.state,
    loginPassword: harness.login,
    refreshSession: harness.refresh,
    logout: harness.logout,
    getSavedCredentials: harness.saved,
  }),
}));
import { SettingsContainer } from '../Settings.container';
// 中文：订阅断言仅验证真实设置容器的接线与展示；资质取得前自动续费暂不投入正式业务。
import { ALIPAY_SUBSCRIPTION_SETTINGS_TEXT as SUBSCRIPTION_TEXT } from '../ui/SettingsPage/text/alipaySubscriptionSettingsText';
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

it.each([Anonymous.args.state, AuthenticatedPro.args.state])(
  '账户通知定位完整账户分类，不打开旧浮层（%#）',
  state => {
    harness.state = state;
    harness.settings = workspace.args;
    render(
      <MemoryRouter
        initialEntries={[
          {
            pathname: '/settings',
            state: { settingsTarget: { section: 'account' } },
          },
        ]}
      >
        <SettingsContainer />
      </MemoryRouter>
    );
    expect(
      screen.queryByTestId('account-entry-trigger')
    ).toBeNull();
    expect(
      screen
        .getByTestId('settings-section-nav-account')
        .getAttribute('aria-selected')
    ).toBe('true');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByTestId('settings-billing-section')).toBeDefined();
  }
);

it('正式设置页的入口绑定登录、刷新、退出与最新账户状态', async () => {
  harness.state = Anonymous.args.state;
  harness.settings = workspace.args;
  harness.login.mockResolvedValue(AuthenticatedPro.args.state);
  const view = render(
    <MemoryRouter>
      <SettingsContainer />
    </MemoryRouter>
  );
  fireEvent.click(screen.getByTestId('settings-section-nav-account'));
  fireEvent.change(screen.getByTestId('auth-login-email-input'), {
    target: { value: 'demo@example.invalid' },
  });
  fireEvent.change(screen.getByTestId('auth-login-password-input'), {
    target: { value: 'test-only' },
  });
  fireEvent.click(screen.getByTestId('auth-login-submit-button'));
  await waitFor(() =>
    expect(harness.login).toHaveBeenCalledWith(
      expect.objectContaining({
        email: 'demo@example.invalid',
        password: 'test-only',
      })
    )
  );
  harness.state = AuthenticatedPro.args.state;
  view.rerender(
    <MemoryRouter>
      <SettingsContainer />
    </MemoryRouter>
  );
  expect(screen.getByTestId('settings-billing-section').textContent).toContain('248');
  // 周期订阅尚未开放，正式账户页应保留余额与登录操作并隐藏订阅入口。
  expect(screen.queryByTestId('account-subscription-section')).toBeNull();
  expect(
    screen.queryByRole('heading', { name: SUBSCRIPTION_TEXT.heading })
  ).toBeNull();
  expect(screen.queryByTestId('account-entry-surface')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: /^Refresh$|^刷新$/ }));
  expect(harness.refresh).toHaveBeenCalledOnce();
  fireEvent.click(screen.getByTestId('auth-logout-button'));
  expect(harness.logout).toHaveBeenCalledOnce();
  harness.state = Anonymous.args.state;
  view.rerender(
    <MemoryRouter>
      <SettingsContainer />
    </MemoryRouter>
  );
  expect(screen.getByTestId('auth-login-email-input')).toBeDefined();
  expect(screen.getByTestId('settings-billing-section').textContent).not.toContain('248');
  expect(harness.saved).toHaveBeenCalledOnce();
});
