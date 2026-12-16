// 并发请求的生命周期和一次性终态隔离测试。

import { describe, expect, it, vi } from 'vitest';

import { InterviewAnswerApplicationService } from '../application/ai/InterviewAnswerApplicationService';
import type { AiTaskBusinessAdapter } from '../application/flows/ai/aiTaskBusinessAdapter';
import { createTestAiTaskRequestController } from '../application/flows/ai/__test__/testAiTaskRequestController';
import type { LoggerPort } from '../domain/ports/logger';
import type { ConfigPort } from '../domain/ports/config';
import type { CardStrategy, CardStrategyFactory } from '../application/ai/CardStrategyFactory';

describe('AI 请求的并发和代际隔离', () => {
  it('不同卡片的请求只共享公共能力，不共享生命周期状态', () => {
    const requestControllerA = createTestAiTaskRequestController();
    const requestControllerB = createTestAiTaskRequestController();

    const requestA = requestControllerA.start({
      scope: {
        taskType: 'interview-answer',
        target: 'card',
        cardId: 'card-A',
        requestId: 'request-A',
      },
      question: 'Question A',
    });
    const requestB = requestControllerB.start({
      scope: {
        taskType: 'interview-answer',
        target: 'card',
        cardId: 'card-B',
        requestId: 'request-B',
      },
      question: 'Question B',
    });
    requestControllerA.markStreaming(requestA.generation);
    requestControllerB.markStreaming(requestB.generation);

    expect(requestControllerA.getState()).toMatchObject({
      status: 'streaming',
      question: 'Question A',
      cardId: 'card-A',
    });
    expect(requestControllerB.getState()).toMatchObject({
      status: 'streaming',
      question: 'Question B',
      cardId: 'card-B',
    });
  });

  it('一张卡片完成不会改变另一张卡片的流式生命周期', () => {
    const requestControllerA = createTestAiTaskRequestController();
    const requestControllerB = createTestAiTaskRequestController();
    const requestA = requestControllerA.start({
      scope: {
        taskType: 'interview-answer',
        target: 'card',
        cardId: 'card-A',
        requestId: 'request-A',
      },
      question: 'Q1',
    });
    const requestB = requestControllerB.start({
      scope: {
        taskType: 'interview-answer',
        target: 'card',
        cardId: 'card-B',
        requestId: 'request-B',
      },
      question: 'Q2',
    });
    requestControllerA.markStreaming(requestA.generation);
    requestControllerB.markStreaming(requestB.generation);
    requestControllerB.publishPresentation(
      {
        phase: 'completed',
        rawText: 'B done',
        result: {
          summary: 'B complete',
          keyPoints: ['B1'],
          explanation: 'B done',
        },
      },
      requestB.generation
    );
    requestControllerB.markCompleted(requestB.generation);

    expect(requestControllerA.getState().status).toBe('streaming');
    expect(requestControllerB.getState().status).toBe('completed');
    expect(requestControllerB.getPresentationSnapshot()).toMatchObject({
      result: { summary: 'B complete' },
    });
  });

  it('旧代际只能被公共生命周期拒绝，不能覆盖新请求终态', () => {
    const requestController = createTestAiTaskRequestController();
    const requestA = requestController.start({
      scope: {
        taskType: 'interview-answer',
        target: 'card',
        cardId: 'card-1',
        requestId: 'request-A',
      },
      question: 'first',
    });
    requestController.markStreaming(requestA.generation);
    requestController.markStopped(requestA.generation);

    const requestB = requestController.start({
      scope: {
        taskType: 'interview-answer',
        target: 'card',
        cardId: 'card-1',
        requestId: 'request-B',
      },
      question: 'second',
    });
    requestController.markStreaming(requestB.generation);

    expect(requestController.markCompleted(requestA.generation)).toBe(false);
    expect(requestController.getState()).toMatchObject({
      status: 'streaming',
      generation: requestB.generation,
      question: 'second',
    });
  });

  it('取消后仍可在同一请求作用域交付已收到的 partial', () => {
    const requestController = createTestAiTaskRequestController();
    const request = requestController.start({
      scope: {
        taskType: 'interview-answer',
        target: 'card',
        cardId: 'card-1',
        requestId: 'request-cancel',
      },
      question: 'cancelable',
    });
    requestController.markStreaming(request.generation);
    requestController.markStopped(request.generation);
    requestController.publishPresentation(
      {
        phase: 'stopped',
        rawText: '已收到的内容',
        result: { summary: '已收到的内容', keyPoints: [], explanation: '' },
      },
      request.generation
    );

    expect(requestController.getState().status).toBe('stopped');
    expect(requestController.getPresentationSnapshot()).toMatchObject({
      phase: 'stopped',
      result: { summary: '已收到的内容' },
    });
  });
});

describe('InterviewAnswerApplicationService 的请求身份接线', () => {
  /** 中文：构造只包含公共输入准备和传输入口的业务适配器。 */
  const createMockDeps = () => {
    const requestController = createTestAiTaskRequestController();
    const mockAiTaskBusinessAdapter: AiTaskBusinessAdapter = {
      prepareTaskInput: vi.fn().mockResolvedValue({
        prompt: 'Test prompt',
        structuredInput: { question: 'Test question' },
        requestMetadata: {
          requestId: 1,
          cardId: 'card-123',
          shortTermEnabled: false,
          longTermEnabled: false,
          shortTermCount: 0,
          longTermTopK: 0,
          knowledgeBaseCount: 0,
        },
        requestLogBase: {
          requestId: 1,
          cardId: 'card-123',
          shortTermEnabled: false,
          longTermEnabled: false,
          shortTermCount: 0,
          longTermTopK: 0,
          knowledgeBaseCount: 0,
          timeoutMs: 60000,
        },
        buildPromptDigestMeta: vi.fn(),
        longTermBlockCount: 0,
      }),
      executeWaitTask: vi.fn(),
      executeWaitTaskWithDelivery: vi.fn(),
      executeStreamTask: vi.fn(() => {
        throw new Error('stream not needed in this test');
      }),
      reportFailure: vi.fn(),
    };
    const mockCardStrategy: CardStrategy = {
      resolveCardId: vi.fn().mockResolvedValue('card-123'),
      saveAnswer: vi.fn().mockResolvedValue(undefined),
    } as unknown as CardStrategy;

    return {
      requestController,
      mockAiTaskBusinessAdapter,
      mockLogger: {
        debug: vi.fn(),
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
      } as unknown as LoggerPort,
      mockConfig: {
        getRequestTimeoutMs: () => ({ total: 60000 }),
        getMemoryConfig: () => ({ enabled: false, longTermLimit: 5, shortTermLimit: 10 }),
        getInterviewContext: () => ({ enabled: false }),
        getMaxConcurrentRequests: () => 1,
      } as unknown as ConfigPort,
      mockCardStrategyFactory: {
        create: vi.fn().mockReturnValue(mockCardStrategy),
      } as unknown as CardStrategyFactory,
    };
  };

  it('不同卡片请求使用各自的请求作用域身份', async () => {
    InterviewAnswerApplicationService.resetInFlightForTest();
    const deps1 = createMockDeps();
    const deps2 = createMockDeps();
    const useCase = new InterviewAnswerApplicationService(
      deps1.mockAiTaskBusinessAdapter,
      deps1.mockLogger,
      deps1.mockConfig,
      deps1.mockCardStrategyFactory
    );

    await useCase.execute({
      source: 'replay',
      question: 'Question A',
      cardId: 'card-A',
      requestController: deps1.requestController,
    });
    await useCase.execute({
      source: 'replay',
      question: 'Question B',
      cardId: 'card-B',
      requestController: deps2.requestController,
    });

    expect(deps1.requestController.getCurrentPresentationScope()).toMatchObject({
      taskType: 'interview-answer',
      target: 'card',
      cardId: 'card-123',
      requestId: '1',
    });
    expect(deps2.requestController.getCurrentPresentationScope()).toMatchObject({
      taskType: 'interview-answer',
      target: 'card',
      cardId: 'card-123',
      requestId: '2',
    });
  });
});
