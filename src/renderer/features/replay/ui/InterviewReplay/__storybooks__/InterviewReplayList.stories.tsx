// Storybook stories for InterviewReplayList.
import type { Meta, StoryObj } from '@storybook/react-vite';

import { InterviewReplayList } from '../core/InterviewReplayList';

const meta = {
  title: 'Renderer/Components/InterviewRepl../core/InterviewReplayList',
  component: InterviewReplayList,
  tags: ['autodocs'],
  decorators: [
    Story => (
      <div className="min-h-screen bg-muted/30 p-6">
        <div className="h-130 w-72">
          <Story />
        </div>
      </div>
    ),
  ],
  args: {
    sessions: [
      {
        id: 'session-1',
        title: 'Interview 2024-06-10',
        description: '',
        interviewer: 'Alex',
        startedAt: Date.now() - 1_000_000,
        endedAt: null,
        tags: ['frontend'],
        metadata: {},
      },
      {
        id: 'session-2',
        title: 'Interview 2024-06-01',
        description: '',
        interviewer: '',
        startedAt: Date.now() - 2_000_000,
        endedAt: null,
        tags: ['backend'],
        metadata: {},
      },
    ],
    selectedSessionId: 'session-1',
    query: '',
    onQueryChange: () => undefined,
    isCollapsed: false,
    onCollapse: () => undefined,
    onExpand: () => undefined,
    onCreateSession: () => undefined,
    navItems: [
      { id: 'settings', label: 'Settings' },
      { id: 'about', label: 'About' },
    ],
    onNavSelect: () => undefined,
    onSelectSession: () => undefined,
    isBulkMode: false,
    selectedSessionIds: [],
    pendingDeleteIds: [],
    openMenuSessionId: null,
    onToggleBulkMode: () => undefined,
    onToggleSessionSelection: () => undefined,
    onSelectAllSessions: () => undefined,
    onClearSelection: () => undefined,
    onOpenMenu: () => undefined,
    onCloseMenu: () => undefined,
    onRequestDelete: () => undefined,
    onConfirmDelete: () => undefined,
    onCancelDelete: () => undefined,
    onLoadMoreSessions: () => undefined,
    onRetryLoadSessions: () => undefined,
    sessionsHasMore: false,
    sessionsStatus: 'ready',
    interviewMode: 'interviewee',
    onInterviewModeChange: () => undefined,
  },
} satisfies Meta<typeof InterviewReplayList>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Empty: Story = {
  args: {
    sessions: [],
    selectedSessionId: null,
  },
};

export const Loading: Story = {
  args: {
    sessions: [],
    selectedSessionId: null,
    sessionsStatus: 'loading',
  },
};

export const LoadError: Story = {
  args: {
    sessions: [],
    selectedSessionId: null,
    sessionsStatus: 'error',
  },
};

export const BulkMode: Story = {
  args: {
    isBulkMode: true,
    selectedSessionIds: ['session-1'],
  },
};

export const InterviewerMode: Story = {
  args: {
    interviewMode: 'interviewer',
  },
};

export const ModeLockedWhileSttListening: Story = {
  args: {
    interviewModeLocked: true,
  },
};

export const PendingDelete: Story = {
  args: {
    isBulkMode: true,
    pendingDeleteIds: ['session-1', 'session-2'],
  },
};

export const SingleDeleteConfirm: Story = {
  args: {
    openMenuSessionId: 'session-1',
    pendingDeleteIds: ['session-1'],
  },
};
