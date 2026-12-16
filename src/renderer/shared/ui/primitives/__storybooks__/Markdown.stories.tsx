import type { Meta, StoryObj } from '@storybook/react-vite';
import { Markdown } from '../Markdown';

const meta: Meta<typeof Markdown> = {
  title: 'Primitives/Markdown',
  component: Markdown,
  parameters: {
    docs: {
      description: {
        component:
          'Sanitized markdown primitive with inline code and fenced code block rendering.',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof meta>;

export const Normal: Story = {
  args: {
    content:
      '这是一段 **Markdown** 文本。\n\n- 要点 A\n- 要点 B\n\n`inline code`',
  },
};

export const Processing: Story = {
  args: {
    content: '',
    text: {
      placeholder: 'Generating answer...',
    },
  },
};

export const UnsafeInput: Story = {
  args: {
    content:
      "<script>alert('xss')</script>\n\n[bad](javascript:alert('xss'))\n\n```ts\nconst safe = true;\n```",
  },
};
