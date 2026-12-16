import type { Meta, StoryObj } from '@storybook/react';
import { BulletList } from '../BulletList';

const meta: Meta<typeof BulletList> = {
  title: 'Primitives/BulletList',
  component: BulletList,
  parameters: {
    docs: {
      description: {
        component: 'Modern bullet list with subtle markers, theme-aware colors, and expandable overflow support',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {
    items: ['First item with clean typography', 'Second item featuring improved spacing', 'Third item with subtle hover effects'],
  },
};

export const WithMaxVisible: Story = {
  args: {
    items: ['React', 'TypeScript', 'Node.js', 'GraphQL', 'PostgreSQL'],
    maxVisible: 3,
  },
};

export const WithMaxVisibleAndExpand: Story = {
  args: {
    items: ['React', 'TypeScript', 'Node.js', 'GraphQL', 'PostgreSQL'],
    maxVisible: 3,
    onExpandChange: () => {},
  },
};

export const Expanded: Story = {
  args: {
    items: ['React', 'TypeScript', 'Node.js', 'GraphQL', 'PostgreSQL'],
    maxVisible: 3,
    expanded: true,
  },
};

export const CustomRender: Story = {
  args: {
    items: [
      { title: 'Design System', status: 'completed', priority: 'high' },
      { title: 'Component Library', status: 'in progress', priority: 'medium' },
      { title: 'Documentation', status: 'pending', priority: 'low' },
    ],
    renderItem: (item) => {
      const task = item as { title: string; status: string; priority: string };
      const statusColors: Record<string, string> = {
        completed: 'text-emerald-400',
        'in progress': 'text-amber-400',
        pending: 'text-muted-foreground',
      };
      return (
        <div className="flex items-center gap-2">
          <span className="font-medium">{task.title}</span>
          <span className="text-xs text-muted-foreground">•</span>
          <span className={`text-xs ${statusColors[task.status]}`}>{task.status}</span>
        </div>
      );
    },
  },
};

export const LongContent: Story = {
  args: {
    items: [
      'This is a longer piece of content that demonstrates how the list handles multi-line text gracefully with proper alignment and spacing between the bullet marker and the content itself.',
      'Another lengthy item showing that the dot marker stays aligned to the first line while the text flows naturally below.',
      'Short item.',
    ],
  },
};

export const Empty: Story = {
  args: {
    items: [],
  },
};

export const SingleItem: Story = {
  args: {
    items: ['Standalone item'],
  },
};

export const ManyItems: Story = {
  args: {
    items: Array.from({ length: 15 }, (_, i) => `List item ${i + 1}`),
    maxVisible: 8,
    onExpandChange: () => {},
  },
};

export const Interactive: Story = {
  args: {
    items: [
      'Hover over this item to see the dot color change',
      'The dot marker responds to hover state',
      'Each item has subtle interaction feedback',
    ],
  },
};
