// Storybook states for the shared global replay confirmation dialog.
import type { Meta, StoryObj } from '@storybook/react-vite';

import { ReplayConfirmationDialog } from '../ReplayConfirmationDialog';

const meta = {
  title: 'Renderer/Components/ReplayReview/ReplayConfirmationDialog',
  component: ReplayConfirmationDialog,
  tags: ['autodocs'],
  args: {
    onClose: () => undefined,
    onCompleteMissing: () => undefined,
    onGenerateDirectly: () => undefined,
    onConfirmDelete: () => undefined,
  },
} satisfies Meta<typeof ReplayConfirmationDialog>;

export default meta;

type Story = StoryObj<typeof meta>;

export const CoverageConfirmation: Story = {
  args: {
    dialog: {
      kind: 'session_review_coverage',
      mode: 'interviewee',
      totalCount: 4,
      readyCount: 2,
      missingCount: 2,
      missingCardIds: ['card-3', 'card-4'],
      missingTextCardIds: ['card-2', 'card-3', 'card-4'],
      missingQuestionTextCount: 1,
      missingCandidateAnswerTextCount: 2,
      audioBackedTextFieldCount: 2,
      unavailableTextFieldCount: 1,
      canGenerateDirectly: true,
    },
  },
};

export const DeleteConfirmation: Story = {
  args: {
    dialog: {
      kind: 'delete_card',
      cardId: 'card-1',
      questionText: '请解释缓存失效策略和降级方案。',
    },
  },
};
