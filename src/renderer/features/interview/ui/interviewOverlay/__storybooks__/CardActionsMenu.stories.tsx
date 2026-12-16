// Storybook stories for replay card copy and delete actions.
import type { Meta, StoryObj } from '@storybook/react-vite';

import { CardActionsMenu } from '../CardActionsMenu';

const meta = {
  title: 'Renderer/Components/InterviewOverlay/CardActionsMenu',
  component: CardActionsMenu,
  tags: ['autodocs'],
  decorators: [
    Story => (
      <div className="min-h-screen bg-zinc-950 p-10 text-zinc-100">
        <div className="flex h-40 items-start justify-end rounded-lg border border-zinc-800 bg-zinc-900/80 p-4">
          <Story />
        </div>
      </div>
    ),
  ],
  args: {
    cardId: 'card-story',
    questionText: 'How would you safely roll out a card deletion feature?',
    answer: {
      summary:
        'Hide destructive actions behind a compact menu, require confirmation, and update local state after persistence succeeds.',
      keyPoints: [
        'Keep copy and delete in the same menu.',
        'Avoid layout shifts.',
      ],
      explanation:
        'The menu stays close to card controls while destructive deletion still requires a modal confirmation.',
    },
    onDeleteCard: () => undefined,
  },
} satisfies Meta<typeof CardActionsMenu>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const GeneratingReview: Story = {
  args: {
    reviewStatus: 'generating',
  },
};

export const Reviewed: Story = {
  args: {
    reviewStatus: 'ready',
  },
};
