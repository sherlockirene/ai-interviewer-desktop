// Hook tests for renderer auth session state subscription and action wiring.
// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { AuthSessionViewState } from
  'renderer/application/domain/auth/AuthSessionService';
import {
  useAuthSessionState,
} from '../useAuthSessionState';
import type { AuthSessionStateModel } from '../../types/auth.types';

const createInitialState = (): AuthSessionViewState => ({
  session: {
    status: 'anonymous',
    userId: null,
    sessionId: null,
    deviceId: null,
    accessTokenExpiresAt: null,
    lastAuthAt: null,
  },
  profile: null,
  isBusy: false,
  error: null,
  guidance: {
    action: 'none',
    message: null,
  },
});

type AuthStateListener = (state: AuthSessionViewState) => void;

let authStateListener: AuthStateListener | null = null;
const unsubscribeMock = vi.fn(() => {
  authStateListener = null;
});

const authService = {
  getState: vi.fn(() => createInitialState()),
  subscribe: vi.fn((listener: AuthStateListener) => {
    authStateListener = listener;
    return unsubscribeMock;
  }),
  loginPassword: vi.fn(),
  refreshSession: vi.fn(),
  logout: vi.fn(),
  loadProfile: vi.fn(),
  clearSession: vi.fn(),
};

const authRuntime = {
  service: authService,
};

const getAuthRuntimeMock = vi.fn(() => authRuntime);

vi.mock('renderer/application/runtime/bootstrap/authRuntime', () => ({
  getAuthRuntime: () => getAuthRuntimeMock(),
}));

let latestModel: AuthSessionStateModel | null = null;
const mountedRoots: ReturnType<typeof createRoot>[] = [];

const Probe = () => {
  latestModel = useAuthSessionState();
  return null;
};

const renderProbe = () => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  mountedRoots.push(root);
  act(() => {
    root.render(<Probe />);
  });
  return root;
};

const requireModel = (): AuthSessionStateModel => {
  if (!latestModel) {
    throw new Error('Auth session hook was not mounted.');
  }
  return latestModel;
};

beforeEach(() => {
  vi.clearAllMocks();
  authStateListener = null;
  latestModel = null;
  authService.getState.mockReturnValue(createInitialState());
  authService.loginPassword.mockResolvedValue(createInitialState());
  authService.refreshSession.mockResolvedValue(createInitialState());
  authService.logout.mockResolvedValue(createInitialState());
  authService.loadProfile.mockResolvedValue(createInitialState());
  authService.clearSession.mockResolvedValue(createInitialState());
});

afterEach(() => {
  for (const root of mountedRoots.splice(0)) {
    act(() => {
      root.unmount();
    });
  }
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

describe('useAuthSessionState', () => {
  it('subscribes to service state updates and unsubscribes on unmount', () => {
    const root = renderProbe();

    expect(authService.subscribe).toHaveBeenCalledTimes(1);
    expect(requireModel().state.session.status).toBe('anonymous');

    act(() => {
      authStateListener?.({
        ...createInitialState(),
        session: {
          status: 'authenticated',
          userId: 'user_1',
          sessionId: 'session_1',
          deviceId: 'device_1',
          accessTokenExpiresAt: 1_700_000_000_000,
          lastAuthAt: 1_699_999_000_000,
        },
      });
    });

    expect(requireModel().state.session.status).toBe('authenticated');
    expect(requireModel().state.session.userId).toBe('user_1');

    act(() => {
      root.unmount();
    });
    const mountedIndex = mountedRoots.indexOf(root);
    if (mountedIndex >= 0) {
      mountedRoots.splice(mountedIndex, 1);
    }

    expect(unsubscribeMock).toHaveBeenCalledTimes(1);
  });

  it('forwards auth actions to application auth service methods', async () => {
    renderProbe();

    await act(async () => {
      await requireModel().loginPassword({
        email: 'demo@example.com',
        password: 'pwd',
        deviceId: 'device_1',
      });
      await requireModel().refreshSession();
      await requireModel().logout({ all: true });
      await requireModel().loadProfile();
      await requireModel().clearSession();
    });

    expect(authService.loginPassword).toHaveBeenCalledWith({
      email: 'demo@example.com',
      password: 'pwd',
      deviceId: 'device_1',
    });
    expect(authService.refreshSession).toHaveBeenCalledTimes(1);
    expect(authService.logout).toHaveBeenCalledWith({ all: true });
    expect(authService.loadProfile).toHaveBeenCalledTimes(1);
    expect(authService.clearSession).toHaveBeenCalledTimes(1);
  });
});
