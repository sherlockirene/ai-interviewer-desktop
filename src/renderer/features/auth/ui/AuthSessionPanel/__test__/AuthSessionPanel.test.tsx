// Unit tests for AuthSessionPanel state rendering.
import { describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';

import type { AuthSessionViewState } from
  'renderer/application/domain/auth/AuthSessionService';
import { AuthSessionPanel } from '../ui/AuthSessionPanel';

const createState = (
  patch: Partial<AuthSessionViewState> = {}
): AuthSessionViewState => ({
  session: {
    status: 'authenticated',
    userId: 'user_demo_01',
    sessionId: 'session_demo_01',
    deviceId: 'device_demo_01',
    accessTokenExpiresAt: 1_700_000_000_000,
    lastAuthAt: 1_699_999_000_000,
  },
  profile: {
    userId: 'user_demo_01',
    email: 'demo@example.com',
    planId: 'pro_monthly',
    isBanned: false,
    bannedAt: null,
    banReason: null,
    balance: 10,
    recentLedger: [],
  },
  isBusy: false,
  error: null,
  guidance: {
    action: 'none',
    message: null,
  },
  ...patch,
});

describe('AuthSessionPanel', () => {
  it('renders authenticated state details', () => {
    const html = renderToString(
      <AuthSessionPanel state={createState()} />
    );

    expect(/Account Session|账号会话/.test(html)).toBe(true);
    expect(/Authenticated|已登录/.test(html)).toBe(true);
    expect(/Email|邮箱/.test(html)).toBe(true);
    expect(html).toContain('demo@example.com');
    expect(/Plan|套餐/.test(html)).toBe(true);
    expect(html).toContain('pro_monthly');
    expect(/Balance|余额/.test(html)).toBe(true);
    expect(html).toContain('10.00');
    expect(/Sign out|退出登录/.test(html)).toBe(true);
  });

  it('renders processing state with loading label', () => {
    const html = renderToString(
      <AuthSessionPanel
        state={createState({
          session: {
            ...createState().session,
            status: 'refreshing',
          },
          isBusy: true,
        })}
      />
    );

    expect(/Refreshing|刷新中/.test(html)).toBe(true);
    expect(/Processing\.\.\.|处理中\.\.\./.test(html)).toBe(true);
  });

  it('renders error state with code and blocked label', () => {
    const html = renderToString(
      <AuthSessionPanel
        state={createState({
          session: {
            ...createState().session,
            status: 'blocked',
          },
          error: {
            code: 'user_banned',
          },
          guidance: {
            action: 'contact_support',
            message: 'This account or device is blocked. Contact support.',
          },
        })}
      />
    );

    expect(/Blocked|已阻止/.test(html)).toBe(true);
    expect(/Error: user_banned|错误: user_banned/.test(html)).toBe(true);
    expect(
      html.includes('Next step: This account or device is blocked. Contact support.') ||
        html.includes('下一步: This account or device is blocked. Contact support.')
    ).toBe(true);
    expect(!/Refresh|刷新/.test(html)).toBe(true);
  });

  it('renders re-login guidance for invalid session errors', () => {
    const html = renderToString(
      <AuthSessionPanel
        state={createState({
          session: {
            status: 'anonymous',
            userId: null,
            sessionId: null,
            deviceId: null,
            accessTokenExpiresAt: null,
            lastAuthAt: null,
          },
          error: {
            code: 'session_revoked',
          },
          guidance: {
            action: 'reauth',
            message: 'Session is no longer valid. Please sign in again.',
          },
        })}
      />
    );

    expect(/Error: session_revoked|错误: session_revoked/.test(html)).toBe(true);
    expect(
      html.includes('Next step: Session is no longer valid. Please sign in again.') ||
        html.includes('下一步: Session is no longer valid. Please sign in again.')
    ).toBe(true);
  });
});
