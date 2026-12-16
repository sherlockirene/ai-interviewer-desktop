// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { waitFor } from '@testing-library/react';

import type {
  InterviewUserAction,
} from 'renderer/application/types/InterviewApplicationTypes';
import type { InterviewReplayViewState } from
  'renderer/application/types/InterviewReplayTypes';

const { cpuTraceDiagnostic } = vi.hoisted(() => ({
  cpuTraceDiagnostic: {
    start: vi.fn().mockResolvedValue(undefined),
    markGeneratingCommitted: vi.fn(),
    markResultReceived: vi.fn(),
    markResultCommitted: vi.fn(),
    finishAfterPaint: vi.fn().mockResolvedValue(undefined),
  },
}));

vi.mock('../../diagnostics/replayCpuTraceDiagnostic', () => ({
  createReplayCpuTraceDiagnostic: vi.fn(() => cpuTraceDiagnostic),
}));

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
  generateSessionReview: vi.fn().mockResolvedValue(undefined),
  generateInterviewerSessionReview: vi.fn().mockResolvedValue(undefined),
  generateInterviewerSessionReviewWithMissing: vi
    .fn()
    .mockResolvedValue(undefined),
  generateCardReview: vi.fn().mockResolvedValue(undefined),
  deleteSession: vi.fn().mockResolvedValue(true),
  deleteSessions: vi.fn().mockResolvedValue(true),
  cancelAnswer: vi.fn(),
  deselectSession: vi.fn(),
};

const mockAiRuntime = {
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
  getMemoryConfig: vi.fn().mockReturnValue({ enabled: false, topK: 5, similarityThreshold: 0.7 }),
  getAiRequestTimeoutMs: vi.fn().mockReturnValue(60000),
  getInterviewContext: vi.fn().mockReturnValue({ enabled: false }),
};

vi.mock('renderer/application/runtime/bootstrap/interviewReplayRuntime', () => ({
  getInterviewReplayRuntime: () => ({
    service: runtimeService,
    ai: mockAiRuntime,
  }),
}));

import { useInterviewReplayState } from '../useInterviewReplayState';

const mountedRoots: ReturnType<typeof createRoot>[] = [];

const createViewState = (): InterviewReplayViewState => ({
  status: 'ready',
  sessions: [],
  selectedSessionId: 'session-1',
  selectedSession: null,
  cards: [
    {
      cardId: 'card-1',
      interviewId: 'session-1',
      questionText: 'Q1',
      answerText: '',
      createdAt: 1,
    },
    {
      cardId: 'card-2',
      interviewId: 'session-1',
      questionText: 'Q2',
      answerText: '',
      createdAt: 2,
    },
  ],
  cardsTotalCount: 0,
  cardsHasMore: false,
  sessionsTotalCount: 0,
  sessionsHasMore: false,
  cardsStatus: 'ready',
  sessionQuery: '',
  cardQuery: '',
});

afterEach(() => {
  for (const root of mountedRoots.splice(0)) {
    act(() => {
      root.unmount();
    });
  }
  document.body.innerHTML = '';
  vi.clearAllMocks();
});

describe('useInterviewReplayState error isolation', () => {
  it('切换面试官模式时退出模拟会话，清除批量选择且不中止请求', async () => {
    const mockSession = { id: 'mock-1', title: '模拟', description: '', interviewer: '', startedAt: 1, endedAt: null, tags: [], metadata: { kind: 'mock' } };
    const liveSession = { ...mockSession, id: 'live-1', metadata: {} };
    runtimeService.getViewState.mockReturnValue({ ...createViewState(), sessions: [mockSession, liveSession], selectedSessionId: 'mock-1', selectedSession: mockSession });
    let snapshot: ReturnType<typeof useInterviewReplayState> | null = null;
    function Probe() { snapshot = useInterviewReplayState(null); return null; }
    const root = createRoot(document.body.appendChild(document.createElement('div'))); mountedRoots.push(root);
    await act(async () => { root.render(<Probe />); });
    const getSnapshot = () => snapshot as unknown as ReturnType<typeof useInterviewReplayState>;
    act(() => { getSnapshot().onSelectAllSessions(); });
    expect(getSnapshot().selectedSessionIds).toHaveLength(2);
    act(() => { getSnapshot().onSetInterviewMode('interviewer'); });
    expect(runtimeService.deselectSession).toHaveBeenCalledOnce();
    expect(runtimeService.cancelAnswer).not.toHaveBeenCalled();
    expect(mockAiRuntime.aiFacade.cancelAiTask).not.toHaveBeenCalled();
    expect(getSnapshot().selectedSessionIds).toEqual([]);
    act(() => { getSnapshot().onSelectAllSessions(); });
    expect(getSnapshot().selectedSessionIds).toEqual(['live-1']);
  });
  it('returns the session update promise so context persistence can await it', async () => {
    runtimeService.getViewState.mockReturnValue(createViewState());
    let resolveUpdate: (() => void) | undefined;
    runtimeService.updateSession.mockReturnValueOnce(
      new Promise<void>(resolve => {
        resolveUpdate = resolve;
      })
    );
    let snapshot: ReturnType<typeof useInterviewReplayState> | null = null;

    function Probe() {
      snapshot = useInterviewReplayState(null);
      return null;
    }

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);
    await act(async () => {
      root.render(<Probe />);
    });
    const getSnapshot = () => {
      if (!snapshot) {
        throw new Error('Hook snapshot not ready');
      }
      return snapshot;
    };

    const updateResult = getSnapshot().onUpdateSessionById('session-1', {
      metadata: { interviewContext: { promptContext: '岗位上下文' } },
    });

    expect(updateResult).toBeInstanceOf(Promise);
    resolveUpdate?.();
    await updateResult;
  });

  it('routes session review generation to interviewer review in interviewer mode', async () => {
    runtimeService.getViewState.mockReturnValue(createViewState());

    let snapshot:
      | ReturnType<typeof useInterviewReplayState>
      | null = null;

    function Probe() {
      snapshot = useInterviewReplayState(null);
      return null;
    }

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    await act(async () => {
      root.render(<Probe />);
    });

    const getSnapshot = () => {
      if (!snapshot) {
        throw new Error('Hook snapshot not ready');
      }
      return snapshot;
    };

    await act(async () => {
      getSnapshot().onSetInterviewMode('interviewer');
    });

    await act(async () => {
      getSnapshot().onGenerateSessionReview();
    });

    expect(
      runtimeService.generateInterviewerSessionReviewWithMissing
    ).toHaveBeenCalledWith('session-1', 'generating_session');
    expect(
      runtimeService.generateInterviewerSessionReview
    ).not.toHaveBeenCalled();
    expect(runtimeService.generateSessionReview).not.toHaveBeenCalled();
  });

  it('does not leak failed ai state from one card to another card state', async () => {
    runtimeService.getViewState.mockReturnValue(createViewState());

    let snapshot:
      | ReturnType<typeof useInterviewReplayState>
      | null = null;

    function Probe() {
      snapshot = useInterviewReplayState(null);
      return null;
    }

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    await act(async () => {
      root.render(<Probe />);
    });

    const getSnapshot = () => {
      if (!snapshot) {
        throw new Error('Hook snapshot not ready');
      }
      return snapshot;
    };

    await act(async () => {
      getSnapshot().onOverlayAction({
        type: 'SELECT_CARD',
        cardId: 'card-1',
      } satisfies InterviewUserAction);
    });

    const card1TaskController =
      getSnapshot().getTaskControllerForCard('card-1');
    const start = card1TaskController.start({
      scope: {
        sessionId: 'session-1',
        taskType: 'interview-answer',
        target: 'card',
        cardId: 'card-1',
        requestId: 'card-1-request',
      },
      question: 'Q1',
    });
    card1TaskController.markStreaming(start.generation);
    card1TaskController.markFailed(
      start.generation,
      { type: 'network', message: 'Network error' }
    );

    await waitFor(() => {
      expect(getSnapshot().overlayViewState.status).toBe('retryable_error');
    });

    await act(async () => {
      getSnapshot().onOverlayAction({
        type: 'SELECT_CARD',
        cardId: 'card-2',
      } satisfies InterviewUserAction);
    });

    const card2TaskController =
      getSnapshot().getTaskControllerForCard('card-2');
    expect(card2TaskController.getState().status).toBe('idle');

    expect(getSnapshot().overlayViewState.cards?.activeCardId).toBe('card-2');
    expect(
      getSnapshot().overlayViewState.taskStateByCardId?.get('card-2')?.status
    ).not.toBe('failed');
  });

  it('用 CPU Trace 包裹单题复盘请求并在结果绘制后停止', async () => {
    runtimeService.getViewState.mockReturnValue(createViewState());
    let snapshot: ReturnType<typeof useInterviewReplayState> | null = null;

    function Probe() {
      snapshot = useInterviewReplayState(null);
      return null;
    }

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    await act(async () => {
      root.render(<Probe />);
    });

    if (!snapshot) {
      throw new Error('Hook snapshot not ready');
    }

    await act(async () => {
      await snapshot?.onOverlayAction({
        type: 'GENERATE_CARD_REVIEW',
        cardId: 'card-1',
      });
    });

    expect(cpuTraceDiagnostic.start).toHaveBeenCalledTimes(1);
    expect(cpuTraceDiagnostic.markResultReceived).toHaveBeenCalledTimes(1);
    expect(cpuTraceDiagnostic.finishAfterPaint).toHaveBeenCalledTimes(1);
    expect(cpuTraceDiagnostic.start.mock.invocationCallOrder[0]).toBeLessThan(
      runtimeService.generateCardReview.mock.invocationCallOrder[0] ?? 0
    );
  });
});
