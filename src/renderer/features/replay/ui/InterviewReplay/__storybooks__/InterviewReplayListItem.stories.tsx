// Storybook stories for InterviewReplayListItem.
import type { Meta, StoryObj } from '@storybook/react-vite';

import { InterviewReplayListItem } from '../list/InterviewReplayListItem';

const TEXT = {
  delete: 'Delete session',
  confirmApprove: 'Confirm delete',
  cancel: 'Cancel delete',
};

const SESSION = {
  id: 'session-1',
  title: 'Interview 2024-06-10',
  description: '',
  interviewer: 'Alex',
  startedAt: Date.now() - 1_000_000,
  endedAt: null,
  tags: ['frontend'],
  metadata: {},
};

const meta = {
  title: 'Renderer/Components/InterviewReplay/InterviewReplayListItem',
  component: InterviewReplayListItem,
  tags: ['autodocs'],
  decorators: [
    (Story) => (
      <div className="min-h-screen bg-muted/30 p-6">
        <div className="w-72">
          <Story />
        </div>
      </div>
    ),
  ],
  args: {
    session: SESSION,
    isActive: true,
    isSelected: false,
    isBulkMode: false,
    isMenuOpen: false,
    isSingleConfirm: false,
    deleteLabel: TEXT.delete,
    confirmApproveLabel: TEXT.confirmApprove,
    cancelLabel: TEXT.cancel,
    onSelectSession: () => undefined,
    onToggleSessionSelection: () => undefined,
    onOpenMenu: () => undefined,
    onCloseMenu: () => undefined,
    onRequestDelete: () => undefined,
    onConfirmDelete: () => undefined,
    onCancelDelete: () => undefined,
  },
} satisfies Meta<typeof InterviewReplayListItem>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Selected: Story = {
  args: {
    isBulkMode: true,
    isSelected: true,
  },
};

export const Confirming: Story = {
  args: {
    isMenuOpen: true,
    isSingleConfirm: true,
  },
};
