import type { Meta, StoryObj } from '@storybook/react-vite';

import {
  QaAnswerCardVisualPrototype,
  type QaAnswerCardVisualState,
} from './QaAnswerCardVisualPrototype';

const meta = {
  title: 'Renderer/Prototypes/QA/AnswerCardVisualPrototype',
  component: QaAnswerCardVisualPrototype,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
  decorators: [
    Story => (
      <div className="min-h-[620px] w-full min-w-[680px] bg-zinc-950 p-8">
        <div className="mx-auto w-full max-w-[760px]">
          <Story />
        </div>
      </div>
    ),
  ],
  args: {
    state: 'empty' as QaAnswerCardVisualState,
  },
} satisfies Meta<typeof QaAnswerCardVisualPrototype>;

export default meta;

type Story = StoryObj<typeof meta>;

/** 中文：仅创建会话，尚未产生第一张 QA 卡片。 */
export const EmptySession: Story = {};

/** 中文：问题已经成卡，正在等待模型返回首个增量。 */
export const Requesting: Story = {
  args: { state: 'requesting' },
};

/** 中文：流式返回中，结论已有内容，关键依据和说明仍在补充。 */
export const StreamingWithTokenEstimate: Story = {
  args: { state: 'streaming' },
};

/** 中文：请求中断，但已生成的可用内容仍然保留。 */
export const PartialFailureRetainsAnswer: Story = {
  args: { state: 'partialFailure' },
};

/** 中文：请求失败且没有任何可用回答时的恢复入口。 */
export const FailedWithoutAnswer: Story = {
  args: { state: 'failed' },
};

/** 中文：完整回答和 Provider 实际 token 用量。 */
export const Completed: Story = {
  args: { state: 'completed' },
};
