/** 中文：按钮基础层级与等待态，不执行真实业务动作。 */
import type { Meta, StoryObj } from '@storybook/react-vite';
import { UtilityActionButton } from '../UtilityActionButton';
const meta = {
  title: 'Components/UtilityActionButton',
  component: UtilityActionButton,
  args: { children: 'Action', variant: 'secondary' },
} satisfies Meta<typeof UtilityActionButton>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Secondary: Story = {};
export const Primary: Story = { args: { variant: 'primary' } };
export const Quiet: Story = { args: { variant: 'quiet' } };
export const Pending: Story = { args: { pending: true } };
export const Compact: Story = { args: { size: 'compact' } };
