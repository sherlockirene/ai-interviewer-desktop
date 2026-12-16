// 中文：验证通用 BYOK 凭据编辑弹窗的独立视觉状态。
// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SETTINGS_PAGE_TEXT } from '../../../../text/settingsPageText';
import type { ByokAddFieldBindingKey } from 'renderer/features/settings/model/settingsProviderUiRegistry';
import { ByokCredentialEditDialog } from '../ByokCredentialEditDialog';

afterEach(() => {
  cleanup();
});

const createDialogProps = (
  /** 中文：测试中直接指定要展示的编辑流程状态。 */
  state: 'loading' | 'error' | 'ready'
) => ({
  state,
  text: SETTINGS_PAGE_TEXT.providerSettings.available,
  provider: 'tencent-asr' as const,
  label: '测试凭据',
  fieldValues: {
    'tencent.appId': '100037697051',
    'tencent.secretId': 'test-secret-id',
    'tencent.secretKey': 'test-secret-key',
  } as Partial<Record<ByokAddFieldBindingKey, string>>,
  status: 'idle' as const,
  errorMessage: state === 'error' ? '无法读取测试凭据' : null,
  editingCredentialId: 'test-credential',
  onProviderChange: vi.fn(),
  onLabelChange: vi.fn(),
  onFieldValueChange: vi.fn(),
  onSubmit: vi.fn(),
  onClose: vi.fn(),
});

describe('ByokCredentialEditDialog', () => {
  it('独立展示凭据读取中的加载状态', () => {
    render(<ByokCredentialEditDialog {...createDialogProps('loading')} />);

    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.getByText(
      SETTINGS_PAGE_TEXT.providerSettings.available.editCredentialLoading
    )).toBeTruthy();
    expect(screen.queryByTestId('byok-add-form')).toBeNull();
  });

  it('独立展示安全读取失败状态并可关闭', () => {
    const props = createDialogProps('error');
    render(<ByokCredentialEditDialog {...props} />);

    expect(screen.getByRole('alert').textContent).toBe('无法读取测试凭据');
    const cancelButtons = screen.getAllByRole('button', {
      name: SETTINGS_PAGE_TEXT.providerSettings.available.addByokEditCancel,
    });
    fireEvent.click(cancelButtons[1]);
    expect(props.onClose).toHaveBeenCalledOnce();
  });

  it('独立展示可编辑表单且默认遮蔽秘密字段', () => {
    render(<ByokCredentialEditDialog {...createDialogProps('ready')} />);

    expect(screen.getByTestId('byok-add-form')).toBeTruthy();
    expect(screen.getByTestId('byok-field-tencent-secretKey').getAttribute('type'))
      .toBe('password');
    expect(screen.getByTestId('byok-field-tencent-appId').getAttribute('type'))
      .toBe('text');
  });

  it('验证中禁用更新动作并展示处理中状态', () => {
    render(
      <ByokCredentialEditDialog
        {...createDialogProps('ready')}
        status="validating"
      />
    );

    expect((screen.getByTestId('byok-add-submit') as HTMLButtonElement).disabled)
      .toBe(true);
    expect(screen.getByTestId('byok-add-status').textContent).toBe(
      SETTINGS_PAGE_TEXT.providerSettings.available.addByokStatusValidating
    );
  });

  it('字段验证失败时在编辑表单内呈现错误', () => {
    render(
      <ByokCredentialEditDialog
        {...createDialogProps('ready')}
        status="error"
        errorMessage="凭据验证失败"
      />
    );

    expect(screen.getByRole('alert').textContent).toBe('凭据验证失败');
  });
});
