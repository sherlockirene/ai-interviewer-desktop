// Storybook stories for HeaderBar controls.
import type { Meta, StoryObj } from '@storybook/react-vite';
import { MemoryRouter } from 'react-router-dom';

import { HeaderBar } from '../HeaderBar';

const meta = {
  title: 'Renderer/Components/HeaderBar/HeaderBar',
  component: HeaderBar,
  tags: ['autodocs'],
  decorators: [
    (Story) => (
      <MemoryRouter>
        <div className="min-h-screen bg-muted/30 p-6">
          <Story />
        </div>
      </MemoryRouter>
    ),
  ],
  args: {
    title: 'Interview Overlay',
    description: 'Capture questions and review generated answers in one view.',
    appNavItems: [
      { to: '/', label: 'Interview' },
      { to: '/settings', label: 'Settings' },
      { to: '/about', label: 'About' },
    ],
    navigationItems: ['Cards', 'History', 'Export', 'Settings'],
  },
} satisfies Meta<typeof HeaderBar>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};
