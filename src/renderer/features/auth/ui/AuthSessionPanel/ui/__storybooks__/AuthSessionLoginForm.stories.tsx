// 中文：记住账号表单直接复用正式组件；交互只更新内存，不读写设备凭据。
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { fn } from 'storybook/test';
import {
  AuthSessionLoginForm,
  type AuthSessionLoginFormProps,
} from '../AuthSessionLoginForm';

const meta = {
  title: 'Renderer/Components/AccountSessionLoginForm',
  component: AuthSessionLoginForm,
  args: {
    email: '',
    password: '',
    showPassword: false,
    rememberAuthSession: true,
    isBusy: false,
    formError: null,
    emailHasError: false,
    passwordHasError: false,
    showCancelSwitch: false,
    recentAccounts: [
      {
        email: 'demo@example.com',
        password: 'demo-only',
        lastUsedAt: Date.now(),
      },
      {
        email: 'second@example.com',
        password: null,
        lastUsedAt: Date.now() - 60000,
      },
    ],
    onSubmit: fn(),
    onEmailChange: fn(),
    onPasswordChange: fn(),
    onToggleShowPassword: fn(),
    onRememberSessionChange: fn(),
    onCancelSwitch: fn(),
    onSelectRecentAccount: fn(),
    onRemoveRecentAccount: fn(),
    onOpenRegistration: fn(),
  },
  render: function Form(args: AuthSessionLoginFormProps) {
    const [email, setEmail] = useState(args.email);
    const [password, setPassword] = useState(args.password);
    const [accounts, setAccounts] = useState(args.recentAccounts);
    return (
      <div
        className="settings-account-entry"
        style={{ width: 380, maxWidth: '100%' }}
      >
        <AuthSessionLoginForm
          {...args}
          email={email}
          password={password}
          recentAccounts={accounts}
          onEmailChange={setEmail}
          onPasswordChange={setPassword}
          onRemoveRecentAccount={value =>
            setAccounts(current =>
              current.filter(account => account.email !== value)
            )
          }
        />
      </div>
    );
  },
} satisfies Meta<typeof AuthSessionLoginForm>;
export default meta;
type Story = StoryObj<typeof meta>;
export const RememberedAccounts: Story = {};
export const SigningIn: Story = {
  args: { isBusy: true, email: 'demo@example.com' },
};
export const Failure: Story = {
  args: { formError: '演示：登录失败，请重试。' },
};
