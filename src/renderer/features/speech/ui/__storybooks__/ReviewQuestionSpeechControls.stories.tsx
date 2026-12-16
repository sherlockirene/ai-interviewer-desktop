// 正式复习朗读控件：自动开关、播放、失败和录音阻塞。
import type { Meta, StoryObj } from '@storybook/react-vite';
import { userEvent, within } from 'storybook/test';
import { ReviewQuestionSpeechControls } from '../ReviewQuestionSpeechControls';
const state = {
  status: 'idle' as const,
  canPlay: true,
  blocked: false,
  autoReadEnabled: true,
  onAutoReadChange: () => undefined,
  onPlay: async () => undefined,
  onStop: () => undefined,
  onRegenerate: async () => undefined,
};
const meta = {
  title: 'Speech/Review Question',
  component: ReviewQuestionSpeechControls,
  args: { state },
} satisfies Meta<typeof ReviewQuestionSpeechControls>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Idle: Story = {};
export const AutomaticOff: Story = {
  args: { state: { ...state, autoReadEnabled: false } },
};
export const Preparing: Story = {
  args: { state: { ...state, status: 'synthesizing' } },
};
export const Playing: Story = {
  args: { state: { ...state, status: 'playing' } },
};
export const Failed: Story = { args: { state: { ...state, status: 'error' } } };
export const Recording: Story = {
  args: { state: { ...state, canPlay: false, blocked: true } },
};

export const Stopped: Story = {
  args: { state: { ...state, status: 'stopped' } },
};

export const MoreOptions: Story = {
  play: async ({ canvasElement }) => {
    await userEvent.click(
      within(canvasElement).getByRole('button', {
        name: /更多朗读选项|More reading options/,
      })
    );
  },
};
