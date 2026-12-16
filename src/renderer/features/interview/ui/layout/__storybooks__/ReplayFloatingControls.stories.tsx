// Storybook states for collapsed replay floating controls.
import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';

import { ReplayFloatingControls } from '../ReplayFloatingControls';

const meta = {
  title: 'Interview/Layout/ReplayFloatingControls',
  component: ReplayFloatingControls,
  parameters: {
    layout: 'fullscreen',
  },
  args: {
    expandLabel: '展开复盘列表',
    createLabel: '创建面试会话',
    onExpandReplayList: fn(),
    onCreateSession: fn(),
  },
  decorators: [
    Story => (
      <div className="relative min-h-48 bg-zinc-950">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof ReplayFloatingControls>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};
