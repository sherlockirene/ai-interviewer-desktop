import { formatCurrentInterviewQuestion } from 'lib/ai/taskSpecs/formatInterviewKnowledge';
// AI flow tests for InterviewApplicationService.
import { describe, expect, it, vi } from 'vitest';
import type {
  AiTaskStreamEvent,
  AiTaskStreamSession,
  AiTextTaskInput,
  AiProviderTransportResult,
} from 'lib/ai/types';
import type {
  AiServiceFacade,
  AiTaskRequestOptions,
} from 'renderer/facade/domain/InterviewFacade';

import { createMockLogger } from 'lib/logger/__mocks__/mockLogger';
import { InterviewApplicationService } from '../domain/interview/InterviewApplicationService';
import {
  createSttFacade,
  sampleAnswer,
  createAiOrchestrator,
  createTestSttRoute,
  testSttRoute,
} from './InterviewApplicationService.test-helpers';

type TestAiFacadePort = AiServiceFacade & {
  executeAiTask?: (
    input: AiTextTaskInput
  ) => Promise<AiProviderTransportResult>;
};

const sampleResult: AiProviderTransportResult = {
  rawText: JSON.stringify(sampleAnswer),
};

const createStreamCapableAiFacadeForTest = <T extends TestAiFacadePort>(
  aiFacade: T
): AiServiceFacade => {
  const existing = aiFacade.streamAiTask;
  if (existing) {
    return aiFacade;
  }
  return {
    ...aiFacade,
    streamAiTask: (
      input: AiTextTaskInput,
      onEvent: (event: AiTaskStreamEvent) => void
    ): AiTaskStreamSession => {
      const executeAiTask = aiFacade.executeAiTask;
      if (!executeAiTask) {
        throw new Error('test helper requires executeAiTask mock');
      }
      let active = true;
      void executeAiTask(input)
        .then(result => {
          if (!active) {
            return;
          }
          onEvent({ type: 'done', result });
        })
        .catch(error => {
          if (!active) {
            return;
          }
          onEvent({
            type: 'error',
            error: {
              code:
                error &&
                typeof error === 'object' &&
                typeof (error as { code?: unknown }).code === 'string'
                  ? (error as { code: string }).code
                  : 'retryable',
            },
          });
        });
      return {
        cancelMode: 'soft',
        cancel: () => {
          active = false;
          aiFacade.cancelAiTask?.('user_interrupt');
        },
        unsubscribe: () => {
          active = false;
        },
      };
    },
  };
};

describe('InterviewApplicationService (ai flow)', () => {
  it('does not auto-trigger AI when strategy is manual_only', async () => {
    const sttFacade = createSttFacade();
    const executeAiTask = vi.fn().mockResolvedValue(sampleResult);
    const aiFacade = { executeAiTask: executeAiTask };
    const logger = createMockLogger();
    const aiOrchestrator = createAiOrchestrator();
    const service = new InterviewApplicationService({
      sttFacade,
      aiFacade: createStreamCapableAiFacadeForTest(aiFacade),
      aiController: aiOrchestrator,
      options: { getSttRoute: () => testSttRoute, aiTriggerStrategy: 'manual_only', logger }
    });

    await service.handleUserAction({ type: 'STT_START' });
    service.handleSttFinal('Manual final');
    await Promise.resolve();

    expect(executeAiTask).not.toHaveBeenCalled();
  });

  it('does not auto-trigger AI on final when strategy is enabled', async () => {
    const sttFacade = createSttFacade();
    const executeAiTask = vi.fn().mockResolvedValue(sampleResult);
    const aiFacade = { executeAiTask: executeAiTask };
    const logger = createMockLogger();
    const aiOrchestrator = createAiOrchestrator();
    const service = new InterviewApplicationService({
      sttFacade,
      aiFacade: createStreamCapableAiFacadeForTest(aiFacade),
      aiController: aiOrchestrator,
      options: { getSttRoute: () => testSttRoute, aiTriggerStrategy: 'auto_on_final', logger }
    });

    await service.handleUserAction({ type: 'STT_START' });
    service.handleSttFinal('Auto final');
    await Promise.resolve();

    expect(executeAiTask).not.toHaveBeenCalled();
  });

  it('does not auto-trigger AI after reset', async () => {
    const sttFacade = createSttFacade();
    const executeAiTask = vi.fn().mockResolvedValue(sampleResult);
    const aiFacade = { executeAiTask: executeAiTask };
    const logger = createMockLogger();
    const aiOrchestrator = createAiOrchestrator();
    const service = new InterviewApplicationService({
      sttFacade,
      aiFacade: createStreamCapableAiFacadeForTest(aiFacade),
      aiController: aiOrchestrator,
      options: { getSttRoute: () => testSttRoute, aiTriggerStrategy: 'auto_on_final', logger }
    });

    await service.handleUserAction({ type: 'STT_START' });
    await service.handleUserAction({ type: 'RESET_STT' });
    service.handleSttFinal('Final after reset');
    await Promise.resolve();

    expect(executeAiTask).not.toHaveBeenCalled();
  });

  it('handles the public AI timeout terminal event as a retryable error', async () => {
    const sttFacade = createSttFacade();
    const cancelAiTask = vi.fn();
    const streamAiTask = vi.fn(
      (
        _input: AiTextTaskInput,
        onEvent: (event: AiTaskStreamEvent) => void,
        options?: AiTaskRequestOptions
      ) => {
        const timeoutMs = options?.timingPolicy?.firstActivityTimeoutMs;
        if (timeoutMs === undefined) {
          throw new Error('test requires a first-activity timeout');
        }
        /** 中文：模拟公共 Preload 执行器在首个增量超时后发出的终态事件。 */
        const timeoutId = setTimeout(() => {
          onEvent({
            type: 'error',
            error: {
              code: 'timeout',
              reason: 'timeout',
              __aiTimeout: true,
              cancelReason: 'timeout',
              timeoutPhase: 'first_token',
              timeoutMs,
              elapsedMs: timeoutMs,
            },
          });
        }, timeoutMs);
        /** 中文：Facade 会话只负责清理当前测试中的公共超时模拟器。 */
        const clearTimeoutIfActive = (): void => clearTimeout(timeoutId);
        return {
          cancelMode: 'hard' as const,
          cancel: clearTimeoutIfActive,
          unsubscribe: clearTimeoutIfActive,
        };
      }
    );
    const aiFacade = {
      streamAiTask,
      cancelAiTask,
    };
    const logger = createMockLogger();
    const aiOrchestrator = createAiOrchestrator();
    const service = new InterviewApplicationService({
      sttFacade,
      aiFacade: aiFacade,
      aiController: aiOrchestrator,
      options: { getSttRoute: () => testSttRoute, aiRequestTimeoutMs: 50, logger }
    });

    vi.useFakeTimers();
    try {
      const action = service.handleUserAction({
        type: 'AI_REQUEST_ANSWER',
        question: 'timeout question',
      });
      await Promise.resolve();
      await vi.advanceTimersByTimeAsync(60);
      await action;

      expect(streamAiTask).toHaveBeenCalledWith(
        expect.objectContaining({ question: 'timeout question' }),
        expect.any(Function),
        expect.objectContaining({
          timingPolicy: expect.objectContaining({
            mode: 'stream',
            firstActivityTimeoutMs: 50,
          }),
        })
      );
      // 中文：公共超时由 Preload 执行器中止底层请求，Renderer 不应再重复调用取消入口。
      expect(cancelAiTask).not.toHaveBeenCalled();
      expect(service.getViewState().status).toBe('ai_timeout');
      expect(service.getViewState().ai.status).toBe('failed');
    } finally {
      vi.useRealTimers();
    }
  });

  it('runs AI request through waiting, generating, and done', async () => {
    const sttFacade = createSttFacade();
    const aiFacade = {
      executeAiTask: vi.fn().mockResolvedValue(sampleResult),
    };
    const aiOrchestrator = createAiOrchestrator();
    const service = new InterviewApplicationService({
      sttFacade,
      aiFacade: createStreamCapableAiFacadeForTest(aiFacade),
      aiController: aiOrchestrator,
      options: { getSttRoute: () => testSttRoute, logger: createMockLogger() }
    });
    const aiStates: string[] = [];

    service.subscribe(state => {
      aiStates.push(state.ai.status);
    });

    await service.handleUserAction({
      type: 'AI_REQUEST_ANSWER',
      question: 'Explain debouncing.',
    });

    expect(aiFacade.executeAiTask).toHaveBeenCalledWith(
      expect.objectContaining({
        question: 'Explain debouncing.',
      })
    );
    expect(service.getViewState().ai).toMatchObject({
      status: 'completed',
      question: 'Explain debouncing.',
      answer: sampleAnswer,
      cardId: 'card_0',
    });
    expect(service.getViewState().status).toBe('generated');
    expect(aiStates[0]).toBe('idle');
  });

  it('passes structured aiInput through to aiFacade.executeAiTask', async () => {
    const sttFacade = createSttFacade();
    const aiFacade = {
      executeAiTask: vi.fn().mockResolvedValue(sampleResult),
    };
    const aiOrchestrator = createAiOrchestrator();
    const service = new InterviewApplicationService({
      sttFacade,
      aiFacade: createStreamCapableAiFacadeForTest(aiFacade),
      aiController: aiOrchestrator,
      options: { getSttRoute: () => testSttRoute, logger: createMockLogger() }
    });

    await service.handleUserAction({
      type: 'AI_REQUEST_ANSWER',
      question: 'Describe the screenshot',
      aiInput: {
        question: 'Describe the screenshot',
        messages: [
          {
            role: 'user',
            content: 'Describe the screenshot',
            images: ['img-1', 'img-2'],
          },
        ],
      },
    });

    expect(aiFacade.executeAiTask).toHaveBeenCalledWith(
      expect.objectContaining({
        question: 'Describe the screenshot',
        messages: [
          expect.objectContaining({
            role: 'user',
            content: formatCurrentInterviewQuestion('Describe the screenshot'),
            images: ['img-1', 'img-2'],
          }),
        ],
      })
    );
  });

  it('updates stream metadata during AI streaming lifecycle', async () => {
    const sttFacade = createSttFacade();
    let emit:
      | ((event: import('lib/ai/types').AiTaskStreamEvent) => void)
      | undefined;
    const aiFacade = {
      executeAiTask: vi.fn().mockResolvedValue(sampleResult),
      streamAiTask: vi.fn((_, onEvent) => {
        emit = onEvent;
        return {
          cancelMode: 'hard' as const,
          cancel: () => undefined,
          unsubscribe: () => undefined,
        };
      }),
    };
    const aiOrchestrator = createAiOrchestrator();
    const service = new InterviewApplicationService({
      sttFacade,
      aiFacade: createStreamCapableAiFacadeForTest(aiFacade),
      aiController: aiOrchestrator,
      options: { getSttRoute: () => testSttRoute, logger: createMockLogger() }
    });

    const actionPromise = service.handleUserAction({
      type: 'AI_REQUEST_ANSWER',
      question: 'Explain stream lifecycle.',
    });
    await vi.waitFor(() => expect(emit).toBeDefined());

    emit?.({
      type: 'text-delta',
      delta: {
        text: '{"explanation":"Partial explanation"}',
      },
    });
    expect(service.getViewState().ai).toMatchObject({
      status: 'streaming',
      stream: {
        phase: 'streaming',
        partialAnswer: {
          // 中文：流式正文由请求作用域叶子订阅，父级生命周期状态不再保存增量答案。
          explanation: '',
        },
      },
    });

    emit?.({
      type: 'fallback',
      fallback: {
        reason: 'stream_failed',
        message: 'fallback to batch',
      },
    });
    expect(service.getViewState().ai).toMatchObject({
      status: 'streaming',
      stream: {
        phase: 'streaming',
        partialAnswer: {
          // 中文：fallback 只改变公共终态流程，不把高频正文重新写回父级状态。
          explanation: '',
        },
      },
    });

    emit?.({
      type: 'done',
      result: sampleResult,
    });
    await actionPromise;

    expect(aiFacade.executeAiTask).not.toHaveBeenCalled();
    expect(service.getViewState().ai).toMatchObject({
      status: 'completed',
      answer: sampleAnswer,
    });
  });

  it('cancels AI requests and ignores late results', async () => {
    let resolveAnswer: ((value: typeof sampleResult) => void) | undefined;
    const sttFacade = createSttFacade();
    const aiFacade = {
      executeAiTask: vi.fn().mockImplementation(
        () =>
          new Promise<typeof sampleResult>(resolve => {
            resolveAnswer = resolve;
          })
      ),
      cancelAiTask: vi.fn(),
    };
    const aiOrchestrator = createAiOrchestrator();
    const service = new InterviewApplicationService({
      sttFacade,
      aiFacade: createStreamCapableAiFacadeForTest(aiFacade),
      aiController: aiOrchestrator,
      options: { getSttRoute: () => testSttRoute, logger: createMockLogger() }
    });

    const requestPromise = service.handleUserAction({
      type: 'AI_REQUEST_ANSWER',
      question: 'Explain retries.',
    });
    await vi.waitFor(() => expect(resolveAnswer).toBeDefined());
    service.handleUserAction({ type: 'AI_CANCEL_ANSWER' });
    resolveAnswer?.(sampleResult);
    await requestPromise;

    expect(aiFacade.cancelAiTask).toHaveBeenCalledWith(
      'user_interrupt',
      { scopeKey: 'interview-answer:card:card_0' }
    );
    expect(service.getViewState().ai).toEqual({ status: 'idle' });
    expect(service.getViewState().status).toBe('idle');
  });

  it('uses the latest AI request when a newer request arrives', async () => {
    let resolveFirst: ((value: typeof sampleResult) => void) | undefined;
    const sttFacade = createSttFacade();
    const aiFacade = {
      executeAiTask: vi
        .fn()
        .mockImplementationOnce(
          () =>
            new Promise<typeof sampleResult>(resolve => {
              resolveFirst = resolve;
            })
        )
        .mockResolvedValue(sampleResult),
    };
    const logger = createMockLogger();
    const aiOrchestrator = createAiOrchestrator();
    const service = new InterviewApplicationService({
      sttFacade,
      aiFacade: createStreamCapableAiFacadeForTest(aiFacade),
      aiController: aiOrchestrator,
      options: { getSttRoute: () => testSttRoute, logger }
    });

    const firstRequest = service.handleUserAction({
      type: 'AI_REQUEST_ANSWER',
      question: 'First question',
    });
    const secondRequest = service.handleUserAction({
      type: 'AI_REQUEST_ANSWER',
      question: 'Second question',
    });

    await vi.waitFor(() => expect(resolveFirst).toBeDefined());
    resolveFirst?.(sampleResult);
    await Promise.all([firstRequest, secondRequest]);

    expect(aiFacade.executeAiTask).toHaveBeenLastCalledWith(
      expect.objectContaining({ question: 'Second question' })
    );
    expect(service.getViewState().ai).toMatchObject({
      status: 'completed',
      question: 'Second question',
      answer: sampleAnswer,
    });
    expect(service.getViewState().status).toBe('generated');
  });

  it('keeps STT updates during AI generation', async () => {
    let resolveAnswer: ((value: typeof sampleResult) => void) | undefined;
    const sttFacade = createSttFacade();
    const aiFacade = {
      executeAiTask: vi.fn().mockImplementation(
        () =>
          new Promise<typeof sampleResult>(resolve => {
            resolveAnswer = resolve;
          })
      ),
    };
    const aiOrchestrator = createAiOrchestrator();
    const service = new InterviewApplicationService({
      sttFacade,
      aiFacade: createStreamCapableAiFacadeForTest(aiFacade),
      aiController: aiOrchestrator,
      options: { getSttRoute: () => testSttRoute, logger: createMockLogger() }
    });

    await service.handleUserAction({ type: 'STT_START' });
    const requestPromise = service.handleUserAction({
      type: 'AI_REQUEST_ANSWER',
      question: 'Explain streaming.',
    });
    service.handleSttPartial('Streaming is');

    expect(service.getViewState().stt).toEqual({
      status: 'listening',
      partialText: 'Streaming is',
      questionDisplayMode: 'raw',
    });

    await vi.waitFor(() => expect(resolveAnswer).toBeDefined());
    resolveAnswer?.(sampleResult);
    await requestPromise;
    expect(service.getViewState().stt.status).toBe('listening');
    expect(service.getViewState().ai.status).toBe('completed');
    expect(service.getViewState().status).toBe('generated');
  });

  it('resets AI without stopping STT', async () => {
    const sttFacade = createSttFacade();
    const aiFacade = {
      executeAiTask: vi.fn().mockResolvedValue(sampleResult),
      cancelAiTask: vi.fn(),
    };
    const aiOrchestrator = createAiOrchestrator();
    const service = new InterviewApplicationService({
      sttFacade,
      aiFacade: createStreamCapableAiFacadeForTest(aiFacade),
      aiController: aiOrchestrator,
      options: { getSttRoute: () => testSttRoute, logger: createMockLogger() }
    });

    await service.handleUserAction({ type: 'STT_START' });
    await service.handleUserAction({
      type: 'AI_REQUEST_ANSWER',
      question: 'Explain retries.',
    });
    await service.handleUserAction({ type: 'RESET_AI' });

    expect(service.getViewState().ai.status).toBe('idle');
    expect(service.getViewState().stt.status).toBe('listening');
    expect(service.getViewState().status).toBe('capturing');
  });

  it('allows AI_REQUEST_ANSWER again after ai is done', async () => {
    const sttFacade = createSttFacade();
    const executeAiTask = vi.fn().mockResolvedValue(sampleResult);
    const aiFacade = { executeAiTask: executeAiTask };
    const aiOrchestrator = createAiOrchestrator();
    const service = new InterviewApplicationService({
      sttFacade,
      aiFacade: createStreamCapableAiFacadeForTest(aiFacade),
      aiController: aiOrchestrator,
      options: { getSttRoute: () => testSttRoute, logger: createMockLogger() }
    });

    await service.handleUserAction({
      type: 'AI_REQUEST_ANSWER',
      question: 'First answer',
    });
    await service.handleUserAction({
      type: 'AI_REQUEST_ANSWER',
      question: 'Second answer',
    });

    expect(executeAiTask).toHaveBeenCalledTimes(2);
    expect(executeAiTask).toHaveBeenLastCalledWith(
      expect.objectContaining({ question: 'Second answer' })
    );
  });

  it('does not implicitly trigger AI when STT window commit fails', async () => {
    const sttFacade = {
      ...createSttFacade(),
      commitWindowNow: vi.fn().mockRejectedValue({ code: 'retryable' }),
    };
    const executeAiTask = vi.fn().mockResolvedValue(sampleResult);
    const aiFacade = { executeAiTask: executeAiTask };
    const aiOrchestrator = createAiOrchestrator();
    const service = new InterviewApplicationService({
      sttFacade,
      aiFacade: createStreamCapableAiFacadeForTest(aiFacade),
      aiController: aiOrchestrator,
      options: { getSttRoute: () => testSttRoute, logger: createMockLogger() }
    });

    await service.handleUserAction({ type: 'STT_START' });
    await service.handleUserAction({ type: 'STT_WINDOW_COMMIT' });

    expect(sttFacade.commitWindowNow).toHaveBeenCalledTimes(1);
    expect(executeAiTask).not.toHaveBeenCalled();
    expect(service.getViewState().stt.commitFailed).toBe(true);
  });

  it('发送问题时句窗识别失败不能继续发起 AI', async () => {
    const sttFacade = { ...createSttFacade(), commitWindowNow: vi.fn().mockResolvedValue(undefined) };
    const executeAiTask = vi.fn().mockResolvedValue(sampleResult);
    const service = new InterviewApplicationService({
      sttFacade, aiFacade: createStreamCapableAiFacadeForTest({ executeAiTask }),
      aiController: createAiOrchestrator(), options: { getSttRoute: () => createTestSttRoute('tencent-asr'), logger: createMockLogger() },
    });
    await service.handleUserAction({ type: 'STT_START' });
    await expect(service.handleUserAction({ type: 'AI_REQUEST_ANSWER', question: '部分问题' }))
      .rejects.toMatchObject({ reason: 'stt_commit_window_failed' });
    expect(sttFacade.commitWindowNow).toHaveBeenCalledOnce();
    expect(executeAiTask).not.toHaveBeenCalled();
    expect(service.getViewState().stt.commitFailed).toBe(true);
  });

  it('keeps commit and AI request as explicit ordered actions', async () => {
    const sttFacade = {
      ...createSttFacade(),
      commitWindowNow: vi.fn().mockResolvedValue(undefined),
    };
    const executeAiTask = vi.fn().mockResolvedValue(sampleResult);
    const aiFacade = { executeAiTask: executeAiTask };
    const aiOrchestrator = createAiOrchestrator();
    const service = new InterviewApplicationService({
      sttFacade,
      aiFacade: createStreamCapableAiFacadeForTest(aiFacade),
      aiController: aiOrchestrator,
      options: { getSttRoute: () => testSttRoute, logger: createMockLogger() }
    });

    await service.handleUserAction({ type: 'STT_START' });
    await service.handleUserAction({ type: 'STT_WINDOW_COMMIT' });
    await service.handleUserAction({
      type: 'AI_REQUEST_ANSWER',
      question: 'ordered request',
    });

    expect(sttFacade.commitWindowNow).toHaveBeenCalledTimes(1);
    expect(executeAiTask).toHaveBeenCalledWith(
      expect.objectContaining({
        question: 'ordered request',
      })
    );
    expect(sttFacade.commitWindowNow.mock.invocationCallOrder[0]).toBeLessThan(
      executeAiTask.mock.invocationCallOrder[0]
    );
  });

  it('ignores AI cancel when not generating', async () => {
    const sttFacade = createSttFacade();
    const aiFacade = {
      executeAiTask: vi.fn().mockResolvedValue(sampleResult),
      cancelAiTask: vi.fn(),
    };
    const logger = createMockLogger();
    const aiOrchestrator = createAiOrchestrator();
    const service = new InterviewApplicationService({
      sttFacade,
      aiFacade: createStreamCapableAiFacadeForTest(aiFacade),
      aiController: aiOrchestrator,
      options: { getSttRoute: () => testSttRoute, logger }
    });

    await service.handleUserAction({ type: 'AI_CANCEL_ANSWER' });

    expect(aiFacade.cancelAiTask).not.toHaveBeenCalled();
    expect(logger.info).toHaveBeenCalledWith('ignored_intent', {
      intent: 'AI_CANCEL_ANSWER',
      reason: 'ai_not_generating',
      sttStatus: 'idle',
      aiStatus: 'idle',
    });
  });

  it('ignores AI requests with empty question text', async () => {
    const sttFacade = createSttFacade();
    const aiFacade = {
      executeAiTask: vi.fn().mockResolvedValue(sampleResult),
    };
    const logger = createMockLogger();
    const aiOrchestrator = createAiOrchestrator();
    const service = new InterviewApplicationService({
      sttFacade,
      aiFacade: createStreamCapableAiFacadeForTest(aiFacade),
      aiController: aiOrchestrator,
      options: { getSttRoute: () => testSttRoute, logger }
    });

    await service.handleUserAction({
      type: 'AI_REQUEST_ANSWER',
      question: '',
    });

    expect(aiFacade.executeAiTask).not.toHaveBeenCalled();
    expect(logger.info).toHaveBeenCalledWith('ignored_intent', {
      intent: 'AI_REQUEST_ANSWER',
      reason: 'empty_question',
      sttStatus: 'idle',
      aiStatus: 'idle',
    });
  });

  it('logs state transitions for RESET_AI', async () => {
    const sttFacade = createSttFacade();
    const aiFacade = {
      executeAiTask: vi.fn().mockResolvedValue(sampleResult),
      cancelAiTask: vi.fn(),
    };
    const logger = createMockLogger();
    const aiOrchestrator = createAiOrchestrator();
    const service = new InterviewApplicationService({
      sttFacade,
      aiFacade: createStreamCapableAiFacadeForTest(aiFacade),
      aiController: aiOrchestrator,
      options: { getSttRoute: () => testSttRoute, logger }
    });

    await service.handleUserAction({
      type: 'AI_REQUEST_ANSWER',
      question: 'Explain retries.',
    });
    await service.handleUserAction({ type: 'RESET_AI' });

    expect(logger.info).toHaveBeenCalledWith('state_transition', {
      intent: 'RESET_AI',
      from: {
        sttStatus: 'idle',
        aiStatus: 'completed',
        questionDisplayMode: 'raw',
        hasPartial: false,
        hasFinal: false,
        hasFormatted: false,
      },
      to: {
        sttStatus: 'idle',
        aiStatus: 'idle',
        questionDisplayMode: 'raw',
        hasPartial: false,
        hasFinal: false,
        hasFormatted: false,
      },
    });
  });

  it('logs state transitions for RESET_ALL', async () => {
    const sttFacade = createSttFacade();
    const aiFacade = {
      executeAiTask: vi.fn().mockResolvedValue(sampleResult),
      cancelAiTask: vi.fn(),
    };
    const logger = createMockLogger();
    const aiOrchestrator = createAiOrchestrator();
    const service = new InterviewApplicationService({
      sttFacade,
      aiFacade: createStreamCapableAiFacadeForTest(aiFacade),
      aiController: aiOrchestrator,
      options: { getSttRoute: () => testSttRoute, logger }
    });

    await service.handleUserAction({ type: 'STT_START' });
    service.handleSttFinal('Reset all');
    await service.handleUserAction({
      type: 'AI_REQUEST_ANSWER',
      question: 'Reset all',
    });
    await service.handleUserAction({ type: 'RESET_ALL' });

    expect(logger.info).toHaveBeenCalledWith('state_transition', {
      intent: 'RESET_ALL',
      from: {
        sttStatus: 'listening',
        aiStatus: 'completed',
        questionDisplayMode: 'raw',
        hasPartial: false,
        hasFinal: true,
        hasFormatted: true,
      },
      to: {
        sttStatus: 'idle',
        aiStatus: 'idle',
        questionDisplayMode: 'raw',
        hasPartial: false,
        hasFinal: false,
        hasFormatted: false,
      },
    });
  });
});
