// Storybook stories for the StatusBar indicator states.
import type { Meta, StoryObj } from '@storybook/react-vite';

import { StatusBar } from '../StatusBar';

const meta = {
  title: 'Renderer/Components/StatusBar/StatusBar',
  component: StatusBar,
  tags: ['autodocs'],
  args: {
    micState: 'idle',
    sttState: 'idle',
    micErrorMessage: 'Microphone unavailable.',
    sttErrorMessage: 'Input source unavailable.',
    shortTermMemoryEnabled: false,
    longTermMemoryState: 'off',
  },
} satisfies Meta<typeof StatusBar>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Idle: Story = {};

export const Listening: Story = {
  args: {
    micState: 'capturing',
    sttState: 'capturing',
  },
};

export const Requesting: Story = {
  args: {},
};

export const Streaming: Story = {
  args: {},
};

export const Completed: Story = {
  args: {},
};

export const MemoryEnabled: Story = {
  args: {
    shortTermMemoryEnabled: true,
    longTermMemoryState: 'on',
  },
};

export const MemoryError: Story = {
  args: {
    shortTermMemoryEnabled: true,
    longTermMemoryState: 'error',
  },
};

export const ErrorState: Story = {
  args: {
    micState: 'error',
    sttState: 'error',
  },
};
