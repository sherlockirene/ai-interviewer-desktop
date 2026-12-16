// Storybook stories for PendingQuestionTranscriptOverlay.
import type { Meta, StoryObj } from '@storybook/react-vite';
import { PendingQuestionTranscriptOverlay } from '../PendingQuestionTranscriptOverlay';
import { PENDING_QUESTION_PANEL_TEXT } from '../pendingQuestionPanelText';

const meta = {
  title:
    'Renderer/Components/PendingQuestionPanel/PendingQuestionTranscriptOverlay',
  component: PendingQuestionTranscriptOverlay,
  tags: ['autodocs'],
  decorators: [
    Story => (
      <div className="min-h-screen bg-muted/30 p-6">
        <div className="relative w-130">
          <Story />
        </div>
      </div>
    ),
  ],
  args: {
    text: {
      heading: PENDING_QUESTION_PANEL_TEXT.transcript.heading,
      shortcutHint: PENDING_QUESTION_PANEL_TEXT.transcript.shortcutHint,
      status: PENDING_QUESTION_PANEL_TEXT.transcript.status,
      actions: PENDING_QUESTION_PANEL_TEXT.sttActions,
    },
    statusLabel: PENDING_QUESTION_PANEL_TEXT.transcript.status.capturing,
    liveTranscript: 'Explain the trade-offs between REST and GraphQL.',
    activeSttAction: 'overwrite',
    sttActionRef: { current: null },
    onKeyDown: () => undefined,
    onApplyAction: () => undefined,
    onSelectAction: () => undefined,
  },
} satisfies Meta<typeof PendingQuestionTranscriptOverlay>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};
