// Storybook stories for UpdateProgressDialog update-state variants.
import type { Meta, StoryObj } from '@storybook/react-vite';

import { ThemeScope } from 'renderer/shared/ui/theme/ThemeScope';
import { UpdateProgressDialog } from '../list/UpdateProgressDialog';

const NOOP = () => undefined;

const meta = {
  title: 'Renderer/Components/InterviewReplay/UpdateProgressDialog',
  component: UpdateProgressDialog,
  tags: ['autodocs'],
  decorators: [
    (Story, context) => (
      <ThemeScope
        preferences={{
          mode: context.globals.darkMode === 'light' ? 'light' : 'dark',
          accent: 'mint',
        }}
        className="min-h-screen p-6"
      >
        <Story />
      </ThemeScope>
    ),
  ],
  args: {
    isOpen: true,
    updateBadge: {
      label: 'Update Available - v0.0.29',
      ariaLabel: 'Download Update',
      onClick: NOOP,
      status: 'available',
    },
    onClose: NOOP,
  },
} satisfies Meta<typeof UpdateProgressDialog>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Available: Story = {
  args: {
    updateState: {
      status: 'available',
      version: '0.0.29',
      currentVersion: '0.0.27',
    },
  },
};

export const Downloading: Story = {
  args: {
    updateState: {
      status: 'downloading',
      percent: 42,
      transferredBytes: 42 * 1024 * 1024,
      totalBytes: 100 * 1024 * 1024,
      version: '0.0.29',
      currentVersion: '0.0.27',
    },
    updateBadge: {
      label: 'Updating... 42%',
      ariaLabel: 'Downloading update',
      onClick: NOOP,
      disabled: true,
      status: 'downloading',
    },
  },
};

export const Downloaded: Story = {
  args: {
    updateState: {
      status: 'downloaded',
      version: '0.0.29',
      currentVersion: '0.0.27',
    },
    updateBadge: {
      label: 'Update Ready - v0.0.29',
      ariaLabel: 'Install Update',
      onClick: NOOP,
      status: 'downloaded',
    },
  },
};

export const UpdateError: Story = {
  args: {
    updateState: {
      status: 'error',
      message: 'download_failed',
      currentVersion: '0.0.27',
    },
    updateBadge: {
      label: 'Update Failed',
      ariaLabel: 'Retry',
      onClick: NOOP,
      status: 'error',
    },
  },
};
