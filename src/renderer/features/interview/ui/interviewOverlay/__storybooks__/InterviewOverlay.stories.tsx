// Storybook stories for the InterviewOverlay UI states.
import type { Meta, StoryObj } from '@storybook/react-vite';

import type { CardViewModel } from 'renderer/application/types/InterviewApplicationTypes';
import { InterviewOverlay } from 'renderer/features/interview/ui';

const CARD_TEXT = {
  one: 'Explain the trade-offs between REST and GraphQL.',
  two: 'How would you design a feature flag system?',
  three: 'Describe an approach to rate limiting in a gateway.',
};

const CARD_ANSWERS = [
  {
    summary: 'Balance flexibility with cacheability and tooling maturity.',
    keyPoints: [
      'REST favors cacheable endpoints and stable contracts.',
      'GraphQL reduces overfetching with typed schemas.',
    ],
    explanation: 'Pick based on client diversity and operational constraints.',
  },
  {
    summary: 'Use targeted rollouts with audit-ready configurations.',
    keyPoints: [
      'Store flags centrally with rollout rules.',
      'Enable kill switches for rapid rollback.',
    ],
    explanation: 'Start with simple percentage rollouts and grow to targeting.',
  },
  {
    summary: 'Combine token buckets with shared counters for scale.',
    keyPoints: ['Use Redis for atomic increments.', 'Apply burst limits.'],
    explanation: 'Protect upstream services while allowing short bursts.',
  },
];

const SAMPLE_CARD_DEFINITIONS: Array<Omit<CardViewModel, 'isActive'>> = [
  { cardId: 'card-1', questionText: CARD_TEXT.one, answer: CARD_ANSWERS[0] },
  { cardId: 'card-2', questionText: CARD_TEXT.two, answer: CARD_ANSWERS[1] },
  {
    cardId: 'card-3',
    questionText: CARD_TEXT.three,
    answer: CARD_ANSWERS[2],
  },
];

const DEFAULT_ACTIVE_CARD_ID = SAMPLE_CARD_DEFINITIONS[0].cardId;

const INITIAL_CARD_VIEW_MODELS: CardViewModel[] = [
  { cardId: 'card-1', questionText: CARD_TEXT.one, isActive: true },
];

const BUILD_CARDS = (activeCardId: string | null): CardViewModel[] =>
  SAMPLE_CARD_DEFINITIONS.map(card => ({
    ...card,
    isActive: activeCardId === card.cardId,
  }));

const meta = {
  title: 'Renderer/Components/InterviewOverlay/InterviewOverlay',
  component: InterviewOverlay,
  tags: ['autodocs'],
  decorators: [
    Story => (
      <div className="min-h-screen bg-muted/30 p-6">
        <div className="mx-auto w-full max-w-[720px]">
          <Story />
        </div>
      </div>
    ),
  ],
  args: {
    viewState: {
      status: 'idle',
      stt: { status: 'idle' },
      ai: { status: 'idle' },
      cards: {
        all: [],
        activeCardId: null,
        totalCount: 0,
        hasMore: false,
      },
    },
    isAlwaysOnTop: false,
    onUserAction: () => undefined,
  },
} satisfies Meta<typeof InterviewOverlay>;

export default meta;

type Story = StoryObj<typeof meta>;

export const EmptyState: Story = {};

export const EmptyCardEditable: Story = {
  args: {
    viewState: {
      status: 'idle',
      stt: { status: 'idle', finalText: '' },
      ai: { status: 'idle' },
    },
  },
};

export const CardSwitch_Initial: Story = {
  args: {
    viewState: {
      status: 'idle',
      stt: { status: 'idle' },
      ai: { status: 'idle' },
      cards: {
        all: INITIAL_CARD_VIEW_MODELS,
        activeCardId: INITIAL_CARD_VIEW_MODELS[0].cardId,
        totalCount: 0,
        hasMore: false,
      },
    },
  },
};

export const CardSwitch_NextPrev: Story = {
  args: {
    viewState: {
      status: 'generated',
      stt: { status: 'idle' },
      ai: {
        status: 'completed',
        generation: 1,
        question: 'Explain the trade-offs between REST and GraphQL.',
        answer: {
          summary: 'Balance flexibility with cacheability and tooling maturity.',
          keyPoints: [
            'REST favors cacheable endpoints and stable contracts.',
            'GraphQL reduces overfetching with typed schemas.',
          ],
          explanation: 'Pick based on client diversity and operational constraints.',
        },
        performance: {
          totalDurationMs: 2000,
          streamDeltaCount: 0,
          streamFallbackOccurred: false,
        },
      },
      cards: {
        all: BUILD_CARDS(DEFAULT_ACTIVE_CARD_ID),
        activeCardId: DEFAULT_ACTIVE_CARD_ID,
        totalCount: 0,
        hasMore: false,
      },
    },
  },
};

export const CardActions: Story = {
  args: {
    viewState: {
      status: 'generated',
      stt: { status: 'idle' },
      ai: {
        status: 'completed',
        generation: 1,
        question: CARD_TEXT.one,
        answer: CARD_ANSWERS[0],
        performance: {
          totalDurationMs: 2000,
          streamDeltaCount: 0,
          streamFallbackOccurred: false,
        },
      },
      cards: {
        all: BUILD_CARDS(DEFAULT_ACTIVE_CARD_ID),
        activeCardId: DEFAULT_ACTIVE_CARD_ID,
        totalCount: SAMPLE_CARD_DEFINITIONS.length,
        hasMore: false,
      },
    },
  },
};

export const CardSwitch_KeyNavigation: Story = {
  args: {
    cardViewportAutoFocus: true,
    viewState: {
      status: 'generated',
      stt: { status: 'idle' },
      ai: {
        status: 'completed',
        generation: 1,
        question: 'Explain the trade-offs between REST and GraphQL.',
        answer: {
          summary: 'Balance flexibility with cacheability and tooling maturity.',
          keyPoints: [
            'REST favors cacheable endpoints and stable contracts.',
            'GraphQL reduces overfetching with typed schemas.',
          ],
          explanation: 'Pick based on client diversity and operational constraints.',
        },
        performance: {
          totalDurationMs: 2000,
          streamDeltaCount: 0,
          streamFallbackOccurred: false,
        },
      },
      cards: {
        all: BUILD_CARDS(DEFAULT_ACTIVE_CARD_ID),
        activeCardId: DEFAULT_ACTIVE_CARD_ID,
        totalCount: 0,
        hasMore: false,
      },
    },
  },
};

export const CardSwitch_Animation: Story = {
  args: {
    viewState: {
      status: 'generated',
      stt: { status: 'idle' },
      ai: {
        status: 'completed',
        generation: 1,
        question: 'Explain the trade-offs between REST and GraphQL.',
        answer: {
          summary: 'Balance flexibility with cacheability and tooling maturity.',
          keyPoints: [
            'REST favors cacheable endpoints and stable contracts.',
            'GraphQL reduces overfetching with typed schemas.',
          ],
          explanation: 'Pick based on client diversity and operational constraints.',
        },
        performance: {
          totalDurationMs: 2000,
          streamDeltaCount: 0,
          streamFallbackOccurred: false,
        },
      },
      cards: {
        all: BUILD_CARDS(DEFAULT_ACTIVE_CARD_ID),
        activeCardId: DEFAULT_ACTIVE_CARD_ID,
        totalCount: 0,
        hasMore: false,
      },
    },
  },
};

export const ListeningState: Story = {
  args: {
    viewState: {
      status: 'capturing',
      stt: { status: 'listening', partialText: 'Draft answer incoming...' },
      ai: { status: 'idle' },
    },
  },
};

export const QuestionReady: Story = {
  args: {
    viewState: {
      status: 'capturing',
      stt: {
        status: 'listening',
        finalText: 'Explain the difference between a stack and a queue.',
      },
      ai: { status: 'idle' },
    },
  },
};

export const GeneratingAnswer: Story = {
  args: {
    viewState: {
      status: 'awaiting_ai',
      stt: { status: 'listening', finalText: 'Summarize virtual DOM.' },
      ai: {
        status: 'streaming',
        generation: 1,
        question: 'How would you optimize a React list rendering pipeline?',
        cardId: 'card-1',
        partialAnswer: {
          summary: 'Optimizing React lists...',
          keyPoints: [],
          explanation: '',
          fieldStatus: {
            summary: 'streaming',
            keyPoints: 'pending',
            explanation: 'pending',
          },
        },
        stream: {
          phase: 'streaming',
          partialAnswer: {
            summary: 'Optimizing React lists...',
            keyPoints: [],
            explanation: '',
            fieldStatus: {
              summary: 'streaming',
              keyPoints: 'pending',
              explanation: 'pending',
            },
          },
          deltaCount: 1,
          firstDeltaAt: Date.now() - 500,
          lastDeltaAt: Date.now() - 100,
        },
      },
    },
  },
};

export const GeneratingAnswerStreamPartial: Story = {
  args: {
    viewState: {
      status: 'awaiting_ai',
      stt: { status: 'listening', finalText: 'Summarize virtual DOM.' },
      ai: {
        status: 'streaming',
        generation: 1,
        question: 'How would you optimize a React list rendering pipeline?',
        cardId: 'card-1',
        partialAnswer: {
          summary: 'Prioritize virtualization and avoid mounting large DOM trees.',
          keyPoints: [
            'Use windowing for long lists.',
            'Memoize expensive row renderers.',
          ],
          explanation: 'Streaming output is still being composed.',
          fieldStatus: {
            summary: 'done',
            keyPoints: 'streaming',
            explanation: 'streaming',
          },
        },
        stream: {
          phase: 'streaming',
          partialAnswer: {
            summary: 'Prioritize virtualization and avoid mounting large DOM trees.',
            keyPoints: [
              'Use windowing for long lists.',
              'Memoize expensive row renderers.',
            ],
            explanation: 'Streaming output is still being composed.',
            fieldStatus: {
              summary: 'done',
              keyPoints: 'streaming',
              explanation: 'streaming',
            },
          },
          deltaCount: 10,
          firstDeltaAt: Date.now() - 2_500,
          lastDeltaAt: Date.now() - 100,
        },
      },
      cards: {
        all: [
          {
            cardId: 'card-1',
            questionText: 'How would you optimize a React list rendering pipeline?',
            isActive: true,
          },
        ],
        activeCardId: 'card-1',
        totalCount: 0,
        hasMore: false,
      },
    },
  },
};

export const StoppedWithPartialRetained: Story = {
  args: {
    viewState: {
      status: 'generated',
      stt: { status: 'idle' },
      ai: {
        status: 'stopped',
        generation: 1,
        question: 'How would you optimize a React list rendering pipeline?',
        cardId: 'card-1',
        answer: {
          summary:
            'Prioritize virtualization and preserve partial answer on stop.',
          keyPoints: [
            'Keep already streamed text after user stop.',
            'Avoid switching to error when cancellation is expected.',
          ],
          explanation:
            'Stopped stream should be treated as usable partial completion.',
        },
        stream: {
          phase: 'cancelled_partial',
          partialAnswer: {
            summary:
              'Prioritize virtualization and preserve partial answer on stop.',
            keyPoints: [
              'Keep already streamed text after user stop.',
              'Avoid switching to error when cancellation is expected.',
            ],
            explanation:
              'Stopped stream should be treated as usable partial completion.',
            fieldStatus: {
              summary: 'done',
              keyPoints: 'done',
              explanation: 'done',
            },
          },
          deltaCount: 15,
          firstDeltaAt: Date.now() - 3_000,
          lastDeltaAt: Date.now() - 200,
        },
        performance: {
          totalDurationMs: 3000,
          firstTokenLatencyMs: 500,
          streamDeltaCount: 15,
          streamFallbackOccurred: false,
        },
      },
      cards: {
        all: [
          {
            cardId: 'card-1',
            questionText:
              'How would you optimize a React list rendering pipeline?',
            isActive: true,
          },
        ],
        activeCardId: 'card-1',
        totalCount: 0,
        hasMore: false,
      },
    },
  },
};

export const GeneratingAnswerStreamFallback: Story = {
  args: {
    viewState: {
      status: 'awaiting_ai',
      stt: { status: 'listening', finalText: 'Summarize virtual DOM.' },
      ai: {
        status: 'streaming',
        generation: 1,
        question: 'How would you optimize a React list rendering pipeline?',
        cardId: 'card-1',
        partialAnswer: {
          summary: 'Stream degraded and switched to stable completion mode.',
          keyPoints: [
            'Existing tokens are preserved.',
            'Final answer will complete in batch.',
          ],
          explanation: '',
          fieldStatus: {
            summary: 'done',
            keyPoints: 'streaming',
            explanation: 'pending',
          },
        },
        stream: {
          phase: 'fallback_batch',
          partialAnswer: {
            summary: 'Stream degraded and switched to stable completion mode.',
            keyPoints: [
              'Existing tokens are preserved.',
              'Final answer will complete in batch.',
            ],
            explanation: '',
            fieldStatus: {
              summary: 'done',
              keyPoints: 'streaming',
              explanation: 'pending',
            },
          },
          deltaCount: 8,
          firstDeltaAt: Date.now() - 3_000,
          lastDeltaAt: Date.now() - 1_200,
          fallbackReason: 'stream_failed',
        },
      },
      cards: {
        all: [
          {
            cardId: 'card-1',
            questionText: 'How would you optimize a React list rendering pipeline?',
            isActive: true,
          },
        ],
        activeCardId: 'card-1',
        totalCount: 0,
        hasMore: false,
      },
    },
  },
};

export const AnswerSuccess: Story = {
  args: {
    viewState: {
      status: 'generated',
      stt: {
        status: 'listening',
        finalText: 'Design a rate limiter for an API gateway.',
      },
      ai: {
        status: 'completed',
        generation: 1,
        question: 'Design a rate limiter for an API gateway.',
        answer: {
          summary:
            'Use a token bucket with per-client quotas and shared limits.',
          keyPoints: [
            'Track tokens per client and refill at a fixed interval.',
            'Maintain a shared global bucket to protect backend capacity.',
            'Store counters in Redis to coordinate across instances.',
          ],
          explanation:
            'A token bucket allows bursts while enforcing an average rate.\n\n```ts\ninterface Bucket {\n  tokens: number;\n  lastRefill: number;\n}\n\nfunction refill(bucket: Bucket, rate: number, capacity: number) {\n  const now = Date.now();\n  const delta = now - bucket.lastRefill;\n  const refillTokens = Math.floor((delta / 1000) * rate);\n  bucket.tokens = Math.min(capacity, bucket.tokens + refillTokens);\n  bucket.lastRefill = now;\n}\n```\n\nStore each bucket in Redis for horizontal scaling and atomic updates.',
        },
        performance: {
          totalDurationMs: 3000,
          streamDeltaCount: 0,
          streamFallbackOccurred: false,
        },
      },
    },
  },
};

export const CardDataBinding: Story = {
  args: {
    viewState: {
      status: 'generated',
      stt: {
        status: 'idle',
        finalText: 'What is a closure in JavaScript?',
      },
      ai: {
        status: 'completed',
        generation: 1,
        question: 'What is a closure in JavaScript?',
        answer: {
          summary:
            'A closure is a function that captures variables from its outer scope.',
          keyPoints: [
            'Closures keep references to outer variables.',
            'They enable private state and factory patterns.',
          ],
          explanation:
            'Closures allow inner functions to access variables defined in an outer scope even after the outer function has returned.',
        },
        performance: {
          totalDurationMs: 2000,
          streamDeltaCount: 0,
          streamFallbackOccurred: false,
        },
      },
    },
  },
};

export const ErrorState: Story = {
  args: {
    viewState: {
      status: 'retryable_error',
      stt: {
        status: 'listening',
        finalText: 'Describe a time you resolved a production incident.',
      },
      ai: {
        status: 'failed',
        generation: 1,
        question: 'Describe a time you resolved a production incident.',
        error: {
          type: 'network',
          message: 'Failed to generate answer',
        },
      },
    },
  },
};

export const AiTimeout: Story = {
  args: {
    viewState: {
      status: 'retryable_error',
      stt: {
        status: 'listening',
        finalText: 'What are the trade-offs of event sourcing?',
      },
      ai: {
        status: 'failed',
        generation: 1,
        question: 'What are the trade-offs of event sourcing?',
        error: {
          type: 'timeout',
          message: 'Request timed out',
        },
      },
    },
  },
};

export const PermissionDenied: Story = {
  args: {
    viewState: {
      status: 'permission_denied',
      stt: { status: 'idle' },
      ai: { status: 'idle' },
    },
  },
};

export const ProviderNotConfigured: Story = {
  args: {
    viewState: {
      status: 'provider_not_configured',
      stt: { status: 'listening', finalText: 'Explain OAuth flows.' },
      ai: {
        status: 'failed',
        generation: 1,
        question: 'Explain OAuth flows.',
        error: {
          type: 'provider',
          message: 'AI provider not configured',
        },
      },
    },
  },
};

export const FatalError: Story = {
  args: {
    viewState: {
      status: 'fatal_error',
      stt: { status: 'idle' },
      ai: {
        status: 'failed',
        generation: 1,
        question: 'Explain retries.',
        error: {
          type: 'validation',
          message: 'Fatal error occurred',
        },
      },
    },
  },
};
