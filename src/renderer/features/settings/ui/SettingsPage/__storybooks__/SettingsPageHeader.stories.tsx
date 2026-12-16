// Storybook stories for SettingsPageHeader.
import type { Meta, StoryObj } from '@storybook/react-vite';
import { MemoryRouter } from 'react-router-dom';

import { SettingsPageHeader } from '../sections/common/ui/SettingsPageHeader';

const meta = {
  title: 'Components/SettingsPage/SettingsPageHeader',
  component: SettingsPageHeader,
  decorators: [
    Story => (
      <MemoryRouter>
        <Story />
      </MemoryRouter>
    ),
  ],
  args: {
    title: 'Settings',
    description:
      'Configure providers and defaults before starting an interview.',
  },
} satisfies Meta<typeof SettingsPageHeader>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};
