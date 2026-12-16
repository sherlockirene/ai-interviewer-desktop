// @vitest-environment jsdom
// 中文：使用真实登录表单锁住账号选择、独立删除与键盘操作，不访问安全存储。
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { AuthSessionLoginForm, type AuthSessionLoginFormProps } from '../AuthSessionLoginForm';

afterEach(cleanup);
/** 中文：仅提供表单动作替身，账号为测试数据，不包含真实密码。 */
function mount() {
  const props: AuthSessionLoginFormProps = {
    email: '', password: '', showPassword: false, rememberAuthSession: true,
    isBusy: false, formError: null, emailHasError: false, passwordHasError: false,
    showCancelSwitch: false,
    recentAccounts: [
      { email: 'first@example.com', password: 'test-only', lastUsedAt: Date.now() },
      { email: 'second@example.com', password: null, lastUsedAt: Date.now() },
    ],
    onSubmit: vi.fn(), onEmailChange: vi.fn(), onPasswordChange: vi.fn(),
    onToggleShowPassword: vi.fn(), onRememberSessionChange: vi.fn(), onCancelSwitch: vi.fn(),
    onSelectRecentAccount: vi.fn(), onRemoveRecentAccount: vi.fn(),
  };
  const view = render(<AuthSessionLoginForm {...props} />);
  fireEvent.focus(screen.getByTestId('auth-login-email-input'));
  return { ...view, props };
}
it('账号选择和删除使用并列按钮，不存在按钮嵌套或多控件 label', () => {
  const { container } = mount();
  expect(container.querySelector('button button')).toBeNull();
  expect(screen.getByTestId('email-dropdown').closest('label')).toBeNull();
  expect(screen.getAllByTestId('email-dropdown-item-remove')[0].getAttribute('aria-label')).toBeTruthy();
});
it('点击账号预填且关闭列表，删除按钮不选中账号或提交登录', () => {
  const { props } = mount();
  fireEvent.click(screen.getAllByTestId('email-dropdown-item-remove')[0]);
  expect(props.onRemoveRecentAccount).toHaveBeenCalledWith('first@example.com');
  expect(props.onSelectRecentAccount).not.toHaveBeenCalled();
  expect(props.onSubmit).not.toHaveBeenCalled();
  fireEvent.click(screen.getAllByTestId('email-dropdown-item')[0]);
  expect(props.onSelectRecentAccount).toHaveBeenCalledWith(props.recentAccounts[0]);
  expect(props.onEmailChange).toHaveBeenCalledWith('first@example.com');
  expect(props.onPasswordChange).toHaveBeenCalledWith('test-only');
  expect(screen.queryByTestId('email-dropdown')).toBeNull();
});
it('键盘选择保留账号行为，Escape 只关闭列表', () => {
  const { props } = mount();
  const email = screen.getByTestId('auth-login-email-input');
  fireEvent.keyDown(email, { key: 'ArrowDown' });
  fireEvent.keyDown(email, { key: 'ArrowDown' });
  fireEvent.keyDown(email, { key: 'Enter' });
  expect(props.onSelectRecentAccount).toHaveBeenCalledWith(props.recentAccounts[1]);
  expect(props.onSubmit).not.toHaveBeenCalled();
  fireEvent.focus(email);
  fireEvent.keyDown(email, { key: 'Escape' });
  expect(screen.queryByTestId('email-dropdown')).toBeNull();
});
it('删除键盘高亮账号后 Enter 选中剩余账号，不读取越界项', () => {
  const { props, rerender } = mount();
  const email = screen.getByTestId('auth-login-email-input');
  fireEvent.keyDown(email, { key: 'ArrowDown' });
  rerender(<AuthSessionLoginForm {...props} recentAccounts={[props.recentAccounts[0]]} />);
  fireEvent.keyDown(email, { key: 'Enter' });
  expect(props.onSelectRecentAccount).toHaveBeenCalledWith(props.recentAccounts[0]);
});

it('输入时只显示匹配历史账号，无匹配时隐藏，清空后恢复全部历史账号', () => {
  const { props, rerender } = mount();
  const email = screen.getByTestId('auth-login-email-input');

  fireEvent.change(email, { target: { value: 'FIRST@EXAMPLE' } });
  rerender(<AuthSessionLoginForm {...props} email="FIRST@EXAMPLE" />);
  expect(screen.getAllByTestId('email-dropdown-item')).toHaveLength(1);
  expect(screen.getByText('first@example.com')).toBeTruthy();
  expect(screen.queryByText('second@example.com')).toBeNull();

  fireEvent.change(email, { target: { value: 'new@example.com' } });
  rerender(<AuthSessionLoginForm {...props} email="new@example.com" />);
  expect(screen.queryByTestId('email-dropdown')).toBeNull();

  fireEvent.change(email, { target: { value: '' } });
  rerender(<AuthSessionLoginForm {...props} email="" />);
  expect(screen.getAllByTestId('email-dropdown-item')).toHaveLength(2);
});

it('Tab 关闭历史账号列表并直接聚焦密码框', () => {
  mount();
  const email = screen.getByTestId('auth-login-email-input');
  const password = screen.getByTestId('auth-login-password-input');

  fireEvent.keyDown(email, { key: 'Tab' });

  expect(screen.queryByTestId('email-dropdown')).toBeNull();
  expect(document.activeElement).toBe(password);
});

it('首次打开历史账号列表时不预先高亮或选择第一项', () => {
  const { props } = mount();
  const firstItem = screen.getAllByTestId('email-dropdown-item')[0];

  expect(firstItem.parentElement?.className).not.toContain(
    'bg-[var(--ui-selected-surface)]'
  );
  expect(props.onSelectRecentAccount).not.toHaveBeenCalled();
});

it('邮箱和密码组合框使用同一响应式宽度', () => {
  mount();
  const email = screen.getByTestId('auth-login-email-input');
  const password = screen.getByTestId('auth-login-password-input');
  expect(email.parentElement?.className).toContain('auth-login-field-width');
  expect(password.parentElement?.className).toContain('auth-login-field-width');
});

it('选择未保存密码的账号时清空之前的密码', () => {
  const { props } = mount();
  fireEvent.click(screen.getAllByTestId('email-dropdown-item')[1]);
  expect(props.onPasswordChange).toHaveBeenCalledWith('');
});

it('手动修改邮箱时清除旧密码', () => {
  const { props } = mount();
  fireEvent.change(screen.getByTestId('auth-login-email-input'), { target: { value: 'other@example.com' } });
  expect(props.onPasswordChange).toHaveBeenCalledWith('');
});
