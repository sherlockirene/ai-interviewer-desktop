// SttMicLevelIndicator 的 Storybook：各电平档位视觉验收。
// 页面级效果请看 MainScreenPrototype 的 PhaseListening / PhaseConfirmed。
import type { Meta, StoryObj } from '@storybook/react';
import { SttMicLevelIndicator } from '../SttMicLevelIndicator';

const meta: Meta<typeof SttMicLevelIndicator> = {
  title: 'Interview/PendingQuestionPanel/SttMicLevelIndicator',
  component: SttMicLevelIndicator,
  parameters: { layout: 'centered' },
};

export default meta;

type Story = StoryObj<typeof SttMicLevelIndicator>;

/** 静音：三条回落到最低高度。 */
export const Silent: Story = {
  args: { level: 0, label: '正在聆听' },
};

/** 正常说话电平。 */
export const Speaking: Story = {
  args: { level: 0.55, label: '正在聆听' },
};

/** 高电平峰值。 */
export const Loud: Story = {
  args: { level: 1, label: '正在聆听' },
};
