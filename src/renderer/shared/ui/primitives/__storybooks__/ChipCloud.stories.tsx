import type { Meta, StoryObj } from '@storybook/react-vite';
import { ChipCloud } from '../ChipCloud';

const meta: Meta<typeof ChipCloud> = {
  title: 'Primitives/ChipCloud',
  component: ChipCloud,
  parameters: {
    docs: {
      description: {
        component: 'Chip cloud component for displaying tags, skills, or status badges with soft-surface chips',
      },
    },
  },
  argTypes: {
    colorScheme: {
      control: 'select',
      options: ['default', 'skill', 'tag', 'status'],
    },
  },
};

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {
    items: ['React', 'TypeScript', 'Node.js', 'Tailwind CSS'],
  },
};

export const SkillScheme: Story = {
  args: {
    items: ['JavaScript', 'Python', 'Go', 'Rust'],
    colorScheme: 'skill',
  },
};

export const TagScheme: Story = {
  args: {
    items: ['Frontend', 'Backend', 'DevOps', 'Design'],
    colorScheme: 'tag',
  },
};

export const StatusScheme: Story = {
  args: {
    items: ['Active', 'Review', 'Approved'],
    colorScheme: 'status',
  },
};

export const Empty: Story = {
  args: {
    items: [],
  },
};

export const ManyItems: Story = {
  args: {
    items: Array.from({ length: 15 }, (_, i) => `Skill ${i + 1}`),
  },
};
