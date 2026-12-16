// @vitest-environment jsdom
import { act } from 'react';
import { useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { InterviewViewState } from
  'renderer/application/types/InterviewApplicationTypes';
import {
  type UseInterviewOverlayCardsResult,
  useInterviewOverlayCards,
} from '../useInterviewOverlayCards';

const mountedRoots: ReturnType<typeof createRoot>[] = [];

const baseViewState: InterviewViewState = {
  status: 'idle',
  stt: { status: 'idle' },
  ai: { status: 'idle' },
  cards: {
    all: [],
    activeCardId: null,
    totalCount: 0,
    hasMore: false,
  },
};

describe('useInterviewOverlayCards', () => {
  afterEach(() => {
    for (const root of mountedRoots.splice(0)) {
      act(() => {
        root.unmount();
      });
    }
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  it('defaults to the latest card when active card is missing', async () => {
    const onUserAction = vi.fn();
    const snapshot: { current: UseInterviewOverlayCardsResult | null } = {
      current: null,
    };

    const viewState: InterviewViewState = {
      ...baseViewState,
      cards: {
        activeCardId: null,
        totalCount: 0,
        hasMore: false,
        all: [
          {
            cardId: 'card-1',
            questionText: 'Q1',
            isActive: false,
          },
          {
            cardId: 'card-2',
            questionText: 'Q2',
            isActive: false,
          },
          {
            cardId: 'card-3',
            questionText: 'Q3',
            isActive: false,
          },
        ],
      },
    };

    const Host = () => {
      const result = useInterviewOverlayCards({ viewState, onUserAction, aiState: viewState.ai });
      useEffect(() => {
        snapshot.current = result;
      }, [result]);
      return null;
    };

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    await act(async () => {
      root.render(<Host />);
      await Promise.resolve();
    });

    expect(snapshot.current?.activeCardIndex).toBe(2);
    expect(snapshot.current?.activeCardId).toBe('card-3');
    expect(snapshot.current?.activeQuestionText).toBe('Q3');
  });

  it('derives timeline status markers from QA lifecycle', async () => {
    const onUserAction = vi.fn();
    const snapshot: { current: UseInterviewOverlayCardsResult | null } = {
      current: null,
    };

    const viewState: InterviewViewState = {
      ...baseViewState,
      ai: {
        status: 'streaming',
        generation: 1,
        question: 'Q2',
        cardId: 'card-2',
        partialAnswer: {
          summary: 'partial',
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
            summary: 'partial',
            keyPoints: [],
            explanation: '',
            fieldStatus: {
              summary: 'streaming',
              keyPoints: 'pending',
              explanation: 'pending',
            },
          },
          deltaCount: 5,
          firstDeltaAt: Date.now() - 1000,
          lastDeltaAt: Date.now() - 100,
        },
      },
      cards: {
        activeCardId: 'card-2',
        totalCount: 0,
        hasMore: false,
        all: [
          {
            cardId: 'card-1',
            questionText: 'Q1',
            isActive: false,
            answer: {
              summary: 'done',
              keyPoints: [],
              explanation: 'done',
            },
          },
          {
            cardId: 'card-2',
            questionText: 'Q2',
            isActive: true,
          },
          {
            cardId: 'card-3',
            questionText: 'Q3',
            isActive: false,
          },
        ],
      },
    };

    const Host = () => {
      const result = useInterviewOverlayCards({ viewState, onUserAction, aiState: viewState.ai });
      useEffect(() => {
        snapshot.current = result;
      }, [result]);
      return null;
    };

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    await act(async () => {
      root.render(<Host />);
      await Promise.resolve();
    });

    expect(snapshot.current?.timelineItems).toEqual([
      {
        cardId: 'card-1',
        status: 'done',
        absoluteIndex: 1,
      },
      {
        cardId: 'card-2',
        status: 'generating',
        absoluteIndex: 2,
      },
      {
        cardId: 'card-3',
        status: 'idle',
        absoluteIndex: 3,
      },
    ]);
  });

  it('marks cancelled streaming card as partial instead of done', async () => {
    const onUserAction = vi.fn();
    const snapshot: { current: UseInterviewOverlayCardsResult | null } = {
      current: null,
    };

    const viewState: InterviewViewState = {
      ...baseViewState,
      ai: {
        status: 'stopped',
        generation: 1,
        question: 'Q2',
        cardId: 'card-2',
        answer: {
          summary: 'partial summary',
          keyPoints: [],
          explanation: '',
        },
        stream: {
          phase: 'cancelled_partial',
          partialAnswer: {
            summary: 'partial summary',
            keyPoints: [],
            explanation: '',
            fieldStatus: {
              summary: 'done',
              keyPoints: 'done',
              explanation: 'done',
            },
          },
          deltaCount: 5,
          firstDeltaAt: Date.now() - 1000,
          lastDeltaAt: Date.now() - 100,
        },
        performance: {
          totalDurationMs: 1000,
          streamDeltaCount: 5,
          streamFallbackOccurred: false,
        },
      },
      cards: {
        activeCardId: 'card-2',
        totalCount: 0,
        hasMore: false,
        all: [
          {
            cardId: 'card-1',
            questionText: 'Q1',
            isActive: false,
            answer: {
              summary: 'done',
              keyPoints: [],
              explanation: 'done',
            },
          },
          {
            cardId: 'card-2',
            questionText: 'Q2',
            isActive: true,
            answer: {
              summary: 'partial summary',
              keyPoints: [],
              explanation: '',
            },
          },
        ],
      },
    };

    const Host = () => {
      const result = useInterviewOverlayCards({ viewState, onUserAction, aiState: viewState.ai });
      useEffect(() => {
        snapshot.current = result;
      }, [result]);
      return null;
    };

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    await act(async () => {
      root.render(<Host />);
      await Promise.resolve();
    });

    expect(snapshot.current?.timelineItems).toEqual([
      {
        cardId: 'card-1',
        status: 'done',
        absoluteIndex: 1,
      },
      {
        cardId: 'card-2',
        status: 'partial',
        absoluteIndex: 2,
      },
    ]);
  });

  it('marks card as done when lite answerStatus is done without full answer payload', async () => {
    const onUserAction = vi.fn();
    const snapshot: { current: UseInterviewOverlayCardsResult | null } = {
      current: null,
    };

    const viewState: InterviewViewState = {
      ...baseViewState,
      cards: {
        activeCardId: 'card-2',
        totalCount: 0,
        hasMore: false,
        all: [
          {
            cardId: 'card-1',
            questionText: 'Q1',
            isActive: false,
            answerStatus: 'done',
          },
          {
            cardId: 'card-2',
            questionText: 'Q2',
            isActive: true,
          },
        ],
      },
    };

    const Host = () => {
      const result = useInterviewOverlayCards({ viewState, onUserAction, aiState: viewState.ai });
      useEffect(() => {
        snapshot.current = result;
      }, [result]);
      return null;
    };

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    await act(async () => {
      root.render(<Host />);
      await Promise.resolve();
    });

    expect(snapshot.current?.timelineItems).toEqual([
      {
        cardId: 'card-1',
        status: 'done',
        absoluteIndex: 1,
      },
      {
        cardId: 'card-2',
        status: 'idle',
        absoluteIndex: 2,
      },
    ]);
  });

  it('falls back to active card for cancelled_partial when ai cardId is missing', async () => {
    const onUserAction = vi.fn();
    const snapshot: { current: UseInterviewOverlayCardsResult | null } = {
      current: null,
    };

    const viewState: InterviewViewState = {
      ...baseViewState,
      ai: {
        status: 'stopped',
        generation: 1,
        question: 'Q2',
        answer: {
          summary: 'partial summary',
          keyPoints: [],
          explanation: '',
        },
        stream: {
          phase: 'cancelled_partial',
          partialAnswer: {
            summary: 'partial summary',
            keyPoints: [],
            explanation: '',
            fieldStatus: {
              summary: 'done',
              keyPoints: 'done',
              explanation: 'done',
            },
          },
          deltaCount: 5,
          firstDeltaAt: Date.now() - 1000,
          lastDeltaAt: Date.now() - 100,
        },
        performance: {
          totalDurationMs: 1000,
          streamDeltaCount: 5,
          streamFallbackOccurred: false,
        },
      },
      cards: {
        activeCardId: 'card-2',
        totalCount: 0,
        hasMore: false,
        all: [
          {
            cardId: 'card-1',
            questionText: 'Q1',
            isActive: false,
            answer: {
              summary: 'done',
              keyPoints: [],
              explanation: 'done',
            },
          },
          {
            cardId: 'card-2',
            questionText: 'Q2',
            isActive: true,
            answer: {
              summary: 'partial summary',
              keyPoints: [],
              explanation: '',
            },
          },
        ],
      },
    };

    const Host = () => {
      const result = useInterviewOverlayCards({ viewState, onUserAction, aiState: viewState.ai });
      useEffect(() => {
        snapshot.current = result;
      }, [result]);
      return null;
    };

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    await act(async () => {
      root.render(<Host />);
      await Promise.resolve();
    });

    expect(snapshot.current?.timelineItems).toEqual([
      {
        cardId: 'card-1',
        status: 'done',
        absoluteIndex: 1,
      },
      {
        cardId: 'card-2',
        status: 'partial',
        absoluteIndex: 2,
      },
    ]);
  });

  it('keeps historical partial status when ai stream state is no longer active', async () => {
    const onUserAction = vi.fn();
    const snapshot: { current: UseInterviewOverlayCardsResult | null } = {
      current: null,
    };

    const viewState = {
      ...baseViewState,
      ai: { status: 'idle' },
      cards: {
        activeCardId: 'card-2',
        totalCount: 0,
        hasMore: false,
        all: [
          {
            cardId: 'card-1',
            questionText: 'Q1',
            isActive: false,
            answer: {
              summary: 'done',
              keyPoints: [],
              explanation: 'done',
            },
            answerStatus: 'done',
          },
          {
            cardId: 'card-2',
            questionText: 'Q2',
            isActive: true,
            answer: {
              summary: 'partial summary',
              keyPoints: [],
              explanation: '',
            },
            answerStatus: 'partial',
          },
        ],
      },
    } as unknown as InterviewViewState;

    const Host = () => {
      const result = useInterviewOverlayCards({ viewState, onUserAction, aiState: viewState.ai });
      useEffect(() => {
        snapshot.current = result;
      }, [result]);
      return null;
    };

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    await act(async () => {
      root.render(<Host />);
      await Promise.resolve();
    });

    expect(snapshot.current?.timelineItems).toEqual([
      {
        cardId: 'card-1',
        status: 'done',
        absoluteIndex: 1,
      },
      {
        cardId: 'card-2',
        status: 'partial',
        absoluteIndex: 2,
      },
    ]);
  });

  it('treats reasoning-only cancelled stream as partial timeline status', async () => {
    const onUserAction = vi.fn();
    const snapshot: { current: UseInterviewOverlayCardsResult | null } = {
      current: null,
    };

    const viewState: InterviewViewState = {
      ...baseViewState,
      ai: {
        status: 'stopped',
        generation: 1,
        question: 'Q2',
        cardId: 'card-2',
        answer: {
          summary: '',
          keyPoints: [],
          explanation: '',
          reasoning: 'reasoning only',
        },
        stream: {
          phase: 'cancelled_partial',
          partialAnswer: {
            summary: '',
            keyPoints: [],
            explanation: '',
            reasoning: 'reasoning only',
            fieldStatus: {
              summary: 'done',
              keyPoints: 'done',
              explanation: 'done',
              reasoning: 'done',
            },
          },
          deltaCount: 5,
          firstDeltaAt: Date.now() - 1000,
          lastDeltaAt: Date.now() - 100,
        },
        performance: {
          totalDurationMs: 1000,
          streamDeltaCount: 5,
          streamFallbackOccurred: false,
        },
      },
      cards: {
        activeCardId: 'card-2',
        totalCount: 0,
        hasMore: false,
        all: [
          {
            cardId: 'card-1',
            questionText: 'Q1',
            isActive: false,
            answer: {
              summary: 'done',
              keyPoints: [],
              explanation: 'done',
            },
          },
          {
            cardId: 'card-2',
            questionText: 'Q2',
            isActive: true,
            answer: {
              summary: '',
              keyPoints: [],
              explanation: '',
              reasoning: 'reasoning only',
            },
          },
        ],
      },
    };

    const Host = () => {
      const result = useInterviewOverlayCards({ viewState, onUserAction, aiState: viewState.ai });
      useEffect(() => {
        snapshot.current = result;
      }, [result]);
      return null;
    };

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    await act(async () => {
      root.render(<Host />);
      await Promise.resolve();
    });

    expect(snapshot.current?.timelineItems).toEqual([
      {
        cardId: 'card-1',
        status: 'done',
        absoluteIndex: 1,
      },
      {
        cardId: 'card-2',
        status: 'partial',
        absoluteIndex: 2,
      },
    ]);
  });

  it('shows done status when card has answerStatus=partial but also has answer (regenerate completed)', async () => {
    // Red test: regenerate answer success should show green (done), not yellow (partial)
    const onUserAction = vi.fn();
    const snapshot: { current: UseInterviewOverlayCardsResult | null } = {
      current: null,
    };

    const viewState = {
      ...baseViewState,
      ai: { status: 'idle' },
      cards: {
        activeCardId: 'card-1',
        totalCount: 0,
        hasMore: false,
        all: [
          {
            cardId: 'card-1',
            questionText: 'Q1',
            isActive: true,
            answer: {
              summary: 'regenerated answer',
              keyPoints: ['point 1', 'point 2'],
              explanation: 'explanation',
            },
            answerStatus: 'partial', // regenerate request uses 'partial' status
          },
        ],
      },
    } as unknown as InterviewViewState;

    const Host = () => {
      const result = useInterviewOverlayCards({ viewState, onUserAction, aiState: viewState.ai });
      useEffect(() => {
        snapshot.current = result;
      }, [result]);
      return null;
    };

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    await act(async () => {
      root.render(<Host />);
      await Promise.resolve();
    });

    // When card has both answerStatus='partial' AND answer, should show 'done' (green)
    expect(snapshot.current?.timelineItems).toEqual([
      {
        cardId: 'card-1',
        status: 'done',
        absoluteIndex: 1,
      },
    ]);
  });

  it('does not expose interviewer assessment status to the dock', async () => {
    const snapshot: { current: UseInterviewOverlayCardsResult | null } = {
      current: null,
    };
    const viewState = {
      ...baseViewState,
      cards: {
        activeCardId: 'card-1',
        totalCount: 1,
        hasMore: false,
        all: [
          {
            cardId: 'card-1',
            questionText: 'Q1',
            isActive: true,
            answerStatus: 'done',
            interviewerAssessment: {
              status: 'stale',
              updatedAt: 1,
            },
          },
        ],
      },
    } as unknown as InterviewViewState;
    const Host = () => {
      const result = useInterviewOverlayCards({
        viewState,
        onUserAction: vi.fn(),
        aiState: viewState.ai,
      });
      useEffect(() => {
        snapshot.current = result;
      }, [result]);
      return null;
    };
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    await act(async () => {
      root.render(<Host />);
      await Promise.resolve();
    });

    expect(snapshot.current?.timelineItems).toEqual([
      {
        cardId: 'card-1',
        status: 'done',
        absoluteIndex: 1,
      },
    ]);
  });
});
