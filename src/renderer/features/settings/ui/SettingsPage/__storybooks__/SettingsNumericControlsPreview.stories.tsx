// 中文：四类数值控件的视觉验收；演示值不读写真实配置。
import type { Meta, StoryObj } from '@storybook/react';
import 'i18n';
import { SettingsNumericControlsPreview } from './SettingsNumericControlsPreview';

const meta = {
  title: 'Components/SettingsPage/NumericControlsPreview',
  component: SettingsNumericControlsPreview,
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof SettingsNumericControlsPreview>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const Loading: Story = { args: { state: 'busy' } };
export const UnknownCapacity: Story = { args: { state: 'unknown' } };
export const InvalidInput: Story = { args: { state: 'error' } };
