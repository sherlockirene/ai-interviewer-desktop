// Storybook stories for the isolated interview question region.
import type { Meta, StoryObj } from '@storybook/react-vite';

import { InterviewOverlayQuestionRegion } from '../InterviewOverlayQuestionRegion';

const meta = {
  title: 'Renderer/Components/InterviewOverlay/QuestionRegion',
  component: InterviewOverlayQuestionRegion,
  tags: ['autodocs'],
  decorators: [
    Story => (
      <div className="min-h-screen bg-zinc-950 p-10 text-zinc-100">
        <div className="mx-auto w-full max-w-[720px]">
          <Story />
        </div>
      </div>
    ),
  ],
  args: {
    finalizedQuestion: 'Explain the trade-offs between REST and GraphQL.',
    onQuestionChange: () => undefined,
    onGenerateAnswer: () => undefined,
    onStopAnswer: () => undefined,
    isAwaiting: false,
    viewMode: 'standard',
    cardId: 'card-story',
    cardQuestionText: 'Explain the trade-offs between REST and GraphQL.',
    answerForActions: {
      summary: 'Balance flexibility with cacheability and tooling maturity.',
      keyPoints: ['REST favors cacheability.', 'GraphQL reduces overfetching.'],
      explanation:
        'Choose based on client diversity and operational constraints.',
    },
    reviewStatus: 'idle',
    reviewActionKind: 'review',
    onUserAction: () => undefined,
  },
} satisfies Meta<typeof InterviewOverlayQuestionRegion>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Ready: Story = {};

export const AwaitingAnswer: Story = {
  args: {
    isAwaiting: true,
  },
};

export const WithoutCardActions: Story = {
  args: {
    cardId: undefined,
  },
};
