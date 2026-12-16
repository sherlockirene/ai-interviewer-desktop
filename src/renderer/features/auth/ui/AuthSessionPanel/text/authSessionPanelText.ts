// UI copy constants for the auth session panel component.
import { createI18nTextProxy } from 'i18n/proxyText';
import type { AuthSessionStatus } from 'shared/auth/types';

const AUTH_SESSION_PANEL_TEXT_FALLBACK = {
  title: 'Account Session',
  subtitle: 'Secure desktop session synchronized with backend auth.',
  summaryLabel: 'Session',
  emailLabel: 'Email',
  planLabel: 'Plan',
  balanceLabel: 'Wallet Balance',
  balanceHint: 'Available credits',
  anonymousHint: 'Sign in to sync session and wallet data.',
  profileFallback: 'Profile not loaded yet.',
  advancedLabel: 'Advanced session details',
  userLabel: 'User ID',
  sessionLabel: 'Session ID',
  deviceLabel: 'Device ID',
  expiresAtLabel: 'Access Token Expires',
  statusLabel: 'Status',
  loginButton: 'Sign in',
  refreshButton: 'Refresh',
  logoutButton: 'Sign out',
  loadingLabel: 'Processing...',
  errorPrefix: 'Error:',
  nextStepPrefix: 'Next step:',
  planBadgePrefix: 'Plan',
  planTierLabels: {
    free: 'Free',
    pro: 'Pro',
    max: 'Max',
  },
  stateLabels: {
    anonymous: 'Anonymous',
    authenticating: 'Authenticating',
    authenticated: 'Authenticated',
    refreshing: 'Refreshing',
    expired: 'Expired',
    blocked: 'Blocked',
  } as Record<AuthSessionStatus, string>,
} as const;

export const AUTH_SESSION_PANEL_TEXT = createI18nTextProxy(
  'auth',
  'session.panel',
  AUTH_SESSION_PANEL_TEXT_FALLBACK
);

export const AUTH_SESSION_PANEL_STYLE = {
  planBadgeClassNames: {
    free: 'border-[var(--ui-plan-border)] bg-[var(--ui-plan-surface)] text-[color:var(--ui-plan-tone)]',
    pro: 'border-[var(--ui-plan-border)] bg-[var(--ui-plan-surface)] text-[color:var(--ui-plan-tone)]',
    max: 'border-[var(--ui-plan-border)] bg-[var(--ui-plan-surface)] text-[color:var(--ui-plan-tone)]',
  },
  statusClassNames: {
    anonymous: 'border-[var(--ui-border)] bg-[var(--ui-surface-raised)] text-foreground',
    authenticating: 'border-[var(--ui-status-warning-border)] bg-[var(--ui-status-warning-surface)] text-[color:var(--ui-status-warning)]',
    authenticated: 'border-[var(--ui-status-success-border)] bg-[var(--ui-status-success-surface)] text-[color:var(--ui-status-success)]',
    refreshing: 'border-[var(--ui-status-info-border)] bg-[var(--ui-status-info-surface)] text-[color:var(--ui-status-info)]',
    expired: 'border-[var(--ui-status-warning-border)] bg-[var(--ui-status-warning-surface)] text-[color:var(--ui-status-warning)]',
    blocked: 'border-[var(--ui-status-error-border)] bg-[var(--ui-status-error-surface)] text-[color:var(--ui-status-error)]',
  } satisfies Record<AuthSessionStatus, string>,
} as const;
