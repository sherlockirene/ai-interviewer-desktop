// Storybook stories for InterviewReplayListFilters.
import type { Meta, StoryObj } from '@storybook/react-vite';

import { InterviewReplayListFilters } from '../list/InterviewReplayListFilters';

const TEXT = {
  searchLabel: 'Search interviews',
  searchPlaceholder: 'Search sessions',
  selectAll: 'Select all sessions',
  clear: 'Clear selection',
  delete: 'Delete selected sessions',
  cancel: 'Cancel delete',
  confirmApprove: 'Confirm delete',
  pendingSingle: 'Delete this session?',
  pendingMultiple: 'Delete 2 sessions?',
};

const meta = {
  title: 'Renderer/Components/InterviewReplay/InterviewReplayListFilters',
  component: InterviewReplayListFilters,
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
    query: '',
    searchLabel: TEXT.searchLabel,
    searchPlaceholder: TEXT.searchPlaceholder,
    isBulkMode: false,
    selectedSessionIds: [],
    selectedCount: 0,
    isBulkConfirm: false,
    pendingLabel: TEXT.pendingSingle,
    selectAllLabel: TEXT.selectAll,
    clearLabel: TEXT.clear,
    deleteLabel: TEXT.delete,
    cancelLabel: TEXT.cancel,
    confirmApproveLabel: TEXT.confirmApprove,
    onQueryChange: () => undefined,
    onSelectAllSessions: () => undefined,
    onClearSelection: () => undefined,
    onRequestDelete: () => undefined,
    onConfirmDelete: () => undefined,
    onCancelDelete: () => undefined,
  },
} satisfies Meta<typeof InterviewReplayListFilters>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const BulkMode: Story = {
  args: {
    isBulkMode: true,
    selectedCount: 2,
    selectedSessionIds: ['session-1', 'session-2'],
  },
};

export const Confirming: Story = {
  args: {
    isBulkMode: true,
    selectedCount: 2,
    selectedSessionIds: ['session-1', 'session-2'],
    isBulkConfirm: true,
    pendingLabel: TEXT.pendingMultiple,
  },
};
