// Storybook stories for InterviewReplayListHeader — update state variants.
import type { Meta, StoryObj } from '@storybook/react-vite';

import { InterviewReplayListHeader } from '../list/InterviewReplayListHeader';

const TEXT = {
  expand: 'Expand interviews',
  collapse: 'Collapse interviews',
  create: 'New interview',
  bulkToggle: 'Toggle selection mode',
};

const NOOP = () => undefined;

const meta = {
  title: 'Renderer/Components/InterviewReplay/InterviewReplayListHeader',
  component: InterviewReplayListHeader,
  tags: ['autodocs'],
  decorators: [
    (Story) => (
      <div className="min-h-screen bg-zinc-950/94 p-6">
        <div className="w-full max-w-md">
          <Story />
        </div>
      </div>
    ),
  ],
  args: {
    isCollapsed: false,
    isBulkMode: false,
    expandLabel: TEXT.expand,
    collapseLabel: TEXT.collapse,
    createLabel: TEXT.create,
    bulkToggleLabel: TEXT.bulkToggle,
    onCollapse: NOOP,
    onExpand: NOOP,
    onCreateSession: NOOP,
    onToggleBulkMode: NOOP,
  },
} satisfies Meta<typeof InterviewReplayListHeader>;

export default meta;

type Story = StoryObj<typeof meta>;

// ── No update ──

export const Default: Story = {};

export const Collapsed: Story = {
  args: { isCollapsed: true },
};

export const BulkMode: Story = {
  args: { isBulkMode: true },
};

// ── Update: Checking ──

export const UpdateChecking: Story = {
  args: {
    updateBadge: {
      label: 'Checking...',
      ariaLabel: 'Checking for updates',
      onClick: NOOP,
      disabled: true,
      status: 'checking',
    },
  },
};

// ── Update: Available ──

export const UpdateAvailable: Story = {
  args: {
    updateBadge: {
      label: 'Update Available — v0.0.29',
      ariaLabel: 'Download Update',
      onClick: NOOP,
      status: 'available',
    },
  },
};

// ── Update: Downloading ──

export const UpdateDownloading: Story = {
  args: {
    updateBadge: {
      label: 'Updating... 42%',
      ariaLabel: 'Downloading update',
      onClick: NOOP,
      disabled: true,
      status: 'downloading',
    },
  },
};

// ── Update: Downloaded ──

export const UpdateDownloaded: Story = {
  args: {
    updateBadge: {
      label: 'Update Ready — v0.0.29',
      ariaLabel: 'Install Update',
      onClick: NOOP,
      status: 'downloaded',
    },
  },
};

// ── Update: Error ──

export const UpdateError: Story = {
  args: {
    updateBadge: {
      label: 'Update Failed',
      ariaLabel: 'Retry',
      onClick: NOOP,
      status: 'error',
    },
  },
};
