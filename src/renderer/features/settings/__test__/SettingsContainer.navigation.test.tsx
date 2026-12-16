// @vitest-environment jsdom
// 中文：整页设置消费路由定位与公共运行态，保留 STT 切换锁定且不停止采集。
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PlanPurchaseSettingsSection } from '../ui/PlanPurchaseSettingsSection';

const mocks = vi.hoisted(() => ({
  view: vi.fn(),
  state: { stt: { status: 'listening' } },
  subscribe: vi.fn(),
  unsubscribe: vi.fn(),
  auth: {
    state: {},
    getSavedCredentials: vi.fn().mockResolvedValue(null),
    loginPassword: vi.fn(),
    logout: vi.fn(),
    refreshSession: vi.fn(),
  },
}));
vi.mock('../hooks/useSettingScreenState', () => ({
  useSettingScreenState: () => ({}),
}));
vi.mock('../Settings.view', () => ({
  SettingsView: (props: unknown) => {
    mocks.view(props);
    return <div />;
  },
}));
vi.mock('../ui/SettingsStatusBar', () => ({
  SettingsStatusBar: ({ viewState }: { viewState: typeof mocks.state }) => <div data-testid="settings-status">{viewState.stt.status}</div>,
}));
vi.mock('../ui/SettingsNotificationControl', () => ({
  SettingsNotificationControl: () => <button type="button">通知中心</button>,
}));
vi.mock('renderer/features/auth/hooks/useAuthSessionState', () => ({
  useAuthSessionState: () => mocks.auth,
}));
vi.mock('renderer/application/runtime/bootstrap/interviewRuntime', () => ({
  getInterviewRuntime: () => ({
    service: {
      getMainScreenViewState: () => mocks.state,
      subscribeMainScreenState: mocks.subscribe,
    },
  }),
}));
import { SettingsContainer } from '../Settings.container';

let root: ReturnType<typeof createRoot>;
afterEach(() => {
  act(() => root?.unmount());
  document.body.innerHTML = '';
  vi.clearAllMocks();
});
describe('SettingsContainer page wiring', () => {
  it('applies notification target and follows running STT without controlling its lifecycle', async () => {
    mocks.auth.state = {
      session: { status: 'authenticated' },
      profile: { planId: 'pro' },
    };
    const host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);
    let receive: (state: typeof mocks.state) => void = () => {};
    mocks.subscribe.mockImplementation(callback => {
      receive = callback;
      return mocks.unsubscribe;
    });
    const target = {
      section: 'provider',
      domain: 'stt',
      providerId: 'tencent-asr',
      serviceId: 'tencent-realtime',
    };
    await act(async () =>
      root.render(
        <MemoryRouter
          initialEntries={[
            { pathname: '/settings', state: { settingsTarget: target } },
          ]}
        >
          <SettingsContainer />
        </MemoryRouter>
      )
    );
    expect(mocks.view.mock.lastCall?.[0]).toMatchObject({
      sttSwitchLocked: true,
      settingsNavigationTarget: target,
      isEmbedded: false,
      hidePageHeader: true,
    });
    expect(host.querySelector('[data-testid="quick-controls"]')).not.toBeNull();
    expect(host.querySelector('[data-testid="settings-status"]')?.textContent).toBe('listening');
    expect(host.textContent).toContain('通知中心');
    // 中文：完整账户分类复用正式动作；设置侧栏不再提供第二个账户浮层。
    expect(mocks.view.mock.lastCall?.[0].navigationFooter).toBeUndefined();
    const panel = mocks.view.mock.lastCall?.[0].authPanel;
    expect(panel).toBeDefined();
    expect(panel.props.className).toBe('settings-account-details');
    expect(panel.props.children[1].type).toBe(PlanPurchaseSettingsSection);
    expect(panel.props.children[1].props).toMatchObject({
      isAuthenticated: true,
      currentPlanId: 'pro',
      onAccountRefresh: expect.any(Function),
    });
    await act(async () => receive({ stt: { status: 'idle' } }));
    expect(mocks.view.mock.lastCall?.[0]).toMatchObject({
      sttSwitchLocked: false,
    });
    expect(host.querySelector('[data-testid="settings-status"]')?.textContent).toBe('idle');
    act(() => root.unmount());
    expect(mocks.unsubscribe).toHaveBeenCalledOnce();
  });
});
