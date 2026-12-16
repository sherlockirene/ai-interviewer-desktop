// 账户预览只复用正式表单，不访问认证服务或安全存储。
import { useState } from 'react';
import { AuthSessionLoginForm } from 'renderer/features/auth/ui/AuthSessionPanel/ui/AuthSessionLoginForm';

/** 表单展示参数。 */
interface ThemeAccountPreviewProps {
  /** 展示正常、处理中或失败状态，不发起真实登录。 */
  state: 'normal' | 'processing' | 'error';
}

const TEXT = {
  error: '登录暂时未完成，请检查网络后重试。',
  complete: '演示已提交，不会连接账户服务。',
};

export function ThemeAccountPreview({ state }: ThemeAccountPreviewProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(true);
  const [submitted, setSubmitted] = useState(false);
  return (
    <div>
      <AuthSessionLoginForm
        email={email}
        password={password}
        showPassword={showPassword}
        rememberAuthSession={remember}
        isBusy={state === 'processing'}
        formError={state === 'error' ? TEXT.error : null}
        emailHasError={false}
        passwordHasError={false}
        showCancelSwitch={false}
        recentAccounts={[]}
        onSubmit={async () => setSubmitted(true)}
        onEmailChange={setEmail}
        onPasswordChange={setPassword}
        onToggleShowPassword={() => setShowPassword(value => !value)}
        onRememberSessionChange={setRemember}
        onCancelSwitch={() => undefined}
        onSelectRecentAccount={() => undefined}
        onRemoveRecentAccount={() => undefined}
      />
      {submitted ? (
        <output className="text-xs text-muted-foreground">
          {TEXT.complete}
        </output>
      ) : null}
    </div>
  );
}
