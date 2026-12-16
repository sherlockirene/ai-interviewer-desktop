// @vitest-environment jsdom
// 复盘卡片作用域的生命周期隔离测试；高频展示由公共 Presentation Store 覆盖。

import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { InterviewCard } from 'shared/interview-replay/types';
import type { InterviewReplayViewState } from '../application/types/InterviewReplayTypes';
import type { AiTaskRequestController } from '../application/flows/ai/aiTaskRequestController';
import { useInterviewReplayState } from '../features/replay/hooks/useInterviewReplayState';

/** 中文：测试中按完整作用域启动请求，并显式推进到流式阶段。 */
const startTask = (
  /** 中文：本卡片独立的请求控制器。 */
  controller: AiTaskRequestController,
  /** 中文：提交给任务的原始问题。 */
  question: string,
  /** 中文：请求所属的卡片。 */
  cardId: string,
  /** 中文：测试用稳定请求编号。 */
  requestId: string
): number => {
  const request = controller.start({
    scope: {
      taskType: 'interview-answer',
      target: 'card',
      cardId,
      requestId,
    },
    question,
  });
  controller.markStreaming(request.generation);
  return request.generation;
};

const createMockRuntime = () => {
  let viewState: InterviewReplayViewState = {
    status: 'ready',
    sessions: [{ id: 'session-1', title: 'Test', description: '', interviewer: '', startedAt: 1, endedAt: null, tags: [], metadata: {} }],
    selectedSessionId: 'session-1',
    selectedSession: null,
    cards: [],
    cardsTotalCount: 0,
    cardsHasMore: false,
    sessionsTotalCount: 0,
    sessionsHasMore: false,
    cardsStatus: 'ready',
    sessionQuery: '',
    cardQuery: '',
  };
  const listeners = new Set<(state: InterviewReplayViewState) => void>();

  return {
    service: {
      getViewState: vi.fn(() => viewState),
      subscribe: vi.fn((listener: (state: InterviewReplayViewState) => void) => {
        listeners.add(listener);
        return () => listeners.delete(listener);
      }),
      loadSessions: vi.fn().mockResolvedValue(undefined),
      selectSession: vi.fn().mockResolvedValue(undefined),
      createSession: vi.fn().mockResolvedValue({ id: 'session-new' }),
      exportSelectedSessionToMemory: vi.fn().mockResolvedValue(undefined),
      setSessionQuery: vi.fn().mockResolvedValue(undefined),
      setCardQuery: vi.fn().mockResolvedValue(undefined),
      updateSession: vi.fn().mockResolvedValue(undefined),
      updateCard: vi.fn().mockResolvedValue(undefined),
      deleteSessions: vi.fn().mockResolvedValue(true),
      cancelAnswer: vi.fn(),
    },
    ai: {
      aiFacade: {
        executeAiTask: vi.fn(),
        cancelAiTask: vi.fn(),
        streamUnifiedAiRequest: vi.fn(),
      },
      contextAssembler: { buildContext: vi.fn().mockResolvedValue([]) },
      memoryProvider: {
        search: vi.fn().mockResolvedValue([]),
        loadShortTerm: vi.fn().mockResolvedValue([]),
      },
      getMemoryConfig: vi.fn().mockReturnValue({ enabled: false, topK: 5, similarityThreshold: 0.7 }),
      getAiRequestTimeoutMs: vi.fn().mockReturnValue(60000),
      getInterviewContext: vi.fn().mockReturnValue({ enabled: false }),
    },
    _setViewState: (next: InterviewReplayViewState) => {
      viewState = next;
      listeners.forEach(listener => listener(viewState));
    },
  };
};

let mockRuntime = createMockRuntime();

vi.mock('../application/runtime/bootstrap/interviewReplayRuntime', () => ({
  getInterviewReplayRuntime: () => mockRuntime,
}));

const createCard = (cardId: string, questionText: string): InterviewCard => ({
  cardId,
  interviewId: 'session-1',
  questionText,
  answerText: '',
  createdAt: Number(cardId.slice(-1)) || 1,
});

describe('复盘卡片的实际并发请求隔离', () => {
  afterEach(() => cleanup());

  beforeEach(() => {
    vi.clearAllMocks();
    mockRuntime = createMockRuntime();
    // 中文：每个用例使用独立的窗口级请求控制器命名空间，避免上个用例的代际泄漏。
    (window as { __AI_TASK_REQUEST_CONTROLLERS__?: unknown })
      .__AI_TASK_REQUEST_CONTROLLERS__ =
      undefined;
    (window as { __AI_UNSUBSCRIBES__?: unknown }).__AI_UNSUBSCRIBES__ =
      undefined;
  });

  it('不同卡片获得独立的生命周期编排器', () => {
    const { result } = renderHook(() => useInterviewReplayState(null));
    const cardA = createCard('card-a', 'Question A');
    const cardB = createCard('card-b', 'Question B');

    act(() => {
      mockRuntime._setViewState({
        ...mockRuntime.service.getViewState(),
        cards: [cardA, cardB],
      });
    });

    const orchestratorA = result.current.getTaskControllerForCard(cardA.cardId);
    const orchestratorB = result.current.getTaskControllerForCard(cardB.cardId);
    expect(orchestratorA).not.toBe(orchestratorB);

    startTask(orchestratorA, cardA.questionText, cardA.cardId, 'request-a');
    startTask(orchestratorB, cardB.questionText, cardB.cardId, 'request-b');

    expect(orchestratorA.getState()).toMatchObject({ status: 'streaming', cardId: 'card-a' });
    expect(orchestratorB.getState()).toMatchObject({ status: 'streaming', cardId: 'card-b' });
  });

  it('停止后重新生成只递增本卡片代际，并清空生命周期占位快照', () => {
    const { result } = renderHook(() => useInterviewReplayState(null));
    const card = createCard('card-a', 'Question');
    act(() => {
      mockRuntime._setViewState({ ...mockRuntime.service.getViewState(), cards: [card] });
    });

    const orchestrator = result.current.getTaskControllerForCard(card.cardId);
    const firstGeneration = startTask(
      orchestrator,
      card.questionText,
      card.cardId,
      'request-first'
    );
    orchestrator.markStopped(firstGeneration);

    const second = orchestrator.start({
      scope: {
        taskType: 'interview-answer',
        target: 'card',
        cardId: card.cardId,
        requestId: 'request-second',
      },
      question: card.questionText,
    });
    expect(second.generation).toBe(2);
    orchestrator.markStreaming(second.generation);

    expect(orchestrator.getState()).toMatchObject({
      status: 'streaming',
      generation: 2,
    });
  });

  it('一张卡片的完成结果和 Token 性能不覆盖另一张卡片', () => {
    const { result } = renderHook(() => useInterviewReplayState(null));
    const cardA = createCard('card-a', 'Q1');
    const cardB = createCard('card-b', 'Q2');
    act(() => {
      mockRuntime._setViewState({
        ...mockRuntime.service.getViewState(),
        cards: [cardA, cardB],
      });
    });

    const orchestratorA = result.current.getTaskControllerForCard(cardA.cardId);
    const orchestratorB = result.current.getTaskControllerForCard(cardB.cardId);
    startTask(orchestratorA, 'Q1', cardA.cardId, 'request-a');
    startTask(orchestratorB, 'Q2', cardB.cardId, 'request-b');
    orchestratorA.publishPresentation(
      {
        phase: 'completed',
        rawText: '',
        result: {
          summary: 'Answer A',
          keyPoints: [],
          explanation: '',
          performance: {
            totalDurationMs: 100,
            streamDeltaCount: 0,
            streamFallbackOccurred: false,
          },
        },
      },
      1
    );
    orchestratorA.markCompleted(1);

    expect(orchestratorA.getState()).toMatchObject({ status: 'completed' });
    expect(orchestratorA.getPresentationSnapshot()).toMatchObject({
      result: { summary: 'Answer A' },
    });
    expect(orchestratorB.getState()).toMatchObject({ status: 'streaming', cardId: cardB.cardId });
  });
});
