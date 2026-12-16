import { Clock3, LockKeyhole } from 'lucide-react';
import { type ReactNode, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router-dom';
import { waitForAuthStartupHydration } from 'renderer/application/runtime/bootstrap/authRuntime';
import { useAuthSessionState } from 'renderer/features/auth';
import type { SoftwareTrialStatus } from 'shared/softwareTrial';
import { resolveSoftwareTrialGateState } from './softwareTrialAccess';

/** 中文：只有本机试用到期且服务端明确确认未付费时拦截；所有记录仍保留。 */
export function SoftwareTrialGate({
  children,
}: {
  /** 中文：正常路由页面；试用到期时暂不渲染业务路由。 */
  children: ReactNode;
}) {
  const { t, i18n } = useTranslation('common');
  const location = useLocation();
  const [trial, setTrial] = useState<SoftwareTrialStatus | null>(null);
  const [trialReadFailed, setTrialReadFailed] = useState(false);

  useEffect(() => {
    let active = true;
    const api = window.App?.softwareTrial;
    if (!api?.getStatus) {
      setTrialReadFailed(true);
      return () => {
        active = false;
      };
    }
    void api.getStatus().then(
      status => {
        if (active) setTrial(status);
      },
      () => {
        if (active) setTrialReadFailed(true);
      }
    );
    return () => {
      active = false;
    };
  }, []);

  // 中文：账户设置页自行管理登录恢复；门禁不额外订阅认证状态，避免重复启动账户流程。
  if (trialReadFailed || location.pathname === '/settings') return children;
  if (!trial) {
    return (
      <main className="flex h-full min-h-screen items-center justify-center bg-background px-6">
        <p className="text-sm text-muted-foreground">
          {t('softwareTrial.checking')}
        </p>
      </main>
    );
  }
  return (
    <AuthenticatedSoftwareTrialGate trial={trial}>
      {children}
    </AuthenticatedSoftwareTrialGate>
  );
}

/** 中文：只在应用功能页核验账号状态，历史付费账户始终可继续使用。 */
function AuthenticatedSoftwareTrialGate({
  trial,
  children,
}: {
  /** 中文：当前版本从主进程读取的试用状态。 */
  trial: SoftwareTrialStatus;
  /** 中文：未到期或已付费时继续显示的正式应用页面。 */
  children: ReactNode;
}) {
  const { t, i18n } = useTranslation('common');
  const { state: authState } = useAuthSessionState();
  const navigate = useNavigate();
  const [authReady, setAuthReady] = useState(false);

  useEffect(() => {
    let active = true;
    void waitForAuthStartupHydration().finally(() => {
      if (active) setAuthReady(true);
    });
    return () => {
      active = false;
    };
  }, []);

  const gateState = resolveSoftwareTrialGateState({
    trial,
    authReady,
    authStatus: authState.session.status,
    hasEverPaid: authState.profile?.hasEverPaid,
    authFailed: authState.error !== null,
    isSettings: false,
  });
  if (gateState === 'allowed') return children;
  if (gateState === 'checking') {
    return (
      <main className="flex h-full min-h-screen items-center justify-center bg-background px-6">
        <p className="text-sm text-muted-foreground">
          {t('softwareTrial.checking')}
        </p>
      </main>
    );
  }

  const expiresAt = trial
    ? new Date(trial.expiresAt).toLocaleString(i18n.language)
    : '';
  return (
    <main className="flex h-full min-h-screen items-center justify-center bg-background px-6 py-10">
      <section
        aria-labelledby="software-trial-expired-title"
        data-testid="software-trial-expired"
        className="w-full max-w-lg rounded-2xl border border-border/80 bg-card px-7 py-8 shadow-xl sm:px-9"
      >
        <div className="mb-6 flex h-12 w-12 items-center justify-center rounded-xl bg-muted text-muted-foreground">
          <LockKeyhole aria-hidden="true" size={22} />
        </div>
        <p className="text-xs font-medium uppercase tracking-[0.14em] text-muted-foreground">
          {t('softwareTrial.versionLabel', {
            version: trial?.appVersion ?? '',
          })}
        </p>
        <h1
          id="software-trial-expired-title"
          className="mt-2 text-2xl font-semibold text-foreground"
        >
          {t('softwareTrial.expiredTitle')}
        </h1>
        <p className="mt-3 text-sm leading-6 text-muted-foreground">
          {t('softwareTrial.expiredDescription')}
        </p>
        <p className="mt-4 flex items-center gap-2 text-sm text-muted-foreground">
          <Clock3 aria-hidden="true" size={16} />
          {t('softwareTrial.expiredAt', { date: expiresAt })}
        </p>
        <p className="mt-5 rounded-lg bg-muted/60 px-4 py-3 text-sm leading-6 text-muted-foreground">
          {t('softwareTrial.dataPreserved')}
        </p>
        <button
          type="button"
          data-testid="software-trial-account-button"
          className="mt-7 w-full rounded-lg bg-[var(--ui-action)] px-5 py-3 text-sm font-semibold text-[var(--ui-accent-contrast)] transition hover:brightness-105"
          onClick={() =>
            navigate('/settings', {
              state: { settingsTarget: { section: 'account' } },
            })
          }
        >
          {t('softwareTrial.restoreAccess')}
        </button>
      </section>
    </main>
  );
}
