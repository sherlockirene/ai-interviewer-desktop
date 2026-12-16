import { fn } from 'storybook/test';
import type { Meta, StoryObj } from '@storybook/react-vite';

import { ReplayCardAudioEvidence } from '../ReplayCardAudioEvidence';

const meta = {
  title: 'Renderer/Components/InterviewReplay/ReplayReview/ReplayCardAudioEvidence',
  component: ReplayCardAudioEvidence,
  tags: ['autodocs'],
  decorators: [
    Story => (
      <div className="min-h-screen bg-zinc-950 p-6">
        <div className="mx-auto max-w-3xl">
          <Story />
        </div>
      </div>
    ),
  ],
  args: {
    cardId: 'card-1',
    slot: 'questionSource',
    bindings: {
      questionSource: [
        {
          segmentId: 'question-audio-1',
          audioParty: 'local',
          semanticRole: 'question_source',
          durationSec: 4,
          effectiveSpeechSec: 3,
          storageRef: '/tmp/question.wav',
          capturedAt: 8,
          boundAt: 12,
          captureConfig: { mode: 'device' },
        },
      ],
      candidateAnswerSource: [],
    },
    onOverlayAction: fn(),
  },
} satisfies Meta<typeof ReplayCardAudioEvidence>;

export default meta;

type Story = StoryObj<typeof meta>;

export const QuestionEvidence: Story = {};

export const CompactQuestionEvidence: Story = {
  args: {
    compact: true,
    collapsedByDefault: true,
  },
};

export const CandidateAnswerEvidence: Story = {
  args: {
    slot: 'candidateAnswerSource',
    bindings: {
      questionSource: [],
      candidateAnswerSource: [
        {
          segmentId: 'answer-audio-1',
          audioParty: 'remote',
          semanticRole: 'candidate_answer_source',
          durationSec: 5,
          effectiveSpeechSec: 4,
          storageRef: '/tmp/answer.wav',
          capturedAt: 8,
          boundAt: 12,
          captureConfig: { mode: 'device' },
        },
      ],
    },
  },
};
