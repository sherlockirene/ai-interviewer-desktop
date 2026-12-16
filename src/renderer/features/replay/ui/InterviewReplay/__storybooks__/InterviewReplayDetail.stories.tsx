// Storybook stories for InterviewReplayDetail.
import type { Meta, StoryObj } from '@storybook/react-vite';

import { InterviewReplayDetail } from 'renderer/features/interview/ui';
import type { InterviewViewState } from 'renderer/application/types/InterviewApplicationTypes';

const DEFAULT_CARDS = [
  {
    cardId: 'card-1',
    interviewId: 'session-1',
    questionText: 'How would you optimize rendering performance?',
    answerText: 'Use memoization and avoid unnecessary re-renders.',
    summary: 'Use memoization and batching.',
    keyPoints: ['Memoize expensive components', 'Use virtualization'],
    explanation: 'Break down render paths and profile hotspots.',
    createdAt: Date.now() - 900_000,
    tags: ['performance'],
  },
  {
    cardId: 'card-2',
    interviewId: 'session-1',
    questionText: 'Describe a caching strategy.',
    answerText: 'Introduce layered cache with TTL.',
    summary: 'Layered cache with TTL.',
    keyPoints: ['L1 memory cache', 'L2 Redis cache'],
    explanation: 'Keep invalidation rules clear.',
    createdAt: Date.now() - 800_000,
    tags: ['cache'],
  },
];

const createOverlayViewState = (
  cards: typeof DEFAULT_CARDS
): InterviewViewState => ({
  status: 'idle',
  stt: { status: 'idle' },
  ai: { status: 'idle' },
  cards: {
    all: cards.map(card => ({
      cardId: card.cardId,
      questionText: card.questionText,
      answer: {
        summary: card.summary ?? card.answerText ?? '',
        keyPoints: card.keyPoints ?? [],
        explanation: card.explanation ?? '',
      },
      isActive: card.cardId === cards[0]?.cardId,
    })),
    activeCardId: cards[0]?.cardId ?? null,
    totalCount: cards.length,
    hasMore: false,
  },
});

const meta = {
  title: 'Renderer/Components/InterviewRepl../core/InterviewReplayDetail',
  component: InterviewReplayDetail,
  tags: ['autodocs'],
  decorators: [
    Story => (
      <div className="min-h-screen bg-muted/30 p-6">
        <div className="h-[720px]">
          <Story />
        </div>
      </div>
    ),
  ],
  args: {
    session: {
      id: 'session-1',
      title: 'Interview 2024-06-10',
      description: 'Frontend system design follow-up.',
      interviewer: 'Alex',
      startedAt: Date.now() - 1_000_000,
      endedAt: null,
      tags: ['frontend', 'react'],
      metadata: {},
    },
    overlayViewState: createOverlayViewState(DEFAULT_CARDS),
    isAlwaysOnTop: false,
    showOverlayWhenEmpty: false,
    pendingSttState: 'idle',
    pendingPartialTranscript: null,
    pendingFinalTranscript: null,
    cardQuery: '',
    onCardQueryChange: () => undefined,
    onOverlayAction: () => undefined,
    onResetTranscript: () => undefined,
    onUndoSttAppend: () => undefined,
    onUpdateSession: () => undefined,
  },
} satisfies Meta<typeof InterviewReplayDetail>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Empty: Story = {
  args: {
    session: null,
    overlayViewState: createOverlayViewState([]),
    showOverlayWhenEmpty: true,
  },
};
