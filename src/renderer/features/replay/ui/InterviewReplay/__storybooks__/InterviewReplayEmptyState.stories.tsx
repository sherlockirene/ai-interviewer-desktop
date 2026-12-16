// Storybook stories for InterviewReplayEmptyState.
import type { Meta, StoryObj } from '@storybook/react-vite';

import { InterviewReplayEmptyState } from '../detail/InterviewReplayEmptyState';

const meta = {
  title: 'Renderer/Components/InterviewReplay/InterviewReplayEmptyState',
  component: InterviewReplayEmptyState,
  tags: ['autodocs'],
  decorators: [
    (Story) => (
      <div className="min-h-screen bg-muted/30 p-6">
        <div className="h-[320px] w-[420px]">
          <Story />
        </div>
      </div>
    ),
  ],
  args: {
    title: 'Select an interview to review.',
    detail: 'Choose a session from the left list.',
  },
} satisfies Meta<typeof InterviewReplayEmptyState>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};
