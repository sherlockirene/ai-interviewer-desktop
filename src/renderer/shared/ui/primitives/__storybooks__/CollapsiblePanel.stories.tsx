import type { Meta, StoryObj } from '@storybook/react';
import { CollapsiblePanel } from '../CollapsiblePanel';

const meta: Meta<typeof CollapsiblePanel> = {
  title: 'Primitives/CollapsiblePanel',
  component: CollapsiblePanel,
  parameters: {
    docs: {
      description: {
        component: 'Soft-surface collapsible panel with a unified header and content area',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof CollapsiblePanel>;

export const Closed: Story = {
  args: {
    title: 'Panel Title',
    isOpen: false,
    onToggle: () => {},
    children: <p>This content is hidden when closed</p>,
  },
};

export const Open: Story = {
  args: {
    title: 'Panel Title',
    isOpen: true,
    onToggle: () => {},
    children: <p>This content is visible when open</p>,
  },
};

export const WithContent: Story = {
  args: {
    title: 'User Information',
    isOpen: true,
    onToggle: () => {},
    children: (
      <div className="space-y-2">
        <p><strong>Name:</strong> John Doe</p>
        <p><strong>Email:</strong> john@example.com</p>
        <p><strong>Role:</strong> Administrator</p>
        <div className="pt-2 border-t border-zinc-600">
          <p className="text-sm text-zinc-400">Additional details can go here</p>
        </div>
      </div>
    ),
  },
};
