import type { Meta, StoryObj } from '@storybook/react-vite';

import { CandidateAnswerEditor } from '../CandidateAnswerEditor';

const meta = {
  title:
    'Renderer/Components/InterviewReplay/ReplayReview/CandidateAnswerEditor',
  component: CandidateAnswerEditor,
  tags: ['autodocs'],
  decorators: [
    Story => (
      <div className="min-h-screen bg-zinc-950 p-6">
        <div className="mx-auto max-w-3xl">
          <Story />
        </div>
      </div>
    ),
  ],
  args: {
    cardId: 'card-1',
    value: '我回答了 useMemo 可以缓存计算结果，但没有说明依赖变化和误用边界。',
    onSave: () => {},
  },
} satisfies Meta<typeof CandidateAnswerEditor>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Empty: Story = {
  args: {
    value: '',
  },
};
