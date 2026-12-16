// Auth settings section UI for session login/refresh/logout controls.
import { useEffect, useMemo, useState } from 'react';

import type { AuthSessionViewState } from 'renderer/application/domain/auth/AuthSessionService';
import { getAuthRuntime } from 'renderer/application/runtime/bootstrap/authRuntime';
import { useAuthSectionForm } from 'renderer/features/auth/ui/AuthSessionPanel/hooks/useAuthSectionForm';
import { useCopyFeedback } from 'renderer/features/auth/ui/AuthSessionPanel/hooks/useCopyFeedback';
import {
  AUTH_SESSION_TOKENS,
  GUIDANCE_CLASS_NAMES,
  STATUS_IDENTITY_CLASS_NAMES,
  TIER_FRAME_STYLE,
  formatAccountDisplay,
  formatLastSync,
  resolveGuidanceTone,
  resolvePlanTier,
  shouldShowLoginForm,
} from 'renderer/features/auth/ui/AuthSessionPanel/model/authSessionUiModel';
import {
  AUTH_SESSION_SETTINGS_TEXT,
  formatReplaceAccountPrompt,
} from 'renderer/features/auth/ui/AuthSessionPanel/text/authSessionSettingsText';
import { AuthSessionAdvancedDetails } from 'renderer/features/auth/ui/AuthSessionPanel/ui/AuthSessionAdvancedDetails';
import { AuthSessionFormBody } from 'renderer/features/auth/ui/AuthSessionPanel/ui/AuthSessionFormBody';
import { AuthSessionPlanBadge } from 'renderer/features/auth/ui/AuthSessionPanel/ui/AuthSessionPlanBadge';
import { AuthSessionStatus } from 'renderer/features/auth/ui/AuthSessionPanel/ui/AuthSessionStatus';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import type { RecentCredential } from 'shared/auth/secureSession';
import type { AuthLoginInput } from 'shared/auth/types';
import { AuthSessionBalance } from './AuthSessionPanel/ui/AuthSessionBalance';
import { CredentialSaveWarning } from './AuthSessionPanel/ui/CredentialSaveWarning';

export type AuthSessionSettingsSectionProps = {
  /** 中文：菜单仅改变展示，登录表单和账户动作仍共用同一实现。 */
  presentation?: 'section' | 'menu';
  /** 中文：菜单的设置导航动作，不更改认证状态。 */
  onOpenSettings?: () => void;
  /** 中文：打开官网注册页；由应用层提供默认浏览器外链动作。 */
  onOpenRegistration?: () => void;
  state: AuthSessionViewState;
  onLoginPassword: (
    input: AuthLoginInput
  ) => Promise<boolean> | Promise<void> | boolean | void;
  onRefresh: () => Promise<void> | void;
  onLogout: () => Promise<void> | void;
  initialLoginInput?: {
    email?: string;
    password?: string;
  };
};

export const AuthSessionSettingsSection = ({
  state,
  onLoginPassword,
  onRefresh,
  onLogout,
  initialLoginInput,
  presentation = 'section',
  onOpenSettings,
  onOpenRegistration,
}: AuthSessionSettingsSectionProps) => {
  const {
    email,
    password,
    showPassword,
    switchAccountMode,
    formError,
    setEmail,
    setPassword,
    setShowPassword,
    setSwitchAccountMode,
    setFormError,
    validateCredentials,
  } = useAuthSectionForm(initialLoginInput);
  const { copyNotice, copyValue } = useCopyFeedback();
  const rememberAuthSession = useSettingsStore(
    settings => settings.rememberAuthSession
  );
  const setRememberAuthSession = useSettingsStore(
    settings => settings.setRememberAuthSession
  );

  // Recent accounts for dropdown
  const [recentAccounts, setRecentAccounts] = useState<RecentCredential[]>([]);

  useEffect(() => {
    let active = true;
    void getAuthRuntime()
      .service.getRecentCredentials()
      .then(accounts => {
        if (active) setRecentAccounts(accounts);
      });
    return () => {
      active = false;
    };
  }, [state.session.status, switchAccountMode]);

  const handleSelectRecent = (account: RecentCredential) => {
    setEmail(account.email);
    setPassword(account.password ?? '');
  };

  const handleRemoveRecent = async (emailToRemove: string) => {
    try {
      const api = window.App?.auth;
      if (!api?.removeRecentCredential) throw new Error('Unavailable');
      await api.removeRecentCredential(emailToRemove);
      setRecentAccounts(current =>
        current.filter(a => a.email !== emailToRemove)
      );
      if (email === emailToRemove) {
        setEmail('');
        setPassword('');
      }
      window.dispatchEvent(new Event('auth-saved-accounts-changed'));
    } catch {
      setFormError(AUTH_SESSION_SETTINGS_TEXT.loginForm.removeFailed);
    }
  };

  const status = state.session.status;
  const hasProfile = Boolean(state.profile);
  const planTier = resolvePlanTier(state);
  const showLogin = shouldShowLoginForm(status, switchAccountMode);
  const statusLabel = state.isBusy
    ? AUTH_SESSION_SETTINGS_TEXT.loadingStatusLabel
    : AUTH_SESSION_SETTINGS_TEXT.statusLabels[status];
  const statusClassName = STATUS_IDENTITY_CLASS_NAMES[status];
  const guidanceTone = resolveGuidanceTone(state.guidance.action);
  // 中文：已有可操作说明时只展示该说明，避免把错误码重复堆在用户面前。
  const showGuidance =
    state.guidance.action !== 'none' && Boolean(state.guidance.message);
  const lastSyncLabel = useMemo(
    () => formatLastSync(state.session.lastAuthAt),
    [state.session.lastAuthAt]
  );
  const frameStyle = TIER_FRAME_STYLE[planTier];
  const shouldShowAdvanced =
    status === 'authenticated' ||
    status === 'refreshing' ||
    status === 'blocked';
  const summarySubtitle = hasProfile
    ? state.profile?.email
      ? formatAccountDisplay(state.profile.email)
      : AUTH_SESSION_SETTINGS_TEXT.profileSummaryFallback
    : AUTH_SESSION_SETTINGS_TEXT.headerSummaryAnonymous;
  const emailHasError = Boolean(formError) && email.trim().length === 0;
  const passwordHasError = Boolean(formError) && password.length === 0;
  const runLogin = async (): Promise<void> => {
    const validated = validateCredentials();
    if (!validated.ok) {
      return;
    }
    const recent = await getAuthRuntime().service.getRecentCredentials();
    let replaceSavedAccount: string | undefined;
    if (
      recent.length >= 5 &&
      !recent.some(account => account.email === validated.email)
    ) {
      const oldest = [...recent].sort((a, b) => a.lastUsedAt - b.lastUsedAt)[0];
      if (!window.confirm(formatReplaceAccountPrompt(oldest.email))) return;
      replaceSavedAccount = oldest.email;
    }
    const success = await onLoginPassword({
      email: validated.email,
      password: validated.password,
      rememberSession: rememberAuthSession,
      ...(replaceSavedAccount ? { replaceSavedAccount } : {}),
    });
    setRecentAccounts(await getAuthRuntime().service.getRecentCredentials());
    if (success !== false) setSwitchAccountMode(false);
  };

  return (
    <section className="space-y-3" data-testid="auth-session-settings-section">
      <div>
        <h2 className={AUTH_SESSION_TOKENS.sectionTitle}>
          {AUTH_SESSION_SETTINGS_TEXT.heading}
        </h2>
        <p className={AUTH_SESSION_TOKENS.sectionDescription}>
          {AUTH_SESSION_SETTINGS_TEXT.description}
        </p>
      </div>

      <div
        data-auth-session-shell
        data-auth-session-surface
        className={[
          frameStyle.outer,
          frameStyle.inner,
          AUTH_SESSION_TOKENS.cardSurface,
          'px-5 pt-5 pb-1 relative isolate overflow-hidden',
        ].join(' ')}
      >
        {presentation !== 'menu' ? (
          <header className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-2">
                <h3
                  className={`text-sm font-semibold ${AUTH_SESSION_TOKENS.textPrimary}`}
                >
                  {AUTH_SESSION_SETTINGS_TEXT.heading}
                </h3>
                <AuthSessionStatus
                  isBusy={state.isBusy}
                  statusLabel={statusLabel}
                  statusClassName={statusClassName}
                />
              </div>
              <p
                data-auth-email-prominent
                className={[
                  'inline-flex h-6 max-w-full items-center gap-1 rounded-md',
                  'bg-[var(--ui-surface-input)] px-2 font-mono text-[length:var(--ui-font-size-12px)] font-medium',
                  AUTH_SESSION_TOKENS.textSecondary,
                ].join(' ')}
              >
                <span className="h-1.5 w-1.5 rounded-full bg-current" />
                {summarySubtitle}
              </p>
            </div>
            <div className="flex items-start">
              {hasProfile ? <AuthSessionPlanBadge tier={planTier} /> : null}
            </div>
          </header>
        ) : null}

        {state.session.credentialSaveFailed ? (
          <CredentialSaveWarning
            reason={state.session.credentialSaveFailureReason}
            showRetry={status === 'authenticated' && !switchAccountMode}
            onRetry={() => {
              if (state.profile?.email) setEmail(state.profile.email);
              setPassword('');
              setRememberAuthSession(true);
              setFormError(null);
              setSwitchAccountMode(true);
            }}
          />
        ) : null}
        {state.error && !showGuidance ? (
          <div
            data-auth-session-feedback
            role="alert"
            className="mt-4 rounded-xl border border-[var(--ui-status-error-border)] bg-[var(--ui-status-error-surface)] p-2 text-xs text-[color:var(--ui-status-error)]"
          >
            {`${AUTH_SESSION_SETTINGS_TEXT.errorPrefix}: ${state.error.code}`}
          </div>
        ) : null}
        {showGuidance ? (
          <div
            role="alert"
            data-auth-session-feedback
            className={`mt-3 rounded-xl border p-2 text-xs ${GUIDANCE_CLASS_NAMES[guidanceTone]}`}
          >
            {`${AUTH_SESSION_SETTINGS_TEXT.guidancePrefix}: ${state.guidance.message}`}
          </div>
        ) : null}

        {hasProfile && !(presentation === 'menu' && showLogin) ? (
          <AuthSessionBalance
            balance={state.profile?.balance ?? 0}
            trialAllowance={state.profile?.trialAllowance}
            isBusy={state.isBusy}
            lastAuthAt={state.session.lastAuthAt}
            menu={presentation === 'menu'}
            onRefresh={onRefresh}
          />
        ) : null}

        <AuthSessionFormBody
          menu={presentation === 'menu'}
          onOpenSettings={onOpenSettings}
          onOpenRegistration={onOpenRegistration}
          showLogin={showLogin}
          status={status}
          switchAccountMode={switchAccountMode}
          email={email}
          password={password}
          showPassword={showPassword}
          rememberAuthSession={rememberAuthSession}
          formError={formError}
          emailHasError={emailHasError}
          passwordHasError={passwordHasError}
          isBusy={state.isBusy}
          lastSyncLabel={lastSyncLabel}
          recentAccounts={recentAccounts}
          setEmail={setEmail}
          setPassword={setPassword}
          setShowPassword={setShowPassword}
          setSwitchAccountMode={setSwitchAccountMode}
          setFormError={setFormError}
          setRememberAuthSession={setRememberAuthSession}
          runLogin={runLogin}
          onRefresh={onRefresh}
          onLogout={onLogout}
          onSelectRecentAccount={handleSelectRecent}
          onRemoveRecentAccount={handleRemoveRecent}
        />

        {shouldShowAdvanced && presentation !== 'menu' ? (
          <AuthSessionAdvancedDetails
            copyNotice={copyNotice}
            onCopyValue={copyValue}
            state={state}
          />
        ) : null}
      </div>
    </section>
  );
};
