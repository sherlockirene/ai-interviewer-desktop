import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';

import type {
  AudioBindingSegment,
  CardAudioBindings,
} from 'renderer/application/domain/replay/audioBindings';
import { CardAudioBindingsSummary } from '../CardAudioBindingsSummary';

const createStatusBindings = (
  /** Story 所展示的单段音频处理状态差异。 */
  overrides: Partial<AudioBindingSegment>
): CardAudioBindings => ({
  questionSource: [],
  candidateAnswerSource: [
    {
      segmentId: 'status-audio-1',
      audioParty: 'local',
      semanticRole: 'candidate_answer_source',
      durationSec: 3,
      effectiveSpeechSec: 2,
      storageRef: '/tmp/status.wav',
      capturedAt: 10,
      boundAt: 20,
      captureConfig: { mode: 'device' },
      ...overrides,
    },
  ],
});

const createStatusSegment = (
  /** Story 所展示的单段音频处理状态差异。 */
  overrides: Partial<AudioBindingSegment>
): AudioBindingSegment =>
  createStatusBindings(overrides).candidateAnswerSource[0];

const meta = {
  title:
    'Renderer/Components/InterviewReplay/ReplayReview/CardAudioBindingsSummary',
  component: CardAudioBindingsSummary,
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
    bindings: {
      questionSource: [
        {
          segmentId: 'question-audio-1',
          audioParty: 'remote',
          semanticRole: 'question_source',
          durationSec: 4,
          effectiveSpeechSec: 3,
          storageRef: '/tmp/question.wav',
          capturedAt: 8,
          boundAt: 12,
          captureConfig: { mode: 'system' },
        },
      ],
      candidateAnswerSource: [
        {
          segmentId: 'local-audio-1',
          audioParty: 'local',
          semanticRole: 'candidate_answer_source',
          durationSec: 3,
          effectiveSpeechSec: 2,
          storageRef: '/tmp/local.wav',
          capturedAt: 10,
          boundAt: 20,
          captureConfig: { mode: 'device' },
        },
      ],
    },
    onPlayAudioBinding: fn(),
    onPauseAudioBinding: fn(),
    onDeleteAudioBinding: fn(),
    onTranscribeAudioBinding: fn(),
    onTranscribePendingAudioBindings: fn(),
    onCancelTranscription: fn(),
  },
} satisfies Meta<typeof CardAudioBindingsSummary>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Bound: Story = {};

export const Processing: Story = {
  args: {
    bindings: createStatusBindings({
      processingState: { status: 'processing' },
    }),
  },
};

export const Ready: Story = {
  args: { bindings: createStatusBindings({}) },
};

export const RawFallback: Story = {
  args: {
    bindings: createStatusBindings({ outputKind: 'raw_fallback' }),
  },
};

export const ProcessingError: Story = {
  args: {
    bindings: createStatusBindings({
      processingState: {
        status: 'error',
        errorCode: 'vad_processing_failed',
      },
    }),
  },
};

export const Playing: Story = {
  args: {
    playbackStateBySegmentId: {
      'local-audio-1': {
        status: 'playing',
        progress: 0.58,
      },
    },
  },
};

export const ReadyToTranscribeOneSegment: Story = {
  args: {
    bindings: createStatusBindings({}),
  },
};

export const PartiallyTranscribed: Story = {
  args: {
    bindings: {
      questionSource: [],
      candidateAnswerSource: [
        createStatusSegment({
          segmentId: 'transcribed-audio',
          transcription: {
            status: 'ready',
            providerId: 'macos',
            text: '已完成的回答片段',
          },
        }),
        createStatusSegment({
          segmentId: 'pending-audio',
        }),
      ],
    },
  },
};

export const Transcribing: Story = {
  args: {
    bindings: createStatusBindings({
      transcription: {
        status: 'transcribing',
        providerId: 'macos',
      },
    }),
    transcriptionState: {
      status: 'transcribing',
      operation: 'transcribe',
      cardId: 'card-1',
      slot: 'candidateAnswerSource',
      segmentId: 'status-audio-1',
      completedSegments: 0,
      totalSegments: 1,
    },
  },
};

export const Retranscribing: Story = {
  args: {
    bindings: createStatusBindings({
      transcription: {
        status: 'transcribing',
        providerId: 'macos',
      },
    }),
    transcriptionState: {
      status: 'transcribing',
      operation: 'retranscribe',
      cardId: 'card-1',
      slot: 'candidateAnswerSource',
      segmentId: 'status-audio-1',
      completedSegments: 0,
      totalSegments: 1,
    },
  },
};

export const InterruptedAfterRestart: Story = {
  args: {
    bindings: createStatusBindings({
      transcription: {
        status: 'transcribing',
        providerId: 'macos',
      },
    }),
    transcriptionState: {
      status: 'idle',
      completedSegments: 0,
      totalSegments: 0,
    },
  },
};

export const SttMustStop: Story = {
  args: {
    sttStatus: 'listening',
  },
};

export const LegacyTranscriptReadyToApply: Story = {
  args: {
    bindings: createStatusBindings({
      transcription: {
        status: 'ready',
        providerId: 'openai',
        text: '历史转写可以继续写入文本区',
      },
    }),
  },
};

export const AppliedToTextArea: Story = {
  args: {
    bindings: createStatusBindings({
      transcription: {
        status: 'ready',
        providerId: 'openai',
        text: '已经写入回答文本区',
        textAppliedAt: 200,
      },
    }),
  },
};

export const ReadyToRestoreOrRetranscribe: Story = {
  args: {
    bindings: createStatusBindings({
      transcription: {
        status: 'ready',
        providerId: 'macos',
        text: '可从缓存恢复，也可以重新调用语音识别',
        textAppliedAt: 200,
      },
    }),
    onRetranscribeAudioBinding: fn(),
  },
};

export const TranscriptionError: Story = {
  args: {
    bindings: createStatusBindings({
      transcription: {
        status: 'error',
        providerId: 'macos',
        errorCode: 'transcription_failed',
      },
    }),
  },
};

export const RetranscriptionErrorWithCache: Story = {
  args: {
    bindings: createStatusBindings({
      transcription: {
        status: 'ready',
        providerId: 'macos',
        text: '旧缓存仍然可以恢复',
        textAppliedAt: 200,
        errorCode: 'provider_unavailable',
      },
    }),
    transcriptionState: {
      status: 'error',
      operation: 'retranscribe',
      cardId: 'card-1',
      slot: 'candidateAnswerSource',
      segmentId: 'status-audio-1',
      completedSegments: 0,
      totalSegments: 1,
      errorCode: 'provider_unavailable',
    },
  },
};

export const Empty: Story = {
  args: {
    bindings: {
      questionSource: [],
      candidateAnswerSource: [],
    },
  },
};
