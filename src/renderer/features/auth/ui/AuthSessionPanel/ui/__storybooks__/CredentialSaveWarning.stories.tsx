// 中文：凭据保存失败及可重试状态的独立预览，不接触设备凭据。
import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { CredentialSaveWarning } from '../CredentialSaveWarning';

const meta = {
  title: 'Renderer/Components/CredentialSaveWarning',
  component: CredentialSaveWarning,
  args: { reason: 'decrypt_failed', onRetry: fn(), showRetry: true },
} satisfies Meta<typeof CredentialSaveWarning>;
export default meta;
type Story = StoryObj<typeof meta>;
export const DecryptFailed: Story = {};
export const KeychainUnavailable: Story = {
  args: { reason: 'keychain_unavailable' },
};
export const ReenteringPassword: Story = { args: { showRetry: false } };
