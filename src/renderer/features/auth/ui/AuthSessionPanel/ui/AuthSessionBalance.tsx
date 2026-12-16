// 中文：账户额度展示，共用余额格式；菜单形态将刷新放在额度标题旁。
import { RefreshCw } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { AuthProfileSnapshot } from 'shared/auth/types';
import {
  AUTH_SESSION_TOKENS,
  formatLastSync,
  splitBalanceParts,
} from '../model/authSessionUiModel';
import { AUTH_SESSION_SETTINGS_TEXT as TEXT } from '../text/authSessionSettingsText';

/** 中文：只消费账户投影和刷新动作，不加载或缓存额度。 */
interface AuthSessionBalanceProps {
  /** 中文：当前账户额度，保持业务单位不变。 */
  balance: number;
  /** 中文：体验套餐剩余额度及到期时间。 */
  trialAllowance?: AuthProfileSnapshot['trialAllowance'];
  /** 中文：账户操作进行中，禁止重复刷新。 */
  isBusy: boolean;
  /** 中文：唯一账户状态中的最近同步时间。 */
  lastAuthAt: number | null;
  /** 中文：菜单展示时使用图标刷新和同步时间。 */
  menu: boolean;
  /** 中文：上层提供的正式刷新动作。 */
  onRefresh: () => Promise<void> | void;
}

export const AuthSessionBalance = ({
  balance,
  trialAllowance,
  isBusy,
  lastAuthAt,
  menu,
  onRefresh,
}: AuthSessionBalanceProps) => {
  const parts = splitBalanceParts(balance);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    setNow(Date.now());
    if (!trialAllowance || trialAllowance.status !== 'active') return;
    const delay =
      Date.parse(trialAllowance.expiresAt) - Date.now() - 24 * 60 * 60 * 1000;
    if (!Number.isFinite(delay) || delay <= 0 || delay > 2_147_483_647) return;
    const timer = window.setTimeout(() => setNow(Date.now()), delay + 1);
    return () => window.clearTimeout(timer);
  }, [trialAllowance?.expiresAt, trialAllowance?.status]);
  useEffect(() => {
    if (!trialAllowance || trialAllowance.status !== 'active') return;
    const delay = Date.parse(trialAllowance.expiresAt) - Date.now();
    if (!Number.isFinite(delay) || delay > 2_147_483_647) return;
    const timer = window.setTimeout(() => {
      void onRefresh();
    }, Math.max(0, delay) + 50);
    return () => window.clearTimeout(timer);
  }, [trialAllowance?.expiresAt, trialAllowance?.status, onRefresh]);
  return (
    <section className="mt-4" data-auth-balance>
      <div>
        <div data-auth-balance-heading>
          <p
            className={`text-[length:var(--ui-font-size-11px)] uppercase tracking-wide ${AUTH_SESSION_TOKENS.textMuted}`}
          >
            {TEXT.summary.balanceHint}
          </p>
          {menu ? (
            <button
              type="button"
              aria-label={TEXT.actions.refresh}
              title={TEXT.actions.refresh}
              disabled={isBusy}
              onClick={() => {
                void onRefresh();
              }}
            >
              <RefreshCw
                size={15}
                aria-hidden="true"
                className={isBusy ? 'animate-spin' : undefined}
              />
            </button>
          ) : null}
        </div>
        <div className="mt-1.5 flex items-end justify-between gap-2">
          <p
            data-auth-balance-value
            className={`text-[length:var(--ui-font-size-34px)] font-semibold leading-none ${AUTH_SESSION_TOKENS.textPrimary}`}
          >
            {parts.integer}
            <span className="text-xl font-semibold opacity-80">
              .{parts.decimal}
            </span>
          </p>
          {!menu ? (
            <p
              className={`pb-1 text-[length:var(--ui-font-size-11px)] uppercase tracking-wide ${AUTH_SESSION_TOKENS.textSubtle}`}
            >
              {TEXT.summary.balanceLabel}
            </p>
          ) : null}
        </div>
        {trialAllowance ? (
          <div data-testid="trial-allowance" className="auth-trial-allowance">
            <div data-trial-amount className="auth-trial-row">
              <span>{TEXT.summary.trialAllowance}</span>
              <span className="auth-trial-value">
                {trialAllowance.remainingPoints.toLocaleString()}
                <span
                  className="auth-trial-status"
                  data-status={
                    trialAllowance.status === 'expired'
                      ? 'expired'
                      : Date.parse(trialAllowance.expiresAt) - now <=
                          24 * 60 * 60 * 1000
                        ? 'soon'
                        : 'active'
                  }
                >
                  {trialAllowance.status === 'expired'
                    ? TEXT.summary.trialExpired
                    : Date.parse(trialAllowance.expiresAt) - now <=
                        24 * 60 * 60 * 1000
                      ? TEXT.summary.trialExpiringSoon
                      : TEXT.summary.trialActive}
                </span>
              </span>
            </div>
            <div data-trial-expiry className="auth-trial-row">
              <span>{TEXT.summary.trialExpires}</span>
              <time
                dateTime={trialAllowance.expiresAt}
                title={new Date(trialAllowance.expiresAt).toLocaleString()}
              >
                {new Date(trialAllowance.expiresAt).toLocaleString(undefined, {
                  year: 'numeric',
                  month: '2-digit',
                  day: '2-digit',
                  hour: '2-digit',
                  minute: '2-digit',
                  hour12: false,
                })}
              </time>
            </div>
          </div>
        ) : null}
        {menu ? (
          <p data-testid="auth-last-sync-inline">{`${TEXT.lastSyncPrefix} ${formatLastSync(lastAuthAt)}`}</p>
        ) : null}
      </div>
    </section>
  );
};
