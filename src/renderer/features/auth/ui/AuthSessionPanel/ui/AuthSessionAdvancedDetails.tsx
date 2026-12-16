// Collapsible advanced details block for account session metadata.
import type { AuthSessionViewState } from
  'renderer/application/domain/auth/AuthSessionService';
import { AUTH_SESSION_SETTINGS_TEXT } from '../text/authSessionSettingsText';
import { AUTH_SESSION_TOKENS, formatEpochTime } from '../model/authSessionUiModel';

export type AuthSessionAdvancedDetailsProps = {
  state: AuthSessionViewState;
  copyNotice: string | null;
  onCopyValue: (value: string | null, label: string) => Promise<void>;
};

/**
 * Renders advanced session metadata in a two-column key-value grid.
 */
export const AuthSessionAdvancedDetails = ({
  state,
  copyNotice,
  onCopyValue,
}: AuthSessionAdvancedDetailsProps) => {
  const rows = [
    {
      label: AUTH_SESSION_SETTINGS_TEXT.advanced.userIdLabel,
      value: state.session.userId,
      canCopy: true,
    },
    {
      label: AUTH_SESSION_SETTINGS_TEXT.advanced.sessionIdLabel,
      value: state.session.sessionId,
      canCopy: true,
    },
    {
      label: AUTH_SESSION_SETTINGS_TEXT.advanced.deviceIdLabel,
      value: state.session.deviceId,
      canCopy: true,
    },
    {
      label: AUTH_SESSION_SETTINGS_TEXT.advanced.expiresLabel,
      value: formatEpochTime(state.session.accessTokenExpiresAt),
      canCopy: false,
    },
  ] as const;

  return (
    <details
      className="mt-3 border-t border-[var(--ui-border)] pt-1"
    >
      <summary
        className={`cursor-pointer text-[length:var(--ui-font-size-10px)] text-center ${AUTH_SESSION_TOKENS.textSubtle}`}
      >
        {AUTH_SESSION_SETTINGS_TEXT.advanced.title}
      </summary>
      <dl className="mt-1.5 space-y-0.5">
        {rows.map(row => (
          <div
            key={row.label}
            data-auth-advanced-row
            className="flex items-center justify-between gap-3 py-1"
          >
            <dt className={`text-[length:var(--ui-font-size-11px)] ${AUTH_SESSION_TOKENS.textSubtle}`}>
              {row.label}
            </dt>
            <dd className="flex min-w-0 items-center gap-2">
              <span
                className={`truncate font-mono text-[length:var(--ui-font-size-11px)] ${AUTH_SESSION_TOKENS.textSecondary}`}
              >
                {row.value ?? '-'}
              </span>
              {row.canCopy ? (
                <button
                  className={`rounded border border-[var(--ui-border)] px-2 py-0.5 text-[length:var(--ui-font-size-10px)] ${AUTH_SESSION_TOKENS.textSubtle} transition hover:border-[var(--ui-border)] disabled:opacity-50`}
                  disabled={!row.value}
                  onClick={() => {
                    void onCopyValue(row.value, row.label);
                  }}
                  type="button"
                >
                  {AUTH_SESSION_SETTINGS_TEXT.actions.copy}
                </button>
              ) : null}
            </dd>
          </div>
        ))}
      </dl>
      {copyNotice ? (
        <p className="mt-2 text-[length:var(--ui-font-size-11px)] text-[color:var(--ui-status-success)]">{copyNotice}</p>
      ) : null}
    </details>
  );
};
