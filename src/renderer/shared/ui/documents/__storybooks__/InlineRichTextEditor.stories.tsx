// 中文：展示系统提示词与知识正文共用编辑器的紧凑、长文和只读状态。
import type { Meta, StoryObj } from '@storybook/react-vite';
import { InlineRichTextEditor } from '../InlineRichTextEditor';

const meta = {
  title: 'Renderer/Shared/Documents/Inline Rich Text Editor',
  component: InlineRichTextEditor,
  args: {
    onChange: () => undefined,
    onExpandedSave: () => undefined,
    ariaLabel: 'System prompt',
    expandLabel: 'Edit full screen',
    modalTitle: 'Edit system prompt',
    closeLabel: 'Close',
  },
} satisfies Meta<typeof InlineRichTextEditor>;

export default meta;
type Story = StoryObj<typeof meta>;

export const CompactPrompt: Story = {
  args: {
    value: 'You are an interview assistant that returns concise answers.',
    shellTestId: 'prompt-editor-card',
    helperText: 'The AI receives this text before each question.',
  },
};

export const LongDocument: Story = {
  args: {
    ariaLabel: 'Document text',
    expandLabel: 'Edit document full screen',
    modalTitle: 'Edit document',
    value: [
      '# Interview notes',
      '',
      'Use short examples and preserve the original structure.',
      '',
      '- Explain the main tradeoffs.',
      '- Keep code samples intact.',
      '- Summarize the final recommendation.',
    ].join('\n'),
  },
};

export const ReadOnlyDocument: Story = {
  args: {
    ariaLabel: 'Document text',
    expandLabel: 'Edit document full screen',
    modalTitle: 'Edit document',
    value: 'This extracted document is read-only until indexing finishes.',
    readOnly: true,
  },
};
