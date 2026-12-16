import type { Meta, StoryObj } from '@storybook/react-vite';
import { Text } from '../Text';

const meta: Meta<typeof Text> = {
  title: 'Primitives/Text',
  component: Text,
  parameters: {
    docs: {
      description: {
        component: 'Pure text display component with clearer hierarchy across variants',
      },
    },
  },
  argTypes: {
    variant: {
      control: 'select',
      options: ['hero', 'title', 'subtitle', 'body', 'caption'],
    },
    color: {
      control: 'select',
      options: ['primary', 'secondary', 'muted', 'accent'],
    },
    align: {
      control: 'select',
      options: ['left', 'center', 'right'],
    },
  },
};

export default meta;
type Story = StoryObj<typeof meta>;

export const Variants: Story = {
  render: () => (
    <div className="space-y-4">
      <Text content="Hero Text" variant="hero" />
      <Text content="Title Text" variant="title" />
      <Text content="Subtitle Text" variant="subtitle" />
      <Text content="Body Text" variant="body" />
      <Text content="Caption Text" variant="caption" />
    </div>
  ),
};

export const Colors: Story = {
  render: () => (
    <div className="space-y-2">
      <Text content="Primary" color="primary" />
      <Text content="Secondary" color="secondary" />
      <Text content="Muted" color="muted" />
      <Text content="Accent" color="accent" />
    </div>
  ),
};

export const Truncated: Story = {
  render: () => (
    <div className="w-48">
      <Text
        content="这是一段很长的文本，需要被截断显示"
        truncate
        lines={2}
      />
    </div>
  ),
};

export const EdgeCases: Story = {
  render: () => (
    <div className="space-y-2">
      <Text content="" variant="body" />
      <Text content="Emoji: 👨‍💻 🚀 🎉" variant="body" />
    </div>
  ),
};
