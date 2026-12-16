// Storybook stories for BehaviorToggles states.
import type { Meta, StoryObj } from '@storybook/react-vite';

import { BehaviorToggles } from '../BehaviorToggles';

const meta = {
  title: 'Renderer/Components/BehaviorToggles/BehaviorToggles',
  component: BehaviorToggles,
  tags: ['autodocs'],
  decorators: [
    (Story) => (
      <div className="min-h-screen bg-muted/30 p-6">
        <div className="mx-auto w-full max-w-3xl">
          <Story />
        </div>
      </div>
    ),
  ],
  args: {
    longTermMemoryEnabled: false,
    autoSendEnabled: false,
    onToggleLongTermMemory: () => undefined,
    onToggleAutoSend: () => undefined,
  },
} satisfies Meta<typeof BehaviorToggles>;

export default meta;

type Story = StoryObj<typeof meta>;

export const DefaultsOff: Story = {};

export const MixedToggles: Story = {
  args: {
    longTermMemoryEnabled: true,
    autoSendEnabled: false,
  },
};

export const AllEnabled: Story = {
  args: {
    longTermMemoryEnabled: true,
    autoSendEnabled: true,
  },
};
