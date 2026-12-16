import type { RecentCredential } from 'shared/auth/secureSession';
// Auth session form body that switches between login form and field list.
import type { AuthSessionStatus } from 'shared/auth/types';
import { AuthSessionFieldList } from './AuthSessionFieldList';
import { AuthSessionLoginForm } from './AuthSessionLoginForm';

type AuthSessionFormBodyProps = {
  /** 中文：菜单操作展示；不影响登录表单状态及验证。 */
  menu?: boolean;
  /** 中文：上层设置导航回调。 */
  onOpenSettings?: () => void;
  /** 中文：由上层提供官网注册页外链，不让表单耦合 Electron API。 */
  onOpenRegistration?: () => void;
  showLogin: boolean;
  status: AuthSessionStatus;
  switchAccountMode: boolean;
  email: string;
  password: string;
  showPassword: boolean;
  rememberAuthSession: boolean;
  formError: string | null;
  emailHasError: boolean;
  passwordHasError: boolean;
  isBusy: boolean;
  lastSyncLabel: string;
  recentAccounts: RecentCredential[];
  setEmail: (value: string) => void;
  setPassword: (value: string) => void;
  setShowPassword: (value: ((prev: boolean) => boolean) | boolean) => void;
  setSwitchAccountMode: (value: boolean) => void;
  setFormError: (value: string | null) => void;
  setRememberAuthSession: (value: boolean) => void;
  runLogin: () => Promise<void>;
  onRefresh: () => Promise<void> | void;
  onLogout: () => Promise<void> | void;
  onSelectRecentAccount: (account: RecentCredential) => void;
  onRemoveRecentAccount: (email: string) => void;
};

export const AuthSessionFormBody = ({
  menu,
  onOpenSettings,
  onOpenRegistration,
  showLogin,
  status,
  switchAccountMode,
  email,
  password,
  showPassword,
  rememberAuthSession,
  formError,
  emailHasError,
  passwordHasError,
  isBusy,
  lastSyncLabel,
  recentAccounts,
  setEmail,
  setPassword,
  setShowPassword,
  setSwitchAccountMode,
  setFormError,
  setRememberAuthSession,
  runLogin,
  onRefresh,
  onLogout,
  onSelectRecentAccount,
  onRemoveRecentAccount,
}: AuthSessionFormBodyProps) => {
  if (showLogin) {
    return (
      <AuthSessionLoginForm
        email={email}
        emailHasError={emailHasError}
        formError={formError}
        isBusy={isBusy}
        onCancelSwitch={() => {
          setSwitchAccountMode(false);
        }}
        onEmailChange={setEmail}
        onPasswordChange={setPassword}
        onRememberSessionChange={setRememberAuthSession}
        onSubmit={runLogin}
        onToggleShowPassword={() => {
          setShowPassword(visible => !visible);
        }}
        password={password}
        passwordHasError={passwordHasError}
        recentAccounts={recentAccounts}
        rememberAuthSession={rememberAuthSession}
        showCancelSwitch={status === 'authenticated' && switchAccountMode}
        showPassword={showPassword}
        onSelectRecentAccount={onSelectRecentAccount}
        onRemoveRecentAccount={onRemoveRecentAccount}
        onOpenRegistration={onOpenRegistration}
      />
    );
  }

  return (
    <AuthSessionFieldList
      menu={menu}
      onOpenSettings={onOpenSettings}
      isBusy={isBusy}
      lastSyncLabel={lastSyncLabel}
      onRefresh={onRefresh}
      onLogout={onLogout}
      onSwitchAccount={() => {
        setSwitchAccountMode(true);
        setFormError(null);
      }}
    />
  );
};
