import { Eye, EyeOff, Loader2, Lock, X } from 'lucide-react';
// Login form used by Account Session card in anonymous/switch-account states.
import { useCallback, useEffect, useRef, useState } from 'react';
import type { RecentCredential } from 'shared/auth/secureSession';
import { AUTH_SESSION_TOKENS } from '../model/authSessionUiModel';
import { AUTH_SESSION_SETTINGS_TEXT } from '../text/authSessionSettingsText';

export type AuthSessionLoginFormProps = {
  email: string;
  password: string;
  showPassword: boolean;
  rememberAuthSession: boolean;
  isBusy: boolean;
  formError: string | null;
  emailHasError: boolean;
  passwordHasError: boolean;
  showCancelSwitch: boolean;
  recentAccounts: RecentCredential[];
  onSubmit: () => Promise<void>;
  onEmailChange: (value: string) => void;
  onPasswordChange: (value: string) => void;
  onToggleShowPassword: () => void;
  onRememberSessionChange: (value: boolean) => void;
  onCancelSwitch: () => void;
  onSelectRecentAccount: (account: RecentCredential) => void;
  onRemoveRecentAccount: (email: string) => void;
  /** 中文：打开官网注册页；由上层注入外链动作，表单不依赖 Electron API。 */
  onOpenRegistration?: () => void;
};

/**
 * Renders account login form with remember-session and inline error feedback.
 */
export const AuthSessionLoginForm = ({
  email,
  password,
  showPassword,
  rememberAuthSession,
  isBusy,
  formError,
  emailHasError,
  passwordHasError,
  showCancelSwitch,
  recentAccounts,
  onSubmit,
  onEmailChange,
  onPasswordChange,
  onToggleShowPassword,
  onRememberSessionChange,
  onCancelSwitch,
  onSelectRecentAccount,
  onRemoveRecentAccount,
  onOpenRegistration,
}: AuthSessionLoginFormProps) => {
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(-1);
  // 中文：按账号前缀过滤，空输入仍显示历史账号供用户重新选择。
  const normalizedEmail = email.trim().toLowerCase();
  const visibleRecentAccounts = normalizedEmail
    ? recentAccounts.filter(account =>
        account.email.toLowerCase().startsWith(normalizedEmail)
      )
    : recentAccounts;
  // 中文：列表初次出现不预选；只有方向键或鼠标明确定位后才有活动项。
  const activeIndex =
    selectedIndex < 0 || visibleRecentAccounts.length === 0
      ? -1
      : Math.min(selectedIndex, visibleRecentAccounts.length - 1);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const passwordInputRef = useRef<HTMLInputElement>(null);

  const closeDropdown = useCallback(() => {
    setDropdownOpen(false);
    setSelectedIndex(0);
  }, []);

  const openDropdown = useCallback(() => {
    if (visibleRecentAccounts.length > 0) {
      setDropdownOpen(true);
      setSelectedIndex(-1);
    }
  }, [visibleRecentAccounts.length]);

  // Close dropdown on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target as Node)
      ) {
        closeDropdown();
      }
    };
    if (dropdownOpen) {
      document.addEventListener('mousedown', handler);
    }
    return () => document.removeEventListener('mousedown', handler);
  }, [dropdownOpen, closeDropdown]);

  // Keyboard navigation
  const handleEmailKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Tab') {
      closeDropdown();
      if (!e.shiftKey && dropdownOpen) {
        e.preventDefault();
        passwordInputRef.current?.focus();
      }
      return;
    }
    if (visibleRecentAccounts.length === 0) return;
    if (!dropdownOpen) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        openDropdown();
        setSelectedIndex(
          e.key === 'ArrowDown' ? 0 : visibleRecentAccounts.length - 1
        );
        e.preventDefault();
      }
      return;
    }
    switch (e.key) {
      case 'ArrowDown':
        setSelectedIndex(i =>
          i < 0 ? 0 : Math.min(i + 1, visibleRecentAccounts.length - 1)
        );
        e.preventDefault();
        break;
      case 'ArrowUp':
        setSelectedIndex(i =>
          i < 0 ? visibleRecentAccounts.length - 1 : Math.max(i - 1, 0)
        );
        e.preventDefault();
        break;
      case 'Enter':
        if (activeIndex >= 0) {
          handleSelect(visibleRecentAccounts[activeIndex]);
        } else {
          closeDropdown();
          passwordInputRef.current?.focus();
        }
        e.preventDefault();
        break;
      case 'Escape':
        closeDropdown();
        e.preventDefault();
        break;
    }
  };

  const handleSelect = (account: RecentCredential) => {
    onEmailChange(account.email);
    onPasswordChange(account.password ?? '');
    onSelectRecentAccount(account);
    closeDropdown();
    passwordInputRef.current?.focus();
  };

  const formatLastUsed = (ts: number): string => {
    const diff = Date.now() - ts;
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return 'just now';
    if (mins < 60) return `${mins}m ago`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    return `${days}d ago`;
  };
  const showRegistration = !showCancelSwitch && Boolean(onOpenRegistration);

  return (
    <form
      data-auth-login-form
      className="mt-4 space-y-4 border-t border-[var(--ui-border)] pt-4"
      onSubmit={event => {
        event.preventDefault();
        void onSubmit();
      }}
    >
      <div data-auth-login-content className="space-y-4 px-5 pb-5">
        <div
          className={`text-xs font-semibold uppercase tracking-wide ${AUTH_SESSION_TOKENS.textSecondary}`}
        >
          {showCancelSwitch
            ? AUTH_SESSION_SETTINGS_TEXT.actions.switchAccount
            : AUTH_SESSION_SETTINGS_TEXT.loginForm.title}
        </div>

        {/* Email input with dropdown */}
        <div
          className={`relative flex flex-col gap-2 text-xs ${AUTH_SESSION_TOKENS.textSecondary}`}
        >
          <label htmlFor="auth-login-email">
            {AUTH_SESSION_SETTINGS_TEXT.loginForm.emailLabel}
          </label>
          <div className="auth-login-field-width relative">
            <input
              id="auth-login-email"
              className={`ui-field w-full rounded-lg border bg-[var(--ui-surface-input)] px-3 py-2.5 text-sm ${AUTH_SESSION_TOKENS.textPrimary} placeholder:text-[color:var(--ui-text-subtle)] border-[var(--ui-input-border)]`}
              data-testid="auth-login-email-input"
              aria-invalid={emailHasError}
              disabled={isBusy}
              onChange={event => {
                onEmailChange(event.target.value);
                onPasswordChange('');
                setSelectedIndex(-1);
              }}
              onFocus={openDropdown}
              onKeyDown={handleEmailKeyDown}
              placeholder={
                AUTH_SESSION_SETTINGS_TEXT.loginForm.emailPlaceholder
              }
              type="text"
              inputMode="email"
              value={email}
            />
            {/* Dropdown */}
            {dropdownOpen && visibleRecentAccounts.length > 0 && (
              <div
                ref={dropdownRef}
                data-testid="email-dropdown"
                className="absolute z-50 mt-1 w-full overflow-hidden rounded-lg border border-[var(--ui-input-border)] bg-[var(--ui-surface-popover)] shadow-lg shadow-[var(--ui-panel-shadow)]"
                tabIndex={-1}
              >
                {visibleRecentAccounts.map((account, index) => (
                  <div
                    key={account.email}
                    className={`flex w-full items-center text-xs ${index === activeIndex ? 'bg-[var(--ui-selected-surface)]' : ''}`}
                  >
                    {/* 中文：选择和删除是并列原生按钮，互不触发对方动作。 */}
                    <button
                      type="button"
                      data-testid="email-dropdown-item"
                      data-last-used-at={account.lastUsedAt}
                      className="min-w-0 flex-1 cursor-pointer px-3 py-2 text-left transition hover:bg-[var(--ui-neutral-hover)]"
                      onClick={() => handleSelect(account)}
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        {account.password !== null ? (
                          <Lock
                            className="h-3 w-3 shrink-0 text-[color:var(--ui-status-success)]"
                            data-testid="lock-icon"
                          />
                        ) : (
                          <span className="h-3 w-3 shrink-0" />
                        )}
                        <div className="min-w-0">
                          <div className="truncate text-[color:var(--ui-text-primary)]">
                            {account.email}
                          </div>
                          <div className="text-[length:var(--ui-font-size-10px)] text-[color:var(--ui-text-subtle)]">
                            {
                              AUTH_SESSION_SETTINGS_TEXT.loginForm
                                .lastUsedPrefix
                            }{' '}
                            {formatLastUsed(account.lastUsedAt)}
                          </div>
                        </div>
                      </div>
                    </button>
                    <button
                      aria-label={
                        AUTH_SESSION_SETTINGS_TEXT.loginForm.removeAccount
                      }
                      data-testid="email-dropdown-item-remove"
                      className="mr-2 shrink-0 rounded p-1.5 text-[color:var(--ui-text-subtle)] hover:text-[color:var(--ui-status-error)]"
                      onClick={() => {
                        onRemoveRecentAccount(account.email);
                      }}
                      type="button"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Password input */}
        <label
          className={`flex flex-col gap-2 text-xs ${AUTH_SESSION_TOKENS.textSecondary}`}
        >
          <span>{AUTH_SESSION_SETTINGS_TEXT.loginForm.passwordLabel}</span>
          <div
            data-auth-password-row
            className="auth-login-field-width ui-field-shell flex items-center gap-2"
            data-invalid={passwordHasError}
          >
            <input
              className={`w-full rounded-lg border bg-[var(--ui-surface-input)] px-3 py-2.5 text-sm ${AUTH_SESSION_TOKENS.textPrimary} placeholder:text-[color:var(--ui-text-subtle)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ui-action)] ${passwordHasError ? 'border-[var(--ui-status-error)]' : 'border-[var(--ui-input-border)]'}`}
              data-testid="auth-login-password-input"
              ref={passwordInputRef}
              aria-invalid={passwordHasError}
              disabled={isBusy}
              onChange={event => {
                onPasswordChange(event.target.value);
              }}
              placeholder={
                AUTH_SESSION_SETTINGS_TEXT.loginForm.passwordPlaceholder
              }
              type={showPassword ? 'text' : 'password'}
              value={password}
            />
            <button
              aria-label={
                showPassword
                  ? AUTH_SESSION_SETTINGS_TEXT.loginForm.hidePassword
                  : AUTH_SESSION_SETTINGS_TEXT.loginForm.showPassword
              }
              className={`h-[38px] rounded-lg border border-[var(--ui-input-border)] px-3 text-xs ${AUTH_SESSION_TOKENS.textSecondary} transition hover:border-[var(--ui-action)] disabled:opacity-40`}
              disabled={isBusy}
              onClick={onToggleShowPassword}
              type="button"
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
            </button>
          </div>
        </label>

        {/* Remember checkbox */}
        <label
          data-auth-remember-row
          className={`flex items-start gap-2 text-xs ${AUTH_SESSION_TOKENS.textSecondary}`}
        >
          <input
            checked={rememberAuthSession}
            className="mt-0.5 h-3.5 w-3.5 rounded border border-[var(--ui-input-border)] bg-[var(--ui-surface-input)] accent-[var(--ui-action)]"
            data-testid="auth-login-remember-session-input"
            disabled={isBusy}
            onChange={event => {
              onRememberSessionChange(event.target.checked);
            }}
            type="checkbox"
          />
          <span className="space-y-1">
            <span className="block">
              {AUTH_SESSION_SETTINGS_TEXT.loginForm.rememberSessionLabel}
            </span>
            <span
              className={`block text-[length:var(--ui-font-size-11px)] ${AUTH_SESSION_TOKENS.textMuted}`}
            >
              {AUTH_SESSION_SETTINGS_TEXT.loginForm.rememberSessionHint}
            </span>
          </span>
        </label>

        {formError ? (
          <div className="rounded-lg border border-[var(--ui-status-error)] bg-[var(--ui-status-error-surface)] p-2 text-xs text-[color:var(--ui-status-error)]">
            {formError}
          </div>
        ) : null}

        <div
          data-auth-form-actions
          data-mode={
            showCancelSwitch
              ? 'switch-account'
              : showRegistration
                ? 'login-register'
                : 'login'
          }
          className={
            showRegistration
              ? 'grid grid-cols-2 items-center gap-2'
              : 'flex items-center gap-2'
          }
        >
          <button
            className="inline-flex h-10 min-w-[120px] w-full items-center justify-center gap-1 rounded-lg border border-[var(--ui-action)] bg-[var(--ui-action)] px-3 text-xs font-medium text-[color:var(--ui-action-foreground)] transition hover:border-[var(--ui-action-hover)] disabled:cursor-not-allowed disabled:opacity-40"
            data-testid="auth-login-submit-button"
            disabled={isBusy}
            type="submit"
          >
            {isBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            {isBusy
              ? AUTH_SESSION_SETTINGS_TEXT.loginForm.submitBusyLabel
              : AUTH_SESSION_SETTINGS_TEXT.loginForm.submitButton}
          </button>
          {showRegistration && onOpenRegistration ? (
            <button
              className={`inline-flex h-10 min-w-[120px] w-full items-center justify-center rounded-lg border border-[var(--ui-input-border)] px-3 text-xs font-medium ${AUTH_SESSION_TOKENS.textSecondary} transition hover:border-[var(--ui-action)] hover:text-[color:var(--ui-text-primary)] disabled:cursor-not-allowed disabled:opacity-40`}
              data-testid="auth-register-button"
              disabled={isBusy}
              onClick={onOpenRegistration}
              type="button"
            >
              {AUTH_SESSION_SETTINGS_TEXT.loginForm.registerButton}
            </button>
          ) : null}
          {showCancelSwitch ? (
            <button
              className={`rounded-lg border border-[var(--ui-input-border)] px-3 py-2 text-xs ${AUTH_SESSION_TOKENS.textSecondary} transition hover:border-[var(--ui-action)]`}
              onClick={onCancelSwitch}
              type="button"
            >
              {AUTH_SESSION_SETTINGS_TEXT.actions.cancelSwitch}
            </button>
          ) : null}
        </div>
      </div>
    </form>
  );
};
