// @vitest-environment jsdom
// src/renderer/features/replay/hooks/__tests__/useInterviewReplayState.concurrent.test.tsx
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, cleanup, act, waitFor } from '@testing-library/react';
import { useInterviewReplayState } from '../useInterviewReplayState';
import type { AiTaskRequestController } from '../../../../application/flows/ai/aiTaskRequestController';
import type { InterviewReplayViewState } from '../../../../application/types/InterviewReplayTypes';

const mockRuntimeService = {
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
  deleteCard: vi.fn().mockResolvedValue(true),
  deleteSession: vi.fn().mockResolvedValue(true),
  deleteSessions: vi.fn().mockResolvedValue(true),
  cancelAnswer: vi.fn(),
  confirmNextQuestionDraft: vi.fn().mockResolvedValue(null),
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

vi.mock('../../../../application/runtime/bootstrap/interviewReplayRuntime', () => ({
  getInterviewReplayRuntime: () => ({
    service: mockRuntimeService,
    ai: mockAiRuntime,
  }),
}));

const createViewState = (): InterviewReplayViewState => ({
  status: 'ready',
  sessions: [],
  selectedSessionId: 'session-1',
  selectedSession: null,
  cards: [],
  cardsStatus: 'ready',
  cardsTotalCount: 0,
  cardsHasMore: false,
  sessionsTotalCount: 0,
  sessionsHasMore: false,
  sessionQuery: '',
  cardQuery: '',
});

/** 中文：启动指定卡片的通用请求控制器并进入流式阶段。 */
const startTask = (
  controller: AiTaskRequestController,
  question: string,
  cardId: string,
  requestId: string
) => {
  const request = controller.start({
    scope: {
      sessionId: 'session-1',
      taskType: 'interview-answer',
      target: 'card',
      cardId,
      requestId,
    },
    question,
  });
  controller.markStreaming(request.generation);
  return request;
};

describe('useInterviewReplayState Concurrent - Phase 2', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRuntimeService.getViewState.mockReturnValue(createViewState());
  });

  afterEach(async () => {
    await cleanup();
  });

  it('不同卡片获得独立的通用请求控制器', () => {
    const { result } = renderHook(() => useInterviewReplayState(null));

    const taskControllerA = result.current.getTaskControllerForCard('card-A');
    const taskControllerB = result.current.getTaskControllerForCard('card-B');

    expect(taskControllerA).not.toBe(taskControllerB);
    expect(taskControllerA).toBeDefined();
    expect(taskControllerB).toBeDefined();
  });

  it('同一张卡片返回同一个请求控制器', () => {
    const { result } = renderHook(() => useInterviewReplayState(null));

    const taskController1 = result.current.getTaskControllerForCard('card-A');
    const taskController2 = result.current.getTaskControllerForCard('card-A');

    expect(taskController1).toBe(taskController2);
  });

  it('cancels only active card stream and keeps other card streaming', async () => {
    mockRuntimeService.getViewState.mockReturnValue({
      ...createViewState(),
      cards: [
        {
          cardId: 'card-A',
          interviewId: 'session-1',
          questionText: 'QA',
          answerText: '',
          createdAt: 1,
        },
        {
          cardId: 'card-B',
          interviewId: 'session-1',
          questionText: 'QB',
          answerText: '',
          createdAt: 2,
        },
      ],
    });
    const { result } = renderHook(() => useInterviewReplayState(null));

    const taskControllerA = result.current.getTaskControllerForCard('card-A');
    const taskControllerB = result.current.getTaskControllerForCard('card-B');

    startTask(taskControllerA, 'QA', 'card-A', 'request-a');
    startTask(taskControllerB, 'QB', 'card-B', 'request-b');
    expect(taskControllerA.getState().status).toBe('streaming');
    expect(taskControllerB.getState().status).toBe('streaming');

    await act(async () => {
      result.current.onOverlayAction({
        type: 'SELECT_CARD',
        cardId: 'card-A',
      });
    });

    await waitFor(() => {
      expect(
        result.current.overlayViewState.cards?.activeCardId
      ).toBe('card-A');
    });

    await act(async () => {
      result.current.onOverlayAction({ type: 'AI_CANCEL_ANSWER' });
      await Promise.resolve();
    });

    expect(mockRuntimeService.cancelAnswer).toHaveBeenCalledWith(
      'card-A',
      'session-1'
    );
    expect(taskControllerA.getState().status).toBe('stopped');
    expect(taskControllerA.getState()).not.toHaveProperty('answer');
    expect(taskControllerB.getState().status).toBe('streaming');
  });

  it('cancel storm should remain card-scoped under rapid card switching', async () => {
    mockRuntimeService.getViewState.mockReturnValue({
      ...createViewState(),
      cards: [
        {
          cardId: 'card-A',
          interviewId: 'session-1',
          questionText: 'QA',
          answerText: '',
          createdAt: 1,
        },
        {
          cardId: 'card-B',
          interviewId: 'session-1',
          questionText: 'QB',
          answerText: '',
          createdAt: 2,
        },
      ],
    });
    const { result } = renderHook(() => useInterviewReplayState(null));
    const taskControllerA = result.current.getTaskControllerForCard('card-A');
    const taskControllerB = result.current.getTaskControllerForCard('card-B');
    startTask(taskControllerA, 'QA', 'card-A', 'request-a');
    startTask(taskControllerB, 'QB', 'card-B', 'request-b');

    await act(async () => {
      result.current.onOverlayAction({ type: 'SELECT_CARD', cardId: 'card-A' });
    });
    await act(async () => {
      result.current.onOverlayAction({ type: 'AI_CANCEL_ANSWER' });
      await Promise.resolve();
    });
    await act(async () => {
      result.current.onOverlayAction({ type: 'SELECT_CARD', cardId: 'card-B' });
    });
    await act(async () => {
      result.current.onOverlayAction({ type: 'AI_CANCEL_ANSWER' });
      await Promise.resolve();
    });

    expect(mockRuntimeService.cancelAnswer).toHaveBeenNthCalledWith(
      1,
      'card-A',
      'session-1'
    );
    expect(mockRuntimeService.cancelAnswer).toHaveBeenNthCalledWith(
      2,
      'card-B',
      'session-1'
    );
    expect(taskControllerA.getState().status).toBe('stopped');
    expect(taskControllerB.getState().status).toBe('stopped');
  });

  it('deletes active replay card through overlay action', async () => {
    mockRuntimeService.getViewState.mockReturnValue({
      ...createViewState(),
      cards: [
        {
          cardId: 'card-A',
          interviewId: 'session-1',
          questionText: 'QA',
          answerText: '',
          createdAt: 1,
        },
      ],
    });
    const { result } = renderHook(() => useInterviewReplayState(null));

    await act(async () => {
      result.current.onOverlayAction({ type: 'SELECT_CARD', cardId: 'card-A' });
    });
    await act(async () => {
      result.current.onOverlayAction({ type: 'DELETE_CARD', cardId: 'card-A' });
      await Promise.resolve();
    });

    expect(mockRuntimeService.deleteCard).toHaveBeenCalledWith(
      'session-1',
      'card-A'
    );
  });

  it('keeps one-shot pending submission locked until replay send orchestration completes', async () => {
    let resolveCard: ((value: null) => void) | undefined;
    mockRuntimeService.createCard.mockImplementation(
      () =>
        new Promise<null>(resolve => {
          resolveCard = resolve;
        })
    );
    const { result } = renderHook(() => useInterviewReplayState(null));

    act(() => {
      void result.current.onOverlayAction({
        type: 'SUBMIT_CAPTURE_DRAFT',
        draft: {
          id: 'draft-1',
          kind: 'question',
          text: '问题',
          source: 'user',
          audioParty: 'remote',
          semanticRole: 'question_source',
          createdAt: 1,
          updatedAt: 1,
        },
      });
    });

    expect(result.current.isPendingSubmitInFlight).toBe(true);
    await waitFor(() => {
      expect(mockRuntimeService.createCard).toHaveBeenCalledTimes(1);
    });

    await act(async () => {
      resolveCard?.(null);
    });

    await waitFor(() => {
      expect(result.current.isPendingSubmitInFlight).toBe(false);
    });
  });

  it('allows concurrent QA submissions and keeps the pending submit action available', async () => {
    const createdCardResolvers: Array<
      (card: {
        cardId: string;
        interviewId: string;
        questionText: string;
        answerText: string;
        createdAt: number;
      }) => void
    > = [];
    // 中文：两个并发 QA 请求各自创建一张卡片，结果应由各自请求上下文交付。
    const cardA = {
      cardId: 'card-a',
      interviewId: 'session-1',
      questionText: '问题A',
      answerText: '',
      createdAt: 1,
    };
    const cardB = {
      cardId: 'card-b',
      interviewId: 'session-1',
      questionText: '问题B',
      answerText: '',
      createdAt: 2,
    };
    mockRuntimeService.getViewState.mockReturnValue({
      ...createViewState(),
      selectedSessionId: 'session-1',
    });
    mockRuntimeService.createCard.mockImplementation(
      () =>
        new Promise(resolve => {
          createdCardResolvers.push(resolve);
        })
    );

    const { result } = renderHook(() => useInterviewReplayState(null));
    let firstRequest: Promise<unknown> = Promise.resolve();
    let secondRequest: Promise<unknown> = Promise.resolve();

    act(() => {
      firstRequest = result.current.onOverlayAction({
        type: 'AI_REQUEST_ANSWER',
        question: '问题A',
        forceCreateCard: true,
      });
      secondRequest = result.current.onOverlayAction({
        type: 'AI_REQUEST_ANSWER',
        question: '问题B',
        forceCreateCard: true,
      });
    });

    await waitFor(() => {
      expect(mockRuntimeService.createCard).toHaveBeenCalledTimes(2);
    });
    expect(result.current.isPendingSubmitInFlight).toBe(false);
    expect(createdCardResolvers).toHaveLength(2);

    await act(async () => {
      createdCardResolvers[0]?.(cardA);
      createdCardResolvers[1]?.(cardB);
      await Promise.allSettled([firstRequest, secondRequest]);
    });

    mockRuntimeService.createCard.mockResolvedValue(null);
  });

  it('prevents duplicate next-question confirmation while the first is pending', async () => {
    let releaseConfirm: (() => void) | undefined;
    mockRuntimeService.confirmNextQuestionDraft.mockImplementation(
      () =>
        new Promise<null>(resolve => {
          releaseConfirm = () => resolve(null);
        })
    );
    mockRuntimeService.getViewState.mockReturnValue({
      ...createViewState(),
      cards: [
        {
          cardId: 'card-A',
          interviewId: 'session-1',
          questionText: 'QA',
          answerText: '',
          createdAt: 1,
        },
      ],
    });
    const { result } = renderHook(() => useInterviewReplayState(null));
    await act(async () => {
      await result.current.onOverlayAction({
        type: 'SELECT_CARD',
        cardId: 'card-A',
      });
    });

    act(() => {
      void result.current.onOverlayAction({
        type: 'CONFIRM_NEXT_QUESTION_DRAFT',
      });
      void result.current.onOverlayAction({
        type: 'CONFIRM_NEXT_QUESTION_DRAFT',
      });
    });

    await vi.waitFor(() => {
      expect(mockRuntimeService.confirmNextQuestionDraft).toHaveBeenCalledTimes(1);
    });
    expect(result.current.isPendingSubmitInFlight).toBe(true);
    await act(async () => releaseConfirm?.());
    await waitFor(() => {
      expect(result.current.isPendingSubmitInFlight).toBe(false);
    });
  });
});
