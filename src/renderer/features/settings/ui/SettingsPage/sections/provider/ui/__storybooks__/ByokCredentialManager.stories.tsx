// 中文：真实凭据管理组件的安全摘要预览，不调用安全存储。
import type { Meta, StoryObj } from '@storybook/react-vite';
import { userEvent, within } from 'storybook/test';
import { ByokCredentialManager } from '../ByokCredentialManager';

const meta = {
  title: 'Components/SettingsPage/ByokCredentialManager',
  component: ByokCredentialManager,
  args: {
    profileId: 'example',
    summaries: {},
    onEdit: async () => false,
    onDelete: async () => undefined,
  },
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole('button'));
  },
} satisfies Meta<typeof ByokCredentialManager>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Empty: Story = {};
export const MultipleProviders: Story = {
  args: {
    summaries: {
      ollama: [
        {
          credentialId: 'local',
          label: '本机模型',
          displayMask: '•••• 11434',
          createdAt: 1,
          updatedAt: 1,
        },
      ],
      'tencent-asr': [
        {
          credentialId: 'asr',
          label: '面试语音',
          displayMask: '•••• 5678',
          createdAt: 1,
          updatedAt: 1,
        },
      ],
    },
  },
};
export const RemovalUnavailable: Story = {
  args: { ...MultipleProviders.args, onDelete: undefined },
};
