import type { Meta, StoryObj } from '@storybook/react-vite';
import { CapabilitySelectionFeedback } from './CapabilitySelectionFeedback';

const meta = {
  title: 'Components/SettingsPage/CapabilitySelectionFeedback',
  component: CapabilitySelectionFeedback,
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof CapabilitySelectionFeedback>;
export default meta;
type Story = StoryObj<typeof meta>;
export const RuntimeSelection: Story = {};
