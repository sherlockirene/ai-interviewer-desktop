// Storybook stories for InterviewReplayCardSearch.
import type { Meta, StoryObj } from '@storybook/react-vite';

import { ThemeScope } from 'renderer/shared/ui/theme/ThemeScope';
import { InterviewReplayCardSearch } from '../detail/InterviewReplayCardSearch';

const meta = {
  title: 'Renderer/Components/InterviewReplay/InterviewReplayCardSearch',
  component: InterviewReplayCardSearch,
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
        <div className="w-full max-w-96">
          <Story />
        </div>
      </ThemeScope>
    ),
  ],
  args: {
    query: '',
    label: 'Search cards',
    placeholder: 'Search cards',
    onChange: () => undefined,
  },
} satisfies Meta<typeof InterviewReplayCardSearch>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};
