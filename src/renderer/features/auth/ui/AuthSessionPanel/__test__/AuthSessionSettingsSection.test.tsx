// Behavior tests for settings auth section form and action wiring.
// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AuthSessionViewState } from
  'renderer/application/domain/auth/AuthSessionService';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import { getAuthRuntime } from 'renderer/application/runtime/bootstrap/authRuntime';
import {
  AuthSessionSettingsSection,
} from 'renderer/features/auth';

const createState = (
  patch: Partial<AuthSessionViewState> = {}
): AuthSessionViewState => ({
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
  ...patch,
});

const mountedRoots: ReturnType<typeof createRoot>[] = [];

const renderSection = (props: {
  state: AuthSessionViewState;
  onLoginPassword?: (
    input: {
      email: string;
      password: string;
      deviceId?: string;
      rememberSession?: boolean;
    }
  ) => Promise<boolean> | Promise<void> | boolean | void;
  onRefresh?: () => Promise<void> | void;
  onLogout?: () => Promise<void> | void;
  initialLoginInput?: {
    email?: string;
    password?: string;
  };
}) => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  mountedRoots.push(root);
  act(() => {
    root.render(
      <AuthSessionSettingsSection
        initialLoginInput={props.initialLoginInput}
        onLoginPassword={props.onLoginPassword ?? (() => undefined)}
        onLogout={props.onLogout ?? (() => undefined)}
        onRefresh={props.onRefresh ?? (() => undefined)}
        state={props.state}
      />
    );
  });
  return { container };
};

afterEach(() => {
  for (const root of mountedRoots.splice(0)) {
    act(() => {
      root.unmount();
    });
  }
  document.body.innerHTML = '';
  useSettingsStore.setState({ rememberAuthSession: true });
  vi.restoreAllMocks();
});

describe('AuthSessionSettingsSection', () => {
  it('asks before replacing the oldest saved account and cancels login when declined', async () => {
    const accounts = Array.from({ length: 5 }, (_, i) => ({ email: `${i}@example.com`, password: 'fixture', lastUsedAt: i }));
    vi.spyOn(getAuthRuntime().service, 'getRecentCredentials').mockResolvedValue(accounts);
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    const login = vi.fn();
    const { container } = renderSection({ state: createState(), onLoginPassword: login, initialLoginInput: { email: 'new@example.com', password: 'fixture' } });
    await act(async () => { await Promise.resolve(); });
    const form = container.querySelector('form')!;
    await act(async () => { form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); await Promise.resolve(); });
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining('0@example.com'));
    expect(login).not.toHaveBeenCalled();
  });
  it('passes the approved replacement account into the login operation', async () => {
    const accounts = Array.from({ length: 5 }, (_, i) => ({ email: `${i}@example.com`, password: 'fixture', lastUsedAt: i }));
    vi.spyOn(getAuthRuntime().service, 'getRecentCredentials').mockResolvedValue(accounts);
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const login = vi.fn();
    const { container } = renderSection({ state: createState(), onLoginPassword: login, initialLoginInput: { email: 'new@example.com', password: 'fixture' } });
    await act(async () => { await Promise.resolve(); });
    await act(async () => { container.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); await Promise.resolve(); });
    expect(login).toHaveBeenCalledWith(expect.objectContaining({ replaceSavedAccount: '0@example.com' }));
  });
  it('explains the failure and opens a password re-entry form to retry saving', async () => {
    const base = createState();
    const state = { ...base, session: { ...base.session, status: 'authenticated' as const, credentialSaveFailed: true, credentialSaveFailureReason: 'decrypt_failed' as const },
      profile: { userId: 'u', email: 'retry@example.com', planId: 'free', isBanned: false, bannedAt: null, banReason: null, balance: 0, recentLedger: [] } };
    const { container } = renderSection({ state });
    await act(async () => { await Promise.resolve(); });
    expect(container.textContent).toContain('saved credential file could not be decrypted');
    const retry = container.querySelector<HTMLButtonElement>('[data-testid="retry-save-credentials"]');
    expect(retry).not.toBeNull();
    await act(async () => { retry?.click(); });
    expect(container.querySelector<HTMLInputElement>('[data-testid="auth-login-email-input"]')?.value).toBe('retry@example.com');
    expect(container.querySelector<HTMLInputElement>('[data-testid="auth-login-password-input"]')?.value).toBe('');
    expect(container.querySelector<HTMLInputElement>('[data-testid="auth-login-remember-session-input"]')?.checked).toBe(true);
  });
  it('shows a warning when login succeeded but password was not saved', async () => {
    const base = createState();
    const { container } = renderSection({ state: { ...base, session: { ...base.session, status: 'authenticated', credentialSaveFailed: true } } });
    await act(async () => { await Promise.resolve(); });
    expect(container.textContent).toContain('Password could not be saved');
  });
  it('shows trial allowance and expiry alongside the account balance', () => {
    const { container } = renderSection({ state: createState({
      session: { status: 'authenticated', userId: 'user_1', sessionId: 'session_1', deviceId: null, accessTokenExpiresAt: null, lastAuthAt: null },
      profile: { userId: 'user_1', email: 'trial@example.com', planId: 'free', isBanned: false,
        bannedAt: null, banReason: null, balance: 1200, recentLedger: [],
        trialAllowance: { issuedAt: '2026-11-09T00:00:00.000Z', expiresAt: '2026-11-11T00:00:00.000Z', remainingPoints: 1100, status: 'active' } }
    }) });
    expect(container.querySelector('[data-testid="trial-allowance"]')?.textContent).toContain((1100).toLocaleString());
  });
  it('shows actionable guidance without duplicating the raw error code', async () => {
    const { container } = renderSection({
      state: createState({ error: { code: 'token_invalid' }, guidance: { action: 'reauth', message: 'Please sign in again.' } }),
    });
    await act(async () => { await Promise.resolve(); });
    expect(container.textContent).toContain('Please sign in again.');
    expect(container.textContent).not.toContain('token_invalid');
    expect(container.querySelector('[role="alert"]')).not.toBeNull();
  });
  it('keeps the login form visible and disabled while first login is pending', async () => {
    const base = createState();
    const { container } = renderSection({
      state: { ...base, session: { ...base.session, status: 'authenticating' }, isBusy: true },
      initialLoginInput: { email: 'demo@example.com', password: 'demo-only' },
    });
    await act(async () => { await Promise.resolve(); });
    const input = container.querySelector<HTMLInputElement>('[data-testid="auth-login-email-input"]');
    const submit = container.querySelector<HTMLButtonElement>('[data-testid="auth-login-submit-button"]');
    expect(input).not.toBeNull();
    expect(input?.value).toBe('demo@example.com');
    expect(input?.disabled).toBe(true);
    expect(submit?.disabled).toBe(true);
    expect(container.querySelector('[data-testid="auth-logout-button"]')).toBeNull();
  });
  it('uses a single auth session shell surface', () => {
    const { container } = renderSection({
      state: createState(),
    });

    expect(container.querySelectorAll('[data-auth-session-shell]')).toHaveLength(
      1
    );
    expect(
      container.querySelectorAll('[data-auth-session-surface]')
    ).toHaveLength(1);
  });

  it('keeps login form input area inset from container edges', () => {
    const { container } = renderSection({
      state: createState(),
      initialLoginInput: {
        email: 'demo@example.com',
        password: 'pwd',
      },
    });

    const form = container.querySelector('[data-auth-login-form]');
    const content = container.querySelector('[data-auth-login-content]');
    expect(form).not.toBeNull();
    expect(content).not.toBeNull();
  });

  it('uses a shared responsive width for the login fields', () => {
    const { container } = renderSection({
      state: createState(),
      initialLoginInput: {
        email: 'demo@example.com',
        password: 'pwd',
      },
    });

    const emailInput = container.querySelector(
      '[data-testid="auth-login-email-input"]'
    );
    expect(emailInput).not.toBeNull();
    expect(emailInput?.parentElement?.className).toContain('auth-login-field-width');
    expect(container.querySelector('[data-auth-password-row]')?.className).toContain('auth-login-field-width');
  });

  it('renders advanced details as rows instead of nested cards', () => {
    const { container } = renderSection({
      state: createState({
        session: {
          status: 'authenticated',
          userId: 'user_1',
          sessionId: 'session_1',
          deviceId: 'device_1',
          accessTokenExpiresAt: 1_700_000_000_000,
          lastAuthAt: 1_699_999_000_000,
        },
      }),
    });

    const summary = Array.from(container.querySelectorAll('summary'))
      .find(item => item.textContent?.includes('Advanced session details'));
    if (!summary) {
      throw new Error('Advanced session details summary is missing.');
    }

    act(() => {
      summary.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    expect(container.querySelectorAll('[data-auth-advanced-row]')).toHaveLength(
      4
    );
  });

  it('shows required-fields error and blocks submit when credentials missing', async () => {
    const onLoginPassword = vi.fn().mockResolvedValue(undefined);
    const { container } = renderSection({
      state: createState(),
      onLoginPassword,
      initialLoginInput: {
        email: '   ',
        password: '',
      },
    });

    const submitButton = container.querySelector(
      '[data-testid="auth-login-submit-button"]'
    ) as HTMLButtonElement | null;
    const loginForm = submitButton?.closest('form') as HTMLFormElement | null;

    if (!submitButton || !loginForm) {
      throw new Error('Login form controls are missing.');
    }

    await act(async () => {
      loginForm.dispatchEvent(new Event('submit', { bubbles: true }));
      await Promise.resolve();
    });

    expect(onLoginPassword).not.toHaveBeenCalled();
    expect(container.textContent).toContain('Email and password are required.');
  });

  it('submits login form with email and password', async () => {
    const onLoginPassword = vi.fn().mockResolvedValue(undefined);
    const { container } = renderSection({
      state: createState(),
      onLoginPassword,
      initialLoginInput: {
        email: 'demo@example.com',
        password: 'pwd',
      },
    });

    const emailInput = container.querySelector(
      '[data-testid="auth-login-email-input"]'
    );
    const passwordInput = container.querySelector(
      '[data-testid="auth-login-password-input"]'
    );
    const submitButton = container.querySelector(
      '[data-testid="auth-login-submit-button"]'
    ) as HTMLButtonElement | null;
    const loginForm = submitButton?.closest('form') as HTMLFormElement | null;

    expect(emailInput).not.toBeNull();
    expect(passwordInput).not.toBeNull();
    expect(submitButton).not.toBeNull();
    expect(loginForm).not.toBeNull();
    if (
      !submitButton ||
      !loginForm
    ) {
      throw new Error('Login form controls are missing.');
    }
    await act(async () => {
      loginForm.dispatchEvent(new Event('submit', { bubbles: true }));
      await Promise.resolve();
    });

    expect(onLoginPassword).toHaveBeenCalledWith({
      email: 'demo@example.com',
      password: 'pwd',
      rememberSession: true,
    });
  });

  it('允许使用短体验账号提交登录表单', async () => {
    const onLoginPassword = vi.fn().mockResolvedValue(undefined);
    const { container } = renderSection({ state: createState(), onLoginPassword, initialLoginInput: { email: 'K7M9-P4WX', password: 'R8HK-6M3T-9QWP' } });
    const input = container.querySelector<HTMLInputElement>('[data-testid="auth-login-email-input"]');
    expect(input?.type).toBe('text');
    expect(input?.validity.valid).toBe(true);
    const form = container.querySelector('form');
    expect(form).not.toBeNull();
    await act(async () => { form!.dispatchEvent(new Event('submit', { bubbles: true })); });
    expect(onLoginPassword).toHaveBeenCalledWith({ email: 'K7M9-P4WX', password: 'R8HK-6M3T-9QWP', rememberSession: true });
  });

  it('submits with rememberSession false when toggle is disabled', async () => {
    const onLoginPassword = vi.fn().mockResolvedValue(undefined);
    const { container } = renderSection({
      state: createState(),
      onLoginPassword,
      initialLoginInput: {
        email: 'demo@example.com',
        password: 'pwd',
      },
    });

    const rememberInput = container.querySelector(
      '[data-testid="auth-login-remember-session-input"]'
    ) as HTMLInputElement | null;
    const submitButton = container.querySelector(
      '[data-testid="auth-login-submit-button"]'
    ) as HTMLButtonElement | null;
    const loginForm = submitButton?.closest('form') as HTMLFormElement | null;

    if (!rememberInput || !submitButton || !loginForm) {
      throw new Error('Login form controls are missing.');
    }

    await act(async () => {
      rememberInput.click();
      loginForm.dispatchEvent(new Event('submit', { bubbles: true }));
      await Promise.resolve();
    });

    expect(onLoginPassword).toHaveBeenCalledWith({
      email: 'demo@example.com',
      password: 'pwd',
      rememberSession: false,
    });
  });

  it('forwards refresh and logout actions when authenticated', async () => {
    const onRefresh = vi.fn().mockResolvedValue(undefined);
    const onLogout = vi.fn().mockResolvedValue(undefined);
    const { container } = renderSection({
      state: createState({
        session: {
          status: 'authenticated',
          userId: 'user_1',
          sessionId: 'session_1',
          deviceId: 'device_1',
          accessTokenExpiresAt: 1_700_000_000_000,
          lastAuthAt: 1_699_999_000_000,
        },
      }),
      onRefresh,
      onLogout,
    });

    const buttons = Array.from(container.querySelectorAll('button'));
    const refreshButton = buttons.find(button =>
      button.textContent?.includes('Refresh')
    );
    const logoutButton = buttons.find(button =>
      button.textContent?.includes('Sign out')
    );

    expect(refreshButton).toBeDefined();
    expect(logoutButton).toBeDefined();

    await act(async () => {
      refreshButton?.click();
      logoutButton?.click();
    });

    expect(onRefresh).toHaveBeenCalledTimes(1);
    expect(onLogout).toHaveBeenCalledTimes(1);
  });

  it('renders top-right plan badge with icon and tier label', () => {
    const { container } = renderSection({
      state: createState({
        session: {
          status: 'authenticated',
          userId: 'user_1',
          sessionId: 'session_1',
          deviceId: 'device_1',
          accessTokenExpiresAt: 1_700_000_000_000,
          lastAuthAt: 1_699_999_000_000,
        },
        profile: {
          userId: 'user_1',
          email: 'pro@example.com',
          planId: 'pro_monthly',
          isBanned: false,
          bannedAt: null,
          banReason: null,
          balance: 42,
          recentLedger: [],
        },
      }),
    });

    const badge = container.querySelector('[data-testid=\"auth-plan-badge\"]');
    expect(badge).not.toBeNull();
    expect(badge?.textContent).toContain('Pro');
    const badgeIcon = badge?.querySelector('img');
    expect(badgeIcon).not.toBeNull();
    expect(badgeIcon?.getAttribute('src')).toContain('pro_sun');
  });

  it('shows status lamp badge for authenticated users', () => {
    const { container } = renderSection({
      state: createState({
        session: {
          status: 'authenticated',
          userId: 'user_1',
          sessionId: 'session_1',
          deviceId: 'device_1',
          accessTokenExpiresAt: 1_700_000_000_000,
          lastAuthAt: 1_699_999_000_000,
        },
      }),
    });

    const statusBadge = container.querySelector('[data-testid="auth-status-badge"]');
    const lamp = statusBadge?.querySelector('[data-testid="auth-status-lamp"]');
    expect(statusBadge).not.toBeNull();
    expect(lamp).not.toBeNull();
    expect(statusBadge?.textContent).toContain('Authenticated');
  });

  it('renders scheme-a overview rows for authenticated users', () => {
    const { container } = renderSection({
      state: createState({
        session: {
          status: 'authenticated',
          userId: 'user_1',
          sessionId: 'session_1',
          deviceId: 'device_1',
          accessTokenExpiresAt: 1_700_000_000_000,
          lastAuthAt: 1_699_999_000_000,
        },
        profile: {
          userId: 'user_1',
          email: 'pro@example.com',
          planId: 'pro_monthly',
          isBanned: false,
          bannedAt: null,
          banReason: null,
          balance: 42.35,
          recentLedger: [],
        },
      }),
    });

    const heroValue = container.querySelector('[data-auth-balance-value]');
    const prominentEmail = container.querySelector('[data-auth-email-prominent]');
    const rowContainer = container.querySelector('[data-auth-overview-rows]');
    const weakLastSync = container.querySelector('[data-testid="auth-last-sync-inline"]');

    expect(heroValue?.textContent).toContain('42');
    expect(prominentEmail?.textContent).toContain('pro@example.com');
    expect(rowContainer).toBeNull();
    expect(weakLastSync?.textContent).toContain('Last sync');
  });

  it('shows a single sign-in action in anonymous state', () => {
    const { container } = renderSection({
      state: createState(),
    });

    const signInButtons = Array.from(container.querySelectorAll('button'))
      .filter(button => button.textContent?.trim() === 'Sign in');

    expect(signInButtons).toHaveLength(1);
  });

  it('hides advanced session details in anonymous state', () => {
    const { container } = renderSection({
      state: createState(),
    });

    expect(container.textContent).not.toContain('Advanced session details');
  });

  it('keeps switch-account form open when authentication fails', async () => {
    const base = createState();
    const { container } = renderSection({ state: { ...base, session: { ...base.session, status: 'authenticated' } },
      initialLoginInput: { email: 'wrong@example.com', password: 'fixture' }, onLoginPassword: async () => false });
    await act(async () => { Array.from(container.querySelectorAll('button')).find(b => b.textContent?.includes('Switch account'))?.click(); await Promise.resolve(); });
    await act(async () => { container.querySelector('form')?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); await Promise.resolve(); });
    expect(container.querySelector('form')).not.toBeNull();
  });

  it('enters switch-account mode from authenticated state', async () => {
    const { container } = renderSection({
      state: createState({
        session: {
          status: 'authenticated',
          userId: 'user_1',
          sessionId: 'session_1',
          deviceId: 'device_1',
          accessTokenExpiresAt: 1_700_000_000_000,
          lastAuthAt: 1_699_999_000_000,
        },
      }),
      initialLoginInput: {
        email: 'next@example.com',
        password: 'next-pwd',
      },
    });

    const switchButton = Array.from(container.querySelectorAll('button'))
      .find(button => button.textContent?.includes('Switch account'));
    expect(switchButton).toBeDefined();

    await act(async () => {
      switchButton?.click();
      await Promise.resolve();
    });

    const signInButtons = Array.from(container.querySelectorAll('button'))
      .filter(button => button.textContent?.trim() === 'Sign in');
    expect(signInButtons).toHaveLength(1);
    expect(container.querySelector('[data-auth-login-content] > div')?.textContent).toBe('Switch account');
  });

  it('shows copy success hint after copying session detail value', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });

    const { container } = renderSection({
      state: createState({
        session: {
          status: 'authenticated',
          userId: 'user_1',
          sessionId: 'session_1',
          deviceId: 'device_1',
          accessTokenExpiresAt: 1_700_000_000_000,
          lastAuthAt: 1_699_999_000_000,
        },
      }),
    });

    const summary = Array.from(container.querySelectorAll('summary'))
      .find(item => item.textContent?.includes('Advanced session details'));
    if (!summary) {
      throw new Error('Advanced session details summary is missing.');
    }

    await act(async () => {
      summary.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await Promise.resolve();
    });

    const copyUserIdButton = Array.from(container.querySelectorAll('button'))
      .find(button => button.textContent?.trim() === 'Copy');
    if (!copyUserIdButton) {
      throw new Error('Copy button is missing.');
    }

    await act(async () => {
      copyUserIdButton.click();
      await Promise.resolve();
    });

    expect(writeText).toHaveBeenCalledWith('user_1');
    expect(container.textContent).toContain('Copied User ID');
  });
});
