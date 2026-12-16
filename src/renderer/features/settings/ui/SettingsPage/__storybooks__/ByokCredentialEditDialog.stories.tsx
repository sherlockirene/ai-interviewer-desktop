// 中文：直接呈现凭据编辑弹窗，不依赖设置页卡片点击才能进入目标状态。
import type { Meta, StoryObj } from '@storybook/react-vite';
import type { ComponentProps } from 'react';
import type { ByokAddFieldBindingKey } from 'renderer/features/settings/model/settingsProviderUiRegistry';
import { ByokCredentialEditDialog } from '../sections/provider/ui/ByokCredentialEditDialog';
import { SETTINGS_PAGE_TEXT } from '../text/settingsPageText';

const baseArgs: ComponentProps<typeof ByokCredentialEditDialog> = {
  state: 'ready',
  text: SETTINGS_PAGE_TEXT.providerSettings.available,
  provider: 'tencent-asr',
  label: '工作账号（演示）',
  fieldValues: {
    'tencent.appId': '100037697051',
    'tencent.secretId': 'demo-secret-id',
    'tencent.secretKey': 'demo-secret-key',
  },
  status: 'idle',
  errorMessage: null,
  editingCredentialId: 'storybook-demo-credential',
  onProviderChange: (
    /** 中文：Storybook 中模拟表单选中的 Provider。 */
    _providerId
  ) => undefined,
  onLabelChange: (
    /** 中文：Storybook 中模拟编辑凭据显示别名。 */
    _label
  ) => undefined,
  onFieldValueChange: (
    /** 中文：Storybook 中模拟被编辑的凭据字段绑定键。 */
    _bindingKey: ByokAddFieldBindingKey,
    /** 中文：Storybook 中使用的虚构字段草稿，不是真实密钥。 */
    _value
  ) => undefined,
  onSubmit: () => undefined,
  onClose: () => undefined,
};

const meta = {
  title: 'Components/SettingsPage/ByokCredentialEditDialog',
  component: ByokCredentialEditDialog,
  tags: ['autodocs'],
  args: baseArgs,
  argTypes: {
    state: {
      control: 'select',
      options: ['loading', 'error', 'ready'],
      description: '凭据编辑弹窗当前展示的独立流程状态',
    },
  },
} satisfies Meta<typeof ByokCredentialEditDialog>;

export default meta;

type Story = StoryObj<typeof meta>;

/** 中文：查看安全存储读取进行中时的弹窗状态。 */
export const Loading: Story = {
  args: { ...baseArgs, state: 'loading' },
};

/** 中文：查看凭据读取失败时的错误提示和关闭入口。 */
export const ReadError: Story = {
  args: {
    ...baseArgs,
    state: 'error',
    errorMessage: '无法读取演示凭据，请关闭弹窗后重试。',
  },
};

/** 中文：直接查看可编辑表单，敏感字段默认保持遮蔽。 */
export const ReadyToEdit: Story = {
  args: { ...baseArgs, state: 'ready' },
};

/** 中文：验证和更新中按钮禁用，直接预览操作等待反馈。 */
export const ValidatingUpdate: Story = {
  args: { ...baseArgs, state: 'ready', status: 'validating' },
};

/** 中文：凭据字段验证失败时在表单内展示可读错误。 */
export const ValidationFailure: Story = {
  args: {
    ...baseArgs,
    state: 'ready',
    status: 'error',
    errorMessage: '凭据验证失败，请检查字段后重试。',
  },
};
