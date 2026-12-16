// Isolated design review for capability health settings.
import type { Meta, StoryObj } from '@storybook/react-vite';
import { CapabilityHealthPreview } from './CapabilityHealthPreview';

const meta = {
  title: 'Experimental/设置/服务可用性',
  component: CapabilityHealthPreview,
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof CapabilityHealthPreview>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Fallback: Story = {
  name: '首选失效与备选使用',
  args: { initialScenario: 'fallback' },
};
export const Healthy: Story = {
  name: '首选可用',
  args: { initialScenario: 'healthy' },
};
export const Unavailable: Story = {
  name: '全部不可用',
  args: { initialScenario: 'unavailable' },
};
