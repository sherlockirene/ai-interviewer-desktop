// 中文：确认前只在 Storybook 使用的样式，正式页面不导入此入口。
import type { Meta, StoryObj } from '@storybook/react-vite';
import { CapabilityFeedbackPreview } from './CapabilityFeedbackPreview';

const meta = {
  title: 'Components/SettingsPage/CapabilityFeedbackPolish',
  component: CapabilityFeedbackPreview,
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof CapabilityFeedbackPreview>;
export default meta;
type Story = StoryObj<typeof meta>;
export const AlignedCards: Story = {};
export const LongExplanation: Story = { args: { longMessage: true } };
export const WarningNotification: Story = {
  args: { initialLevel: 'warning', longMessage: true },
};
export const SuccessNotification: Story = { args: { initialLevel: 'success' } };
export const ErrorNotification: Story = { args: { initialLevel: 'error' } };
