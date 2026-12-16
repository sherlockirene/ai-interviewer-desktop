import type { Meta, StoryObj } from '@storybook/react-vite';
// Storybook states for recovering unbound local audio evidence.
import { fn } from 'storybook/test';
import { UnboundAudioRecoveryPanel } from '../UnboundAudioRecoveryPanel';

const meta = {
  title:
    'Renderer/Components/InterviewReplay/ReplayReview/UnboundAudioRecoveryPanel',
  component: UnboundAudioRecoveryPanel,
  args: {
    cardId: 'card-1',
    onOverlayAction: fn(),
  },
} satisfies Meta<typeof UnboundAudioRecoveryPanel>;

export default meta;
type Story = StoryObj<typeof meta>;

export const WithRecoverableAudio: Story = {
  args: {
    playbackStateBySegmentId: {
      'segment-1': { status: 'playing', progress: 0.35 },
    },
    segments: [
      {
        segmentId: 'segment-1',
        audioParty: 'local',
        semanticRole: 'candidate_answer_source',
        reason: 'missing_active_card',
        durationSec: 12,
        effectiveSpeechSec: 8,
        storageRef: 'audio://segment-1',
        capturedAt: 100,
        unboundAt: 110,
        captureConfig: {},
        processingState: { status: 'ready' },
      },
    ],
  },
};

export const Empty: Story = { args: { segments: [] } };
