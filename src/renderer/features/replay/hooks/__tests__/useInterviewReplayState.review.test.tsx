// @vitest-environment jsdom
import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { InterviewReplayViewState } from 'renderer/application/types/InterviewReplayTypes';
import { useInterviewReplayState } from '../useInterviewReplayState';

const runtimeService = {
  getViewState: vi.fn<() => InterviewReplayViewState>(),
  subscribe: vi.fn((_listener: (value: InterviewReplayViewState) => void) => {
    return () => undefined;
  }),
  loadSessions: vi.fn().mockResolvedValue(undefined),
  selectSession: vi.fn().mockResolvedValue(undefined),
  createSession: vi.fn().mockResolvedValue(null),
  exportSelectedSessionToMemory: vi.fn().mockResolvedValue(undefined),
  setSessionQuery: vi.fn().mockResolvedValue(undefined),
  setCardQuery: vi.fn().mockResolvedValue(undefined),
  updateSession: vi.fn().mockResolvedValue(undefined),
  updateCard: vi.fn().mockResolvedValue(undefined),
  createCard: vi.fn().mockResolvedValue(null),
  deleteSession: vi.fn().mockResolvedValue(true),
  deleteSessions: vi.fn().mockResolvedValue(true),
  cancelAnswer: vi.fn(),
  updateCandidateAnswer: vi.fn().mockResolvedValue(undefined),
  generateCardReview: vi.fn().mockResolvedValue(undefined),
  generateSessionReview: vi.fn().mockResolvedValue(undefined),
  generateSessionReviewDirectly: vi.fn().mockResolvedValue(undefined),
  generateInterviewerAssessment: vi.fn().mockResolvedValue(undefined),
  generateInterviewerFirstQuestion: vi.fn().mockResolvedValue(null),
  generateInterviewerSessionReview: vi.fn().mockResolvedValue(undefined),
  generateInterviewerSessionReviewWithMissing: vi.fn().mockResolvedValue(undefined),
  resolveSessionReviewCoverage: vi.fn().mockResolvedValue({
    mode: 'interviewee',
    totalCount: 2,
    readyCardIds: ['card-1'],
    missingCardIds: ['card-2'],
    readyCount: 1,
    missingCount: 1,
    missingTextCardIds: ['card-2'],
    missingQuestionTextCount: 0,
    missingCandidateAnswerTextCount: 1,
    audioBackedTextFieldCount: 1,
    unavailableTextFieldCount: 0,
    canGenerateDirectly: true,
    shouldConfirm: true,
    recommendedAction: 'confirm_missing',
  }),
  cancelReviewGeneration: vi.fn(),
};

const aiRuntime = {
  aiFacade: {
    generateAnswerResult: vi.fn(),
        cancelAiTask: vi.fn(),
  },
  contextAssembler: {
    buildContext: vi.fn().mockResolvedValue([]),
  },
  memoryProvider: {
    search: vi.fn().mockResolvedValue([]),
    loadShortTerm: vi.fn().mockResolvedValue([]),
  },
  getMemoryConfig: vi
    .fn()
    .mockReturnValue({ enabled: false, topK: 5, similarityThreshold: 0.7 }),
  getAiRequestTimeoutMs: vi.fn().mockReturnValue(60000),
  getInterviewContext: vi.fn().mockReturnValue({ enabled: false }),
};

vi.mock('renderer/application/runtime/bootstrap/interviewReplayRuntime', () => ({
  getInterviewReplayRuntime: () => ({
    service: runtimeService,
    ai: aiRuntime,
  }),
}));

const createViewState = (
  selectedSessionId: string | null = 'session-1'
): InterviewReplayViewState => ({
  status: 'ready',
  sessions: [],
  selectedSessionId,
  selectedSession: null,
  cards: [],
  cardsTotalCount: 0,
  cardsHasMore: false,
  sessionsTotalCount: 0,
  sessionsHasMore: false,
  cardsStatus: 'ready',
  reviewStatus: 'idle',
  sessionQuery: '',
  cardQuery: '',
});

describe('useInterviewReplayState review callbacks', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    runtimeService.getViewState.mockReturnValue(createViewState());
  });

  it('exposes review callbacks scoped to selected session', async () => {
    const { result } = renderHook(() => useInterviewReplayState(null));

    await act(async () => {
      result.current.onUpdateCandidateAnswer('card-1', '实际回答');
      result.current.onGenerateCardReview('card-1');
      result.current.onGenerateSessionReview();
      result.current.onCancelReviewGeneration();
    });

    expect(runtimeService.updateCandidateAnswer).toHaveBeenCalledWith(
      'session-1',
      'card-1',
      '实际回答'
    );
    expect(runtimeService.generateCardReview).toHaveBeenCalledWith(
      'session-1',
      'card-1',
      undefined
    );
    expect(runtimeService.generateSessionReview).toHaveBeenCalledWith(
      'session-1'
    );
    expect(runtimeService.cancelReviewGeneration).toHaveBeenCalledWith(
      'session-1',
      'interviewee'
    );
  });

  it('keeps realtime STT running and asks the user to retry instead of starting review', () => {
    const notifyRealtimeSttConflict = vi.fn();
    const { result } = renderHook(() =>
      useInterviewReplayState(
        null,
        undefined,
        undefined,
        { status: 'listening', operation: 'idle' },
        { notifyRealtimeSttConflict }
      )
    );

    act(() => {
      result.current.onRequestSessionReviewCoverage();
    });

    expect(notifyRealtimeSttConflict).toHaveBeenCalledTimes(1);
    expect(runtimeService.resolveSessionReviewCoverage).not.toHaveBeenCalled();
    expect(runtimeService.generateSessionReview).not.toHaveBeenCalled();
    expect(result.current.replayConfirmationDialog).toBeNull();
  });

  it('applies the realtime STT conflict rule to interviewer scoring', () => {
    const notifyRealtimeSttConflict = vi.fn();
    const { result, rerender } = renderHook(
      ({ listening }: { listening: boolean }) =>
        useInterviewReplayState(
          null,
          undefined,
          undefined,
          { status: listening ? 'listening' : 'idle', operation: 'idle' },
          { notifyRealtimeSttConflict }
        ),
      { initialProps: { listening: false } }
    );
    act(() => result.current.onSetInterviewMode('interviewer'));
    rerender({ listening: true });

    act(() => result.current.onGenerateSessionReview());

    expect(notifyRealtimeSttConflict).toHaveBeenCalledTimes(1);
    expect(
      runtimeService.generateInterviewerSessionReviewWithMissing
    ).not.toHaveBeenCalled();
  });

  it('guards the generic replay action entry without interrupting STT', async () => {
    const notifyRealtimeSttConflict = vi.fn();
    const { result } = renderHook(() =>
      useInterviewReplayState(
        null,
        undefined,
        undefined,
        { status: 'listening', operation: 'idle' },
        { notifyRealtimeSttConflict }
      )
    );

    await act(async () => {
      await result.current.onOverlayAction({
        type: 'GENERATE_SESSION_REVIEW',
      });
    });

    expect(notifyRealtimeSttConflict).toHaveBeenCalledTimes(1);
    expect(runtimeService.generateSessionReview).not.toHaveBeenCalled();
  });

  it('returns the candidate answer persistence promise to the autosave editor', async () => {
    const { result } = renderHook(() => useInterviewReplayState(null));

    let saveResult: unknown;
    act(() => {
      saveResult = result.current.onUpdateCandidateAnswer(
        'card-1',
        '自动保存回答'
      );
    });

    expect(saveResult).toBeInstanceOf(Promise);
    await expect(saveResult).resolves.toBeUndefined();
  });

  it('exposes first-question generation through the replay hook', () => {
    const { result } = renderHook(() => useInterviewReplayState(null));

    expect(
      (
        result.current as unknown as {
          onGenerateFirstQuestion?: unknown;
        }
      ).onGenerateFirstQuestion
    ).toBeTypeOf('function');
  });

  it('routes first-question direction to the selected interviewer session', async () => {
    const { result } = renderHook(() => useInterviewReplayState(null));
    act(() => result.current.onSetInterviewMode('interviewer'));
    act(() =>
      result.current.onGenerateFirstQuestion('C++20 协程与资源安全')
    );

    await waitFor(() => {
      expect(
        runtimeService.generateInterviewerFirstQuestion
      ).toHaveBeenCalledWith('session-1', 'C++20 协程与资源安全');
    });
  });

  it('does not call session-scoped review commands without a selected session', () => {
    runtimeService.getViewState.mockReturnValue(createViewState(null));
    const { result } = renderHook(() => useInterviewReplayState(null));

    act(() => {
      result.current.onUpdateCandidateAnswer('card-1', '实际回答');
      result.current.onGenerateCardReview('card-1');
      result.current.onGenerateSessionReview();
      result.current.onCancelReviewGeneration();
    });

    expect(runtimeService.updateCandidateAnswer).not.toHaveBeenCalled();
    expect(runtimeService.generateCardReview).not.toHaveBeenCalled();
    expect(runtimeService.generateSessionReview).not.toHaveBeenCalled();
    expect(runtimeService.cancelReviewGeneration).not.toHaveBeenCalled();
  });

  it('delegates interviewee completion to the continuous session review batch', async () => {
    const { result } = renderHook(() => useInterviewReplayState(null));

    act(() => {
      result.current.onCompleteMissingSessionReviewCards(['card-1', 'card-2']);
    });

    await waitFor(() => {
      expect(runtimeService.generateSessionReview).toHaveBeenCalledWith(
        'session-1'
      );
    });
    expect(runtimeService.generateCardReview).not.toHaveBeenCalled();
  });

  it('delegates interviewer completion to the continuous session score batch', async () => {
    const { result } = renderHook(() => useInterviewReplayState(null));

    act(() => {
      result.current.onSetInterviewMode('interviewer');
    });
    act(() => {
      result.current.onCompleteMissingSessionReviewCards(['card-1']);
    });

    await waitFor(() => {
      expect(
        runtimeService.generateInterviewerSessionReviewWithMissing
      ).toHaveBeenCalledWith('session-1');
    });
    expect(runtimeService.generateInterviewerAssessment).not.toHaveBeenCalled();
    expect(runtimeService.generateInterviewerSessionReview).not.toHaveBeenCalled();
    expect(runtimeService.generateCardReview).not.toHaveBeenCalled();
  });

  it('routes direct interviewer aggregation through the global batch state', async () => {
    const { result } = renderHook(() => useInterviewReplayState(null));

    act(() => {
      result.current.onSetInterviewMode('interviewer');
    });
    act(() => {
      result.current.onGenerateSessionReview();
    });

    await waitFor(() => {
      expect(
        runtimeService.generateInterviewerSessionReviewWithMissing
      ).toHaveBeenCalledWith('session-1', 'generating_session');
    });
    expect(
      runtimeService.generateInterviewerSessionReview
    ).not.toHaveBeenCalled();
  });

  it('retries interviewee review from the failed phase', async () => {
    const { result } = renderHook(() => useInterviewReplayState(null));

    act(() => {
      (
        result.current as typeof result.current & {
          /** 从失败阶段恢复候选人整轮复盘。 */
          onRetrySessionReview: (phase: 'reviewing_cards') => void;
        }
      ).onRetrySessionReview('reviewing_cards');
    });

    await waitFor(() => {
      expect(runtimeService.generateSessionReview).toHaveBeenCalledWith(
        'session-1',
        'reviewing_cards'
      );
    });
  });

  it('retries interviewer scoring from the failed phase', async () => {
    const { result } = renderHook(() => useInterviewReplayState(null));

    act(() => {
      result.current.onSetInterviewMode('interviewer');
    });
    act(() => {
      (
        result.current as typeof result.current & {
          /** 从失败阶段恢复面试官整轮评分。 */
          onRetrySessionReview: (phase: 'generating_session') => void;
        }
      ).onRetrySessionReview('generating_session');
    });

    await waitFor(() => {
      expect(
        runtimeService.generateInterviewerSessionReviewWithMissing
      ).toHaveBeenCalledWith('session-1', 'generating_session');
    });
    expect(
      runtimeService.generateInterviewerSessionReview
    ).not.toHaveBeenCalled();
  });

  it('keeps session coverage confirmation in one global state source', async () => {
    const { result } = renderHook(() => useInterviewReplayState(null));

    act(() => {
      result.current.onRequestSessionReviewCoverage();
    });

    await waitFor(() => {
      expect(result.current.replayConfirmationDialog).toMatchObject({
        kind: 'session_review_coverage',
        mode: 'interviewee',
        totalCount: 2,
        readyCount: 1,
        missingCount: 1,
        missingCardIds: ['card-2'],
        missingCandidateAnswerTextCount: 1,
        canGenerateDirectly: true,
      });
    });

    act(() => {
      result.current.onGenerateReplayConfirmationDirectly();
    });

    await waitFor(() => {
      expect(runtimeService.generateSessionReviewDirectly).toHaveBeenCalledWith(
        'session-1'
      );
    });
    expect(result.current.replayConfirmationDialog).toBeNull();
  });

  it('resolves coverage from the selected session before opening confirmation', async () => {
    const { result } = renderHook(() => useInterviewReplayState(null));

    act(() => {
      result.current.onRequestSessionReviewCoverage();
    });

    await waitFor(() => {
      expect(runtimeService.resolveSessionReviewCoverage).toHaveBeenCalledWith(
        'session-1',
        'interviewee'
      );
      expect(result.current.replayConfirmationDialog).toMatchObject({
        kind: 'session_review_coverage',
        totalCount: 2,
        missingCandidateAnswerTextCount: 1,
      });
    });
  });
});
