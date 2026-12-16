// Action button group for authenticated session controls.
import { Loader2, LogOut, SendToBack, Settings } from 'lucide-react';
import { AUTH_SESSION_SETTINGS_TEXT } from '../text/authSessionSettingsText';

type AuthSessionFieldListProps = {
  /** 中文：快速账户菜单布局，不改变业务动作。 */
  menu?: boolean;
  /** 中文：设置导航由容器提供。 */
  onOpenSettings?: () => void;
  isBusy: boolean;
  lastSyncLabel: string;
  onRefresh: () => Promise<void> | void;
  onLogout: () => Promise<void> | void;
  onSwitchAccount: () => void;
};

export const AuthSessionFieldList = ({
  menu,
  onOpenSettings,
  isBusy,
  lastSyncLabel,
  onRefresh,
  onLogout,
  onSwitchAccount,
}: AuthSessionFieldListProps) => {
  if (menu) {
    return (
      <div data-testid="account-entry-actions">
        {onOpenSettings ? (
          <button
            type="button"
            data-testid="account-entry-settings"
            onClick={onOpenSettings}
          >
            <Settings size={16} aria-hidden="true" />
            {AUTH_SESSION_SETTINGS_TEXT.entry.settings}
          </button>
        ) : null}
        <button
          type="button"
          data-testid="auth-switch-account-button"
          disabled={isBusy}
          onClick={onSwitchAccount}
        >
          <SendToBack size={16} aria-hidden="true" />
          {AUTH_SESSION_SETTINGS_TEXT.actions.switchAccount}
        </button>
        <button
          type="button"
          data-testid="auth-logout-button"
          disabled={isBusy}
          onClick={() => {
            void onLogout();
          }}
        >
          <LogOut size={16} aria-hidden="true" />
          {AUTH_SESSION_SETTINGS_TEXT.actions.logout}
        </button>
      </div>
    );
  }
  return (
    <div className="mt-3 flex flex-wrap items-center gap-2 border-[var(--ui-border)] pt-3">
      <button
        className="inline-flex h-8 items-center gap-1 rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-input)] px-3 text-xs text-foreground transition hover:border-[var(--ui-border)] disabled:cursor-not-allowed disabled:opacity-40"
        disabled={isBusy}
        onClick={() => {
          void onRefresh();
        }}
        type="button"
      >
        {isBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
        {AUTH_SESSION_SETTINGS_TEXT.actions.refresh}
      </button>
      <button
        data-testid="auth-logout-button"
        className="h-8 rounded-md border border-[var(--ui-border)] px-3 text-xs text-[color:var(--ui-status-error)] transition hover:border-[var(--ui-status-error-border)] hover:text-[color:var(--ui-status-error)] disabled:cursor-not-allowed disabled:opacity-40"
        disabled={isBusy}
        onClick={() => {
          void onLogout();
        }}
        type="button"
      >
        {AUTH_SESSION_SETTINGS_TEXT.actions.logout}
      </button>
      <span
        data-testid="auth-last-sync-inline"
        className="text-[length:var(--ui-font-size-10px)] text-muted-foreground"
      >
        {`${AUTH_SESSION_SETTINGS_TEXT.lastSyncPrefix} ${lastSyncLabel}`}
      </span>
      <button
        data-testid="auth-switch-account-button"
        className="ml-auto inline-flex h-8 items-center gap-1 rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-input)] px-2 text-xs text-foreground transition hover:border-[var(--ui-border)] hover:text-foreground"
        onClick={onSwitchAccount}
        type="button"
      >
        <SendToBack className="h-3.5 w-3.5" />
        {AUTH_SESSION_SETTINGS_TEXT.actions.switchAccount}
      </button>
    </div>
  );
};
