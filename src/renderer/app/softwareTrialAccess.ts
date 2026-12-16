import type { AuthSessionStatus } from 'shared/auth/types';
import type { SoftwareTrialStatus } from 'shared/softwareTrial';

/** 中文：软件试用门禁状态；账户设置不受限制，确保用户能登录恢复。 */
export type SoftwareTrialGateState = 'checking' | 'allowed' | 'expired';

/** 中文：服务器状态未知或读取失败时放行，避免误锁历史付费账户。 */
export const resolveSoftwareTrialGateState = (input: {
  /** 中文：当前版本的本机试用状态；读取失败时由调用方绕过门禁。 */
  trial: SoftwareTrialStatus | null;
  /** 中文：启动时的持久会话恢复是否已完成。 */
  authReady: boolean;
  /** 中文：正式认证服务当前会话状态。 */
  authStatus: AuthSessionStatus;
  /** 中文：服务端历史付费真相；缺省表示旧服务端或资料读取尚未完成。 */
  hasEverPaid: boolean | undefined;
  /** 中文：认证/资料读取失败时必须避免错误限制。 */
  authFailed: boolean;
  /** 中文：账户设置始终可访问，以提供登录和恢复入口。 */
  isSettings: boolean;
}): SoftwareTrialGateState => {
  if (input.isSettings) return 'allowed';
  if (!input.trial) return 'checking';
  if (!input.trial.isExpired) return 'allowed';
  if (!input.authReady) return 'checking';
  if (input.authFailed) return 'allowed';
  if (input.authStatus === 'authenticated') {
    return input.hasEverPaid === false ? 'expired' : 'allowed';
  }
  return input.authStatus === 'anonymous' ? 'expired' : 'allowed';
};
