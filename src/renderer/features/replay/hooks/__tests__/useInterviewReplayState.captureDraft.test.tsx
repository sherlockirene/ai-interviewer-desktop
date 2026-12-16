// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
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
  cancelReviewGeneration: vi.fn(),
};

vi.mock('renderer/application/runtime/bootstrap/interviewReplayRuntime', () => ({
  getInterviewReplayRuntime: () => ({
    service: runtimeService,
    ai: {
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
      getMemoryConfig: vi.fn().mockReturnValue({
        enabled: false,
        topK: 5,
        similarityThreshold: 0.7,
      }),
      getAiRequestTimeoutMs: vi.fn().mockReturnValue(60000),
      getInterviewContext: vi.fn().mockReturnValue({ enabled: false }),
    },
  }),
}));

const createViewState = (): InterviewReplayViewState => ({
  status: 'ready',
  sessions: [],
  selectedSessionId: 'session-1',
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

describe('useInterviewReplayState capture draft state', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    runtimeService.getViewState.mockReturnValue(createViewState());
  });

  it('defaults to interviewee mode and exposes capture draft state', () => {
    const { result } = renderHook(() => useInterviewReplayState(null));

    expect(result.current.interviewMode).toBe('interviewee');
    expect(result.current.captureDraft).toBeUndefined();
  });

  it('clears capture draft when switching mode', () => {
    const { result } = renderHook(() => useInterviewReplayState(null));
    const draft = {
      id: 'draft-1',
      kind: 'question' as const,
      text: '问题',
      source: 'stt' as const,
      audioParty: 'remote' as const,
      semanticRole: 'question_source' as const,
      createdAt: 1,
      updatedAt: 1,
    };

    act(() => {
      result.current.onSetCaptureDraft(draft);
      result.current.onSetInterviewMode('interviewer');
    });

    expect(result.current.interviewMode).toBe('interviewer');
    expect(result.current.captureDraft).toBeUndefined();
  });

  it('keeps mode and pending content unchanged while STT is listening', () => {
    const pendingQuestion = {
      text: '尚未确认的问题',
      source: 'stt' as const,
      timestamp: 1,
    };
    const { result } = renderHook(() =>
      useInterviewReplayState(null, pendingQuestion, undefined, {
        status: 'listening',
      })
    );

    act(() => {
      result.current.onSetInterviewMode('interviewer');
    });

    expect(result.current.interviewMode).toBe('interviewee');
    expect(result.current.overlayViewState.pendingQuestion).toEqual(
      pendingQuestion
    );
  });

  it('allows mode switching after STT is fully idle', () => {
    const { result } = renderHook(() =>
      useInterviewReplayState(null, undefined, undefined, { status: 'idle' })
    );

    act(() => {
      result.current.onSetInterviewMode('interviewer');
    });

    expect(result.current.interviewMode).toBe('interviewer');
  });
});
