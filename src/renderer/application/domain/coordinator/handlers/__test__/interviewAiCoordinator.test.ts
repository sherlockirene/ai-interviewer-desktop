// Unit tests for InterviewAiCoordinator AI retry routing.
import { describe, expect, it, vi } from 'vitest';

import { InterviewAiCoordinator } from '../interviewAiCoordinator';

/** 创建协调器测试使用的通用请求控制器，模拟真实低频生命周期订阅。 */
const createRequestController = (state: unknown) => ({
  /** 中文：构造时同步推送当前生命周期，覆盖 QA 初始化订阅。 */
  subscribe: vi.fn((listener: (value: unknown) => void) => {
    listener(state);
    return vi.fn();
  }),
  /** 中文：取消时读取当前请求身份和生命周期。 */
  getState: vi.fn(() => state),
  /** 中文：测试不需要注入高频正文快照。 */
  getPresentationSnapshot: vi.fn(() => undefined),
  /** 中文：验证公共控制器收到停止命令。 */
  markStopped: vi.fn(),
  reset: vi.fn(),
});

describe('InterviewAiCoordinator', () => {
  it('QA 流式增量不再广播完整主屏状态，页面由任务叶子订阅', () => {
    const notify = vi.fn();
    const requestController = createRequestController({ status: 'streaming' });
    const coordinator = new InterviewAiCoordinator({
      aiFacade: {},
      requestController,
      aiController: {},
      strategyManager: {},
      logger: {
        debug: vi.fn(),
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
      },
      notify,
      setProductStatusOverride: vi.fn(),
      resetAutoTriggeredFinal: vi.fn(),
      memoryProvider: {},
      contextAssembler: {},
      interviewCardRepository: {},
      snapshotService: {
        recordQuestionSnapshot: vi.fn(),
        recordCompletedAnswerSnapshot: vi.fn(),
      },
      requestState: {
        issueRequestId: vi.fn(),
        cancelActiveRequest: vi.fn(),
      },
      interviewAnswerApplicationService: { execute: vi.fn() },
      syncSubscribe: true,
    } as never);

    expect(coordinator).toBeDefined();
    expect(notify).not.toHaveBeenCalled();
    expect(requestController.subscribe).toHaveBeenCalledWith(expect.any(Function));
  });

  it('取消先触发真实请求取消，再收口并保留部分答案', () => {
    const cancelAiTask = vi.fn();
    const partialAnswer = {
      summary: '已收到的摘要',
      keyPoints: ['已收到的要点'],
      explanation: '',
      fieldStatus: {
        summary: 'streaming' as const,
        keyPoints: 'streaming' as const,
        explanation: 'pending' as const,
      },
    };
    const streamingState = {
      status: 'streaming' as const,
      generation: 7,
      question: '测试问题',
      cardId: 'card-1',
      partialAnswer,
      stream: {
        partialAnswer,
        phase: 'streaming' as const,
        deltaCount: 2,
        firstDeltaAt: 10,
        lastDeltaAt: 20,
      },
    };
    const requestController = createRequestController(streamingState);

    const coordinator = new InterviewAiCoordinator({
      aiFacade: { cancelAiTask },
      requestController,
      aiController: {},
      strategyManager: {},
      logger: {
        debug: vi.fn(),
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
      },
      notify: vi.fn(),
      setProductStatusOverride: vi.fn(),
      resetAutoTriggeredFinal: vi.fn(),
      memoryProvider: {},
      contextAssembler: {},
      interviewCardRepository: {},
      snapshotService: {
        recordQuestionSnapshot: vi.fn(),
        recordCompletedAnswerSnapshot: vi.fn(),
      },
      requestState: {
        issueRequestId: vi.fn(),
        cancelActiveRequest: vi.fn(),
      },
      interviewAnswerApplicationService: { execute: vi.fn(async () => undefined) },
      syncSubscribe: true,
    } as never);

    coordinator.handleAiCancel();

    expect(cancelAiTask).toHaveBeenCalledWith(
      'user_interrupt',
      { scopeKey: expect.any(String) }
    );
    expect(requestController.markStopped).toHaveBeenCalledTimes(1);
  });

  it('取消没有旧聚合答案时不立即 reset，等待公共终态决定 idle 或 partial', () => {
    const cancelAiTask = vi.fn();
    const streamingState = {
      status: 'streaming' as const,
      generation: 8,
      question: '测试问题',
      cardId: 'card-2',
      partialAnswer: {
        summary: '',
        keyPoints: [],
        explanation: '',
        fieldStatus: {
          summary: 'pending' as const,
          keyPoints: 'pending' as const,
          explanation: 'pending' as const,
        },
      },
      stream: {
        partialAnswer: {
          summary: '',
          keyPoints: [],
          explanation: '',
          fieldStatus: {
            summary: 'pending' as const,
            keyPoints: 'pending' as const,
            explanation: 'pending' as const,
          },
        },
        phase: 'streaming' as const,
        deltaCount: 0,
        firstDeltaAt: undefined,
        lastDeltaAt: undefined,
      },
    };
    const requestController = createRequestController(streamingState);

    const coordinator = new InterviewAiCoordinator({
      aiFacade: { cancelAiTask },
      requestController,
      aiController: {},
      strategyManager: {},
      logger: {
        debug: vi.fn(),
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
      },
      notify: vi.fn(),
      setProductStatusOverride: vi.fn(),
      resetAutoTriggeredFinal: vi.fn(),
      memoryProvider: {},
      contextAssembler: {},
      interviewCardRepository: {},
      snapshotService: {
        recordQuestionSnapshot: vi.fn(),
        recordCompletedAnswerSnapshot: vi.fn(),
      },
      requestState: {
        issueRequestId: vi.fn(),
        cancelActiveRequest: vi.fn(),
      },
      interviewAnswerApplicationService: { execute: vi.fn(async () => undefined) },
      syncSubscribe: true,
    } as never);

    coordinator.handleAiCancel();

    expect(cancelAiTask).toHaveBeenCalledTimes(1);
    expect(requestController.markStopped).toHaveBeenCalledTimes(1);
  });

  it('取消 QA 时使用当前请求所属会话的作用域', async () => {
    const cancelAiTask = vi.fn();
    let resolveRequest: (() => void) | undefined;
    const execute = vi.fn(
      () =>
        new Promise<void>(resolve => {
          resolveRequest = resolve;
        })
    );
    const streamingState = {
      status: 'streaming' as const,
      generation: 9,
      question: '测试问题',
      cardId: 'card-9',
      partialAnswer: {
        summary: '',
        keyPoints: [],
        explanation: '',
        fieldStatus: {
          summary: 'pending' as const,
          keyPoints: 'pending' as const,
          explanation: 'pending' as const,
        },
      },
      stream: {
        partialAnswer: {
          summary: '',
          keyPoints: [],
          explanation: '',
          fieldStatus: {
            summary: 'pending' as const,
            keyPoints: 'pending' as const,
            explanation: 'pending' as const,
          },
        },
        phase: 'streaming' as const,
        deltaCount: 0,
        firstDeltaAt: undefined,
        lastDeltaAt: undefined,
      },
    };
    const coordinator = new InterviewAiCoordinator({
      aiFacade: { cancelAiTask },
      requestController: createRequestController(streamingState),
      aiController: {},
      strategyManager: {},
      logger: {
        debug: vi.fn(),
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
      },
      notify: vi.fn(),
      setProductStatusOverride: vi.fn(),
      resetAutoTriggeredFinal: vi.fn(),
      memoryProvider: {},
      contextAssembler: {},
      interviewCardRepository: {},
      snapshotService: {
        recordQuestionSnapshot: vi.fn(),
        recordCompletedAnswerSnapshot: vi.fn(),
      },
      requestState: {
        issueRequestId: vi.fn(),
        cancelActiveRequest: vi.fn(),
      },
      interviewAnswerApplicationService: { execute },
      syncSubscribe: true,
    } as never);

    const request = coordinator.handleAiRequest(
      '测试问题',
      'card-9',
      undefined,
      { sessionId: 'session-9' }
    );
    await Promise.resolve();

    coordinator.handleAiCancel();

    expect(cancelAiTask).toHaveBeenCalledWith('user_interrupt', {
      scopeKey: 'interview-answer:session:session-9:card:card-9',
    });
    resolveRequest?.();
    await request;
  });

  it('同一实时面试会话的并发 QA 请求使用各自的请求控制器', async () => {
    const baseController = createRequestController({ status: 'idle' });
    const firstController = createRequestController({ status: 'idle' });
    const secondController = createRequestController({ status: 'idle' });
    // 中文：模拟两个尚未结束的 QA 请求，验证请求控制器不会被后一个覆盖。
    const pendingResolves: Array<() => void> = [];
    const execute = vi.fn(
      () =>
        new Promise<void>(resolve => {
          pendingResolves.push(resolve);
        })
    );
    const createRequestControllerForRequest = vi
      .fn()
      .mockReturnValueOnce(firstController)
      .mockReturnValueOnce(secondController);
    const coordinator = new InterviewAiCoordinator({
      aiFacade: {},
      requestController: baseController,
      createRequestController: createRequestControllerForRequest,
      aiController: {},
      strategyManager: {},
      logger: {
        debug: vi.fn(),
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
      },
      notify: vi.fn(),
      setProductStatusOverride: vi.fn(),
      resetAutoTriggeredFinal: vi.fn(),
      memoryProvider: {},
      contextAssembler: {},
      interviewCardRepository: {},
      snapshotService: {
        recordQuestionSnapshot: vi.fn(),
        recordCompletedAnswerSnapshot: vi.fn(),
      },
      requestState: {
        issueRequestId: vi.fn(),
        cancelActiveRequest: vi.fn(),
      },
      interviewAnswerApplicationService: { execute },
      syncSubscribe: true,
    } as never);

    const firstRequest = coordinator.handleAiRequest(
      '第一个问题',
      'card-1',
      undefined,
      { sessionId: 'session-live' }
    );
    const secondRequest = coordinator.handleAiRequest(
      '第二个问题',
      'card-2',
      undefined,
      { sessionId: 'session-live' }
    );
    await Promise.resolve();

    expect(createRequestControllerForRequest).toHaveBeenCalledTimes(2);
    expect(execute).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        cardId: 'card-1',
        requestController: firstController,
      })
    );
    expect(execute).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        cardId: 'card-2',
        requestController: secondController,
      })
    );

    pendingResolves.forEach(resolve => resolve());
    await Promise.all([firstRequest, secondRequest]);
  });

  it('routes notification retry through the original business source and session', async () => {
    const execute = vi.fn(async () => undefined);
    const coordinator = new InterviewAiCoordinator({
      aiFacade: {},
      requestController: createRequestController({ status: 'idle' }),
      aiController: {},
      strategyManager: {},
      logger: {
        debug: vi.fn(),
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
      },
      notify: vi.fn(),
      setProductStatusOverride: vi.fn(),
      resetAutoTriggeredFinal: vi.fn(),
      memoryProvider: {},
      contextAssembler: {},
      interviewCardRepository: {},
      snapshotService: {
        recordQuestionSnapshot: vi.fn(),
        recordCompletedAnswerSnapshot: vi.fn(),
      },
      requestState: {
        issueRequestId: vi.fn(),
        cancelActiveRequest: vi.fn(),
      },
      interviewAnswerApplicationService: {
        execute,
      },
      syncSubscribe: true,
    } as never);

    await coordinator.handleAiRequest(
      'retry question',
      'card-1',
      undefined,
      {
        source: 'replay',
        sessionId: 'session-original',
      }
    );

    expect(execute).toHaveBeenCalledWith(
      expect.objectContaining({
        source: 'replay',
        question: 'retry question',
        cardId: 'card-1',
        sessionId: 'session-original',
      })
    );
  });
});
