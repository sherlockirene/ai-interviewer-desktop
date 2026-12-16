// Presentational panel for auth session state and auth actions.
import type { AuthSessionStatus } from 'shared/auth/types';
import type { AuthSessionViewState } from
  'renderer/application/domain/auth/AuthSessionService';

import {
  AUTH_SESSION_PANEL_STYLE,
  AUTH_SESSION_PANEL_TEXT,
} from '../text/authSessionPanelText';

type PlanTier = 'free' | 'pro' | 'max';

export type AuthSessionPanelProps = {
  state: AuthSessionViewState;
  onLogin?: () => void;
  onRefresh?: () => void;
  onLogout?: () => void;
  showHeader?: boolean;
  hideAnonymousPrimaryAction?: boolean;
};

const formatEpochTime = (epochMs: number | null): string => {
  if (epochMs === null) {
    return '-';
  }
  return new Date(epochMs).toISOString();
};

const formatBalance = (value: number): string => value.toFixed(2);

const normalizePlanTier = (planId: string): PlanTier => {
  const normalized = planId.toLowerCase();
  if (
    normalized.includes('max') ||
    normalized.includes('enterprise') ||
    normalized.includes('vip')
  ) {
    return 'max';
  }
  if (
    normalized.includes('pro') ||
    normalized.includes('plus') ||
    normalized.includes('team')
  ) {
    return 'pro';
  }
  return 'free';
};

const resolvePrimaryAction = (
  status: AuthSessionStatus,
  handlers: {
    onLogin?: () => void;
    onRefresh?: () => void;
    hideAnonymousPrimaryAction?: boolean;
  }
): { label: string; onClick?: () => void } | null => {
  if (status === 'blocked') {
    return null;
  }
  if (status === 'anonymous' || status === 'expired') {
    if (handlers.hideAnonymousPrimaryAction) {
      return null;
    }
    return {
      label: AUTH_SESSION_PANEL_TEXT.loginButton,
      onClick: handlers.onLogin,
    };
  }
  return {
    label: AUTH_SESSION_PANEL_TEXT.refreshButton,
    onClick: handlers.onRefresh,
  };
};

/**
 * Renders auth session metadata and facade-triggered actions.
 */
export const AuthSessionPanel = ({
  state,
  onLogin,
  onRefresh,
  onLogout,
  showHeader = true,
  hideAnonymousPrimaryAction = false,
}: AuthSessionPanelProps) => {
  const status = state.session.status;
  const stateLabel = AUTH_SESSION_PANEL_TEXT.stateLabels[status];
  const statusClassName = AUTH_SESSION_PANEL_STYLE.statusClassNames[status];
  const primaryAction = resolvePrimaryAction(status, {
    onLogin,
    onRefresh,
    hideAnonymousPrimaryAction,
  });
  const shouldShowLogout = status === 'authenticated' ||
    status === 'refreshing' ||
    status === 'blocked';
  const hasProfile = Boolean(state.profile);
  const profilePlanId = state.profile?.planId ?? 'free';
  const planTier = normalizePlanTier(profilePlanId);
  const planBadgeClass =
    AUTH_SESSION_PANEL_STYLE.planBadgeClassNames[planTier];
  const planBadgeLabel = AUTH_SESSION_PANEL_TEXT.planTierLabels[planTier];
  const guidanceToneClassName = state.guidance.action === 'contact_support'
    ? 'border-[var(--ui-status-error-border)] bg-[var(--ui-status-error-surface)] text-[color:var(--ui-status-error)]'
    : state.guidance.action === 'reauth'
      ? 'border-[var(--ui-status-warning-border)] bg-[var(--ui-status-warning-surface)] text-[color:var(--ui-status-warning)]'
      : 'border-[var(--ui-status-info-border)] bg-[var(--ui-status-info-surface)] text-[color:var(--ui-status-info)]';

  return (
    <section
      className="rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface-input)] p-4"
      data-testid="auth-session-panel"
    >
      {showHeader ? (
        <header className="mb-3 space-y-1">
          <h3 className="text-sm font-semibold text-foreground">
            {AUTH_SESSION_PANEL_TEXT.title}
          </h3>
          <p className="text-xs text-muted-foreground">
            {AUTH_SESSION_PANEL_TEXT.subtitle}
          </p>
        </header>
      ) : null}

      <div className="mb-3 flex items-center justify-between gap-3">
        <span className="text-xs font-medium text-foreground">
          {AUTH_SESSION_PANEL_TEXT.summaryLabel}
        </span>
        <span
          className={`rounded-full border px-2 py-0.5 text-[length:var(--ui-font-size-11px)] font-medium ${statusClassName}`}
        >
          {stateLabel}
        </span>
      </div>

      {hasProfile ? (
        <div className="space-y-3">
          <div className="rounded-lg border border-[var(--ui-border)] bg-[var(--ui-surface-input)] p-3">
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-1">
                <p className="text-[length:var(--ui-font-size-11px)] uppercase tracking-wide text-muted-foreground">
                  {AUTH_SESSION_PANEL_TEXT.emailLabel}
                </p>
                <p className="select-text text-sm font-medium text-foreground">
                  {state.profile?.email}
                </p>
              </div>
              <span
                data-plan-tier={planTier}
                className={`rounded-full border px-2 py-0.5 text-[length:var(--ui-font-size-11px)] font-semibold ${planBadgeClass}`}
              >
                {`${AUTH_SESSION_PANEL_TEXT.planBadgePrefix} ${planBadgeLabel}`}
              </span>
            </div>
            <p className="mt-2 text-[length:var(--ui-font-size-11px)] text-muted-foreground">
              {`${AUTH_SESSION_PANEL_TEXT.planLabel}: ${profilePlanId}`}
            </p>
          </div>

          <div className="rounded-lg border border-[var(--ui-status-info-border)] bg-[var(--ui-status-info-surface)] p-3">
            <p className="text-[length:var(--ui-font-size-11px)] uppercase tracking-wide text-[color:var(--ui-status-info)]">
              {AUTH_SESSION_PANEL_TEXT.balanceHint}
            </p>
            <div className="mt-1 flex items-end gap-2">
              <p className="text-2xl font-semibold leading-none text-[color:var(--ui-status-info)]">
                {formatBalance(state.profile?.balance ?? 0)}
              </p>
              <p className="text-xs text-[color:var(--ui-status-info)]">
                {AUTH_SESSION_PANEL_TEXT.balanceLabel}
              </p>
            </div>
          </div>
        </div>
      ) : status === 'anonymous' || status === 'expired' ? (
        <div className="rounded-lg border border-[var(--ui-border)] bg-[var(--ui-surface-input)] p-3 text-xs text-foreground">
          {AUTH_SESSION_PANEL_TEXT.anonymousHint}
        </div>
      ) : (
        <div className="rounded-lg border border-[var(--ui-border)] bg-[var(--ui-surface-input)] p-3 text-xs text-foreground">
          {AUTH_SESSION_PANEL_TEXT.profileFallback}
        </div>
      )}

      {state.error ? (
        <div className="mt-3 rounded border border-[var(--ui-status-error-border)] bg-[var(--ui-status-error-surface)] p-2 text-xs text-[color:var(--ui-status-error)]">
          {`${AUTH_SESSION_PANEL_TEXT.errorPrefix} ${state.error.code}`}
        </div>
      ) : null}
      {state.guidance.action !== 'none' && state.guidance.message ? (
        <div
          className={`mt-2 rounded border p-2 text-xs ${guidanceToneClassName}`}
        >
          {`${AUTH_SESSION_PANEL_TEXT.nextStepPrefix} ${state.guidance.message}`}
        </div>
      ) : null}

      <details className="mt-3 rounded-lg border border-[var(--ui-border)] bg-[var(--ui-surface-input)] p-2">
        <summary className="cursor-pointer select-text text-xs text-foreground">
          {AUTH_SESSION_PANEL_TEXT.advancedLabel}
        </summary>
        <dl className="mt-2 space-y-1 text-xs text-foreground">
          <div className="flex items-center justify-between gap-3">
            <dt>{AUTH_SESSION_PANEL_TEXT.userLabel}</dt>
            <dd>{state.session.userId ?? '-'}</dd>
          </div>
          <div className="flex items-center justify-between gap-3">
            <dt>{AUTH_SESSION_PANEL_TEXT.sessionLabel}</dt>
            <dd>{state.session.sessionId ?? '-'}</dd>
          </div>
          <div className="flex items-center justify-between gap-3">
            <dt>{AUTH_SESSION_PANEL_TEXT.deviceLabel}</dt>
            <dd>{state.session.deviceId ?? '-'}</dd>
          </div>
          <div className="flex items-center justify-between gap-3">
            <dt>{AUTH_SESSION_PANEL_TEXT.expiresAtLabel}</dt>
            <dd>{formatEpochTime(state.session.accessTokenExpiresAt)}</dd>
          </div>
        </dl>
      </details>

      <div className="mt-3 flex items-center gap-2">
        {primaryAction ? (
          <button
            className="rounded-lg border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] px-3 py-1.5 text-xs text-foreground transition hover:border-[var(--ui-border)] disabled:cursor-not-allowed disabled:opacity-40"
            disabled={state.isBusy}
            onClick={primaryAction.onClick}
            type="button"
          >
            {state.isBusy
              ? AUTH_SESSION_PANEL_TEXT.loadingLabel
              : primaryAction.label}
          </button>
        ) : null}
        {shouldShowLogout ? (
          <button
            className="rounded-lg border border-[var(--ui-border)] px-3 py-1.5 text-xs text-foreground transition hover:border-[var(--ui-border)] disabled:cursor-not-allowed disabled:opacity-40"
            disabled={state.isBusy}
            onClick={onLogout}
            type="button"
          >
            {AUTH_SESSION_PANEL_TEXT.logoutButton}
          </button>
        ) : null}
      </div>
    </section>
  );
};
