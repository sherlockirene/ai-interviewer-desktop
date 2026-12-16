// @vitest-environment jsdom
// 中文：整页设置凭据预填只读取一次，不随容器重渲染反复读取。
import { act, cleanup, render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AuthCredentials } from 'shared/auth/secureSession';
import { SettingsContainer } from '../Settings.container';

/** 中文：仅使用虚构账户；延迟响应由测试控制，不访问真实凭据。 */
const harness = vi.hoisted(() => ({
  pending: [] as Array<(credentials: AuthCredentials | null) => void>,
  getSavedCredentials: vi.fn(),
}));
vi.mock('renderer/application/runtime/bootstrap/interviewRuntime', () => ({
  getInterviewRuntime: () => ({ service: {
    getMainScreenViewState: () => ({ stt: { status: 'idle' } }),
    subscribeMainScreenState: () => () => {},
  } }),
}));
vi.mock('../hooks/useSettingScreenState', () => ({ useSettingScreenState: () => ({}) }));
vi.mock('../Settings.view', () => ({ SettingsView: () => <div>settings</div> }));
vi.mock('renderer/features/auth/hooks/useAuthSessionState', () => ({
  // 中文：真实 Hook 每次返回新的视图对象，但操作函数的身份稳定。
  useAuthSessionState: () => ({
    state: { session: { status: 'authenticated' } },
    getSavedCredentials: harness.getSavedCredentials,
  }),
}));
afterEach(() => { cleanup(); harness.pending = []; vi.clearAllMocks(); });

describe('SettingsContainer credential prefill', () => {
  it('does not read again when saved credentials trigger a render', async () => {
    harness.getSavedCredentials.mockImplementation(() => new Promise(resolve => harness.pending.push(resolve)));
    render(<MemoryRouter><SettingsContainer /></MemoryRouter>);
    expect(harness.getSavedCredentials).toHaveBeenCalledOnce();
    await act(async () => {
      harness.pending.shift()?.({ email: 'test@example.invalid', password: 'test-only' } as AuthCredentials);
    });
    expect(harness.getSavedCredentials).toHaveBeenCalledOnce();
  });
  it('ignores a delayed credential response after leaving settings', async () => {
    harness.getSavedCredentials.mockImplementation(() => new Promise(resolve => harness.pending.push(resolve)));
    const view = render(<MemoryRouter><SettingsContainer /></MemoryRouter>);
    view.unmount();
    await act(async () => harness.pending.shift()?.(null));
    expect(harness.getSavedCredentials).toHaveBeenCalledOnce();
  });
});
