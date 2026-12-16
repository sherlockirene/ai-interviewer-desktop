// @vitest-environment jsdom
// 验证复盘视图不会因 QA 流式状态变化而重建无关的问题音频证据节点。
import { act, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { InterviewViewState } from 'renderer/application/types/InterviewApplicationTypes';
import { InterviewReplayDetailView } from '../InterviewReplayDetailView';
import type { InterviewReplayDetailViewProps } from '../InterviewReplayDetailView';
import { createMockSession } from './interviewReplayDetailSessionTestUtils';

const { evidenceSnapshots } = vi.hoisted(() => ({
  evidenceSnapshots: [] as unknown[],
}));

vi.mock('../InterviewReplayOverlaySection', () => ({
  InterviewReplayOverlaySection: (props: {
    questionAudioEvidence?: ReactNode;
  }) => {
    evidenceSnapshots.push(props.questionAudioEvidence);
    return <div data-testid="overlay-section-probe" />;
  },
}));

vi.mock('../InterviewReplayReviewSections', () => ({
  InterviewReplayReviewSections: () => (
    <div data-testid="review-sections-probe" />
  ),
}));

vi.mock('../replayReview/ReplayCardAudioEvidence', () => ({
  ReplayCardAudioEvidence: () => <div data-testid="audio-evidence-probe" />,
}));

const mountedRoots: ReturnType<typeof createRoot>[] = [];

const baseViewState: InterviewViewState = {
  status: 'awaiting_ai',
  stt: { status: 'idle' },
  ai: {
    status: 'streaming',
    cardId: 'card-1',
    generation: 1,
    question: 'Question',
    partialAnswer: {
      summary: '',
      keyPoints: [],
      explanation: '',
      fieldStatus: {
        summary: 'pending',
        keyPoints: 'pending',
        explanation: 'pending',
      },
    },
    stream: {
      phase: 'streaming',
      partialAnswer: {
        summary: '',
        keyPoints: [],
        explanation: '',
        fieldStatus: {
          summary: 'pending',
          keyPoints: 'pending',
          explanation: 'pending',
        },
      },
      deltaCount: 0,
    },
  },
  cards: {
    all: [
      {
        cardId: 'card-1',
        questionText: 'Question',
        isActive: true,
        audioBindings: {
          questionSource: [],
          candidateAnswerSource: [],
        },
      },
    ],
    activeCardId: 'card-1',
    totalCount: 1,
    hasMore: false,
  },
};

const createProps = (
  overlayViewState: InterviewViewState
): InterviewReplayDetailViewProps => {
  const activeCard = overlayViewState.cards?.all[0];
  return {
    session: createMockSession('render-isolation'),
    overlayViewState,
    isAlwaysOnTop: false,
    showOverlayWhenEmpty: false,
    interviewContextEnabled: false,
    cardQuery: '',
    sttBillingSummary: {
      totalAttempts: 0,
      successfulCommits: 0,
      totalSeconds: 0,
    },
    viewMode: 'standard',
    onViewModeChange: vi.fn(),
    onCardQueryChange: vi.fn(),
    onOverlayAction: vi.fn(),
    onUpdateSession: vi.fn(),
    firstQuestionStatus: 'idle',
    activeCard,
    activeCardHeaderContext: { order: 1, questionTitle: 'Question' },
    unboundAudioSegments: [],
    isInterviewerMode: false,
    showReviewPanel: true,
    showCandidateAnswerCard: true,
    showCardReviewCard: false,
    showSessionReviewCard: true,
    sessionReviewButtonText: '生成复盘',
    showCancelReview: false,
    isSessionReviewGenerating: false,
    sessionReviewOutcome: null,
    sessionReviewElapsedSeconds: 0,
    sessionReview: undefined,
    interviewerSessionReview: undefined,
    cardReviewAction: {
      visible: false,
      isGenerating: false,
      onGenerate: vi.fn(),
      onCancel: vi.fn(),
    },
    sessionReviewAction: {
      visible: false,
      isGenerating: false,
      isCandidateNarrativeError: false,
      canGeneratePrimary: false,
      canGenerateSecondary: false,
      onGenerate: vi.fn(),
    },
    onCloseReviewOutcome: vi.fn(),
    onRetryReview: vi.fn(),
  };
};

afterEach(() => {
  for (const root of mountedRoots.splice(0)) {
    act(() => {
      root.unmount();
    });
  }
  document.body.innerHTML = '';
  evidenceSnapshots.length = 0;
});

describe('InterviewReplayDetailView render isolation', () => {
  it('QA 增量更新时复用问题音频证据节点', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);
    const firstProps = createProps(baseViewState);
    const nextViewState: InterviewViewState = {
      ...baseViewState,
      ai: {
        status: 'streaming',
        cardId: 'card-1',
        generation: 1,
        question: 'Question',
        partialAnswer: {
          summary: 'streaming',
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
            summary: 'streaming',
            keyPoints: [],
            explanation: '',
            fieldStatus: {
              summary: 'streaming',
              keyPoints: 'pending',
              explanation: 'pending',
            },
          },
          deltaCount: 1,
        },
      },
    };

    act(() => {
      root.render(<InterviewReplayDetailView {...firstProps} />);
    });
    const firstEvidence = evidenceSnapshots[0];

    act(() => {
      root.render(
        <InterviewReplayDetailView
          {...firstProps}
          overlayViewState={nextViewState}
        />
      );
    });

    expect(evidenceSnapshots).toHaveLength(2);
    expect(evidenceSnapshots[1]).toBe(firstEvidence);
  });
});
