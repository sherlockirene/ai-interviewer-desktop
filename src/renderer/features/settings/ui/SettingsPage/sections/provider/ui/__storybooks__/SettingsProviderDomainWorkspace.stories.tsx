// 中文：能力域导航的独立展示，只改变面板可见性。
import type { Meta, StoryObj } from '@storybook/react-vite';
import { SettingsProviderDomainWorkspace } from '../SettingsProviderDomainWorkspace';
const meta = {
  title: 'Components/SettingsPage/ProviderDomainWorkspace',
  component: SettingsProviderDomainWorkspace,
  args: {
    sttSwitchLocked: false,
    sttSwitchLockedHint: '',
    sections: [
      {
        id: 'text',
        title: '文本模型',
        empty: '暂无服务',
        count: 0,
        renderProviders: () => null,
      },
      {
        id: 'stt',
        title: '语音转文本',
        empty: '暂无服务',
        count: 0,
        renderProviders: () => null,
      },
      {
        id: 'embedding',
        title: 'Embedding',
        empty: '暂无服务',
        count: 0,
        renderProviders: () => null,
      },
      {
        id: 'ocr',
        title: 'OCR',
        empty: '暂无服务',
        count: 0,
        renderProviders: () => null,
      },
    ],
  },
} satisfies Meta<typeof SettingsProviderDomainWorkspace>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const SttNotification: Story = {
  args: { navigationTarget: { section: 'provider', domain: 'stt' } },
};
