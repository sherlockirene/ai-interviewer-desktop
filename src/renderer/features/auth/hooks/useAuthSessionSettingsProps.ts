// 中文：主账户菜单与完整账户页共用投影、动作和安全预填，不建立第二份认证状态。
import { useEffect, useMemo, useState } from 'react';
import type { AuthCredentials } from 'shared/auth/secureSession';
import type { AuthSessionSettingsSectionProps } from '../ui/AuthSessionSettingsSection';
import { useAuthSessionState } from './useAuthSessionState';

/** 中文：应用内注册入口使用官网注册页，并通过系统默认浏览器打开。 */
const WEBSITE_REGISTRATION_URL = 'https://www.simpleloop.cn/register';

/** 中文：保持展示参数引用稳定，AI 流式刷新不会重新读取凭据或重建账户入口。 */
export function useAuthSessionSettingsProps(): AuthSessionSettingsSectionProps {
  const { state, getSavedCredentials, loginPassword, logout, refreshSession } =
    useAuthSessionState();
  const [saved, setSaved] = useState<AuthCredentials | null>(null);
  useEffect(() => {
    let active = true;
    const reload = () => {
      void getSavedCredentials()
        .then(value => {
          if (active) setSaved(value);
        })
        .catch(() => undefined);
    };
    reload();
    window.addEventListener('auth-saved-accounts-changed', reload);
    return () => {
      active = false;
      window.removeEventListener('auth-saved-accounts-changed', reload);
    };
  }, [getSavedCredentials]);
  return useMemo(
    () => ({
      state,
      onLoginPassword: async input => {
        const result = await loginPassword(input);
        return result.session.status === 'authenticated' && !result.error;
      },
      onRefresh: async () => {
        await refreshSession();
      },
      onLogout: async () => {
        await logout();
      },
      onOpenRegistration: () => {
        const external = window.App?.external;
        if (external) {
          void external.openExternal(WEBSITE_REGISTRATION_URL);
        }
      },
      initialLoginInput: saved
        ? { email: saved.email, password: saved.password }
        : undefined,
    }),
    [state, loginPassword, refreshSession, logout, saved]
  );
}
