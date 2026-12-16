// Storybook stories for Modal.
import type { Meta, StoryObj } from '@storybook/react-vite';

import { Modal } from '../Modal';

const meta = {
  title: 'Renderer/Components/Modal',
  component: Modal,
  tags: ['autodocs'],
  args: {
    isOpen: true,
    title: 'Modal Title',
    ariaLabel: 'Example modal',
    closeLabel: 'Close modal',
    onClose: () => undefined,
    children: (
      <div className="space-y-3 text-sm text-foreground">
        <p className="select-text">
          Modal content goes here. Use this area for embedded pages.
        </p>
        <div className="rounded-md border border-border/60 bg-muted/30 p-3">
          <p className="select-text text-xs text-muted-foreground">
            Example section content.
          </p>
        </div>
      </div>
    ),
  },
} satisfies Meta<typeof Modal>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};
