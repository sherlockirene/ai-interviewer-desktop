// Storybook stories for InterviewReplayMetaEditor.
import type { Meta, StoryObj } from '@storybook/react-vite';

import { ThemeScope } from 'renderer/shared/ui/theme/ThemeScope';
import { InterviewReplayMetaEditor } from '../detail/InterviewReplayMetaEditor';

const TEXT = {
  header: {
    titleLabel: 'Interview title',
    export: 'Export',
    end: 'End Interview',
  },
  form: {
    description: 'Description',
    interviewer: 'Interviewer',
    tags: 'Tags',
    tagsHint: 'Comma-separated',
    toggleLabel: 'Details',
    expand: 'Show details',
    collapse: 'Hide details',
  },
};

const SESSION = {
  id: 'session-1',
  title: 'Interview 2024-06-10',
  description: 'Frontend interview focusing on React.',
  interviewer: 'Alex',
  startedAt: Date.now() - 1_000_000,
  endedAt: null,
  tags: ['frontend', 'react'],
  metadata: {},
};

const meta = {
  title: 'Renderer/Components/InterviewReplay/InterviewReplayMetaEditor',
  component: InterviewReplayMetaEditor,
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
        <div className="w-full max-w-[520px]">
          <Story />
        </div>
      </ThemeScope>
    ),
  ],
  args: {
    session: SESSION,
    text: TEXT,
    onUpdateSession: () => undefined,
  },
} satisfies Meta<typeof InterviewReplayMetaEditor>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};
