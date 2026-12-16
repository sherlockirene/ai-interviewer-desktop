// 共用朗读控件的有限状态；真实场景通过 Full Application 验收。
import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { QuestionSpeechControls } from '../QuestionSpeechControls';

const meta = {
  title: 'Renderer/Speech/QuestionSpeechControls',
  component: QuestionSpeechControls,
  args: {
    state: {
      status: 'idle',
      canPlay: true,
      blocked: false,
      onPlay: fn(),
      onStop: fn(),
    },
  },
} satisfies Meta<typeof QuestionSpeechControls>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Idle: Story = {};
export const Synthesizing: Story = {
  args: { state: { ...meta.args.state, status: 'synthesizing' } },
};
export const Playing: Story = {
  args: { state: { ...meta.args.state, status: 'playing' } },
};
export const Stopped: Story = {
  args: { state: { ...meta.args.state, status: 'stopped' } },
};
export const ErrorRecovery: Story = {
  args: { state: { ...meta.args.state, status: 'error' } },
};
export const Recording: Story = {
  args: {
    state: {
      ...meta.args.state,
      status: 'stopped',
      blocked: true,
      canPlay: false,
    },
  },
};
