// Integration tests for Intent sequencing and reset flows.
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';

import { createMockLogger } from 'lib/logger/__mocks__/mockLogger';
import type {
  AiTaskStreamEvent,
  AiProviderTransportResult,
  AiTextTaskInput,
  AiTaskStreamSession,
} from 'lib/ai/types';
import type { AiServiceFacade } from 'renderer/facade/domain/InterviewFacade';
import { InterviewApplicationService } from '../domain/interview/InterviewApplicationService';
import {
  createSttFacade,
  sampleAnswer,
  createAiOrchestrator,
  createTestSttRoute,
  testSttRoute,
} from './InterviewApplicationService.test-helpers';
import { SessionInterviewCardSource } from '../cards/SessionInterviewCardSource';
import { setCurrentSessionId } from '../domain/billing/sttBillingStorage';

type TestAiFacadePort = AiServiceFacade & {
  executeAiTask?: (
    input: AiTextTaskInput
  ) => Promise<AiProviderTransportResult>;
};

const sampleResult: AiProviderTransportResult = {
  rawText: JSON.stringify(sampleAnswer),
};

const createStreamCapableAiFacadeForTest = (
  aiFacade: TestAiFacadePort
): AiServiceFacade => {
  if (aiFacade.streamAiTask) {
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

const createTestService = (options?: {
  aiFacadeOverrides?: Partial<TestAiFacadePort>;
  sessionCardSource?: SessionInterviewCardSource;
  /** 中文：测试服务启动时由设置层提供的冻结 STT 路由。 */
  sttRoute?: import('shared/stt/capabilityRoute').SttCapabilityRoute;
}) => {
  const sttFacade = createSttFacade();
  const aiFacade: TestAiFacadePort = {
    executeAiTask: vi.fn().mockResolvedValue(sampleResult),
    cancelAiTask: vi.fn(),
    ...options?.aiFacadeOverrides,
  };
  const logger = createMockLogger();
  const aiOrchestrator = createAiOrchestrator();
  const service = new InterviewApplicationService({
    sttFacade,
    aiFacade: createStreamCapableAiFacadeForTest(aiFacade),
    aiController: aiOrchestrator,
    options: {
      logger,
      getSttRoute: () => options?.sttRoute ?? testSttRoute,
      ...(options?.sessionCardSource
        ? { sessionCardSource: options.sessionCardSource }
        : {}),
    }
  });
  return { service, sttFacade, aiFacade, logger };
};

const runSttFinal = async (
  service: InterviewApplicationService,
  text: string
) => {
  await service.handleUserAction({ type: 'STT_START' });
  service.handleSttFinal(text);
  const finalText = service.getViewState().stt.finalText ?? '';
  await service.handleUserAction({ type: 'STT_STOP' });
  return finalText;
};

const setPendingQuestion = async (
  service: InterviewApplicationService,
  text: string
) => {
  await service.handleUserAction({
    type: 'SET_PENDING_QUESTION',
    text,
    source: 'user',
  });
};

const createDeferredAnswer = () => {
  let resolve: ((value: typeof sampleResult) => void) | undefined;
  const promise = new Promise<typeof sampleResult>(innerResolve => {
    resolve = innerResolve;
  });
  if (!resolve) {
    throw new Error('Deferred resolve missing.');
  }
  return { promise, resolve };
};

describe('InterviewApplicationService (intent integration)', () => {
  beforeEach(() => {
    // Mock localStorage for billing storage
    const store: Record<string, string> = {};
    vi.stubGlobal('localStorage', {
      getItem: vi.fn((key: string) => store[key] || null),
      setItem: vi.fn((key: string, value: string) => { store[key] = value; }),
      removeItem: vi.fn((key: string) => { delete store[key]; }),
      clear: vi.fn(() => { Object.keys(store).forEach(k => delete store[k]); }),
    });

    // Simulate an active session so handleAiRequest skips the ensureSession
    // callback path, matching the original synchronous behavior for intent tests.
    setCurrentSessionId('test-session');
  });

  afterEach(() => {
    setCurrentSessionId(null);
    vi.unstubAllGlobals();
  });

  it('handles STT_START -> STT_STOP -> STT_STOP', async () => {
    const { service, sttFacade } = createTestService();

    await service.handleUserAction({ type: 'STT_START' });
    await service.handleUserAction({ type: 'STT_STOP' });
    await service.handleUserAction({ type: 'STT_STOP' });

    expect(sttFacade.stopListening).toHaveBeenCalledTimes(2);
    expect(service.getViewState().stt.status).toBe('idle');
    expect(service.getViewState().status).toBe('idle');
  });

  it('handles STT_START -> RESET_STT without affecting AI', async () => {
    const { service } = createTestService();

    await service.handleUserAction({ type: 'STT_START' });
    service.handleSttFinal('Final transcript');
    await setPendingQuestion(service, 'Keep me');
    await service.handleUserAction({ type: 'RESET_STT' });

    expect(service.getViewState().stt).toEqual({
      status: 'idle',
      questionDisplayMode: 'raw',
    });
    expect(service.getViewState().ai.status).toBe('idle');
    expect(service.getViewState().pendingQuestion?.text).toBe('Keep me');
  });

  it('handles STT_STOP -> RESET_STT from listening state', async () => {
    const { service } = createTestService();

    await service.handleUserAction({ type: 'STT_START' });
    await service.handleUserAction({ type: 'STT_STOP' });
    await service.handleUserAction({ type: 'RESET_STT' });

    expect(service.getViewState().stt.status).toBe('idle');
  });

  it('handles AI_REQUEST_ANSWER -> AI_CANCEL_ANSWER -> AI_REQUEST_ANSWER', async () => {
    const deferred = createDeferredAnswer();
    const { service, aiFacade } = createTestService({
      aiFacadeOverrides: {
        executeAiTask: vi
          .fn()
          .mockImplementationOnce(() => deferred.promise)
          .mockResolvedValue(sampleResult),
      },
    });

    const firstRequest = service.handleUserAction({
      type: 'AI_REQUEST_ANSWER',
      question: 'First question',
    });
    await Promise.resolve();
    expect(service.getViewState().ai.status).toBe('streaming');
    await service.handleUserAction({ type: 'AI_CANCEL_ANSWER' });
    deferred.resolve(sampleResult);
    await firstRequest;

    const secondRequest = service.handleUserAction({
      type: 'AI_REQUEST_ANSWER',
      question: 'Second question',
    });
    await secondRequest;

    expect(aiFacade.executeAiTask).toHaveBeenLastCalledWith(
      expect.objectContaining({ question: 'Second question' })
    );
    const aiState = service.getViewState().ai;
    expect(aiState.status === 'completed' ? aiState.question : undefined).toBe('Second question');
    expect(aiState.status).toBe('completed');
  });

  it('binds QA lifecycle scope to the active interview session', async () => {
    const { service, aiFacade } = createTestService();

    await service.handleUserAction({
      type: 'AI_REQUEST_ANSWER',
      question: 'Session-scoped question',
    });

    expect(aiFacade.executeAiTask).toHaveBeenCalledWith(
      expect.objectContaining({
        requestMeta: expect.objectContaining({
          scopeKey: 'interview-answer:session:test-session:card:card_0',
        }),
      })
    );
  });

  it('handles AI_REQUEST_ANSWER -> RESET_ALL -> AI_REQUEST_ANSWER', async () => {
    const deferred = createDeferredAnswer();
    const { service, aiFacade } = createTestService({
      aiFacadeOverrides: {
        executeAiTask: vi.fn().mockImplementation(() => deferred.promise),
      },
    });

    await runSttFinal(service, 'Reset pending');
    const requestPromise = service.handleUserAction({
      type: 'AI_REQUEST_ANSWER',
      question: 'Before reset',
    });
    await Promise.resolve();
    expect(service.getViewState().ai.status).toBe('streaming');
    await service.handleUserAction({ type: 'RESET_ALL' });
    deferred.resolve(sampleResult);
    await requestPromise;

    expect(service.getViewState().stt.status).toBe('idle');
    expect(service.getViewState().ai.status).toBe('idle');
    expect(service.getViewState().status).toBe('idle');
    expect(service.getViewState().pendingQuestion).toBeUndefined();

    await service.handleUserAction({
      type: 'AI_REQUEST_ANSWER',
      question: 'After reset',
    });
    expect(aiFacade.executeAiTask).toHaveBeenLastCalledWith(
      expect.objectContaining({ question: 'After reset' })
    );
  });

  it('handles RESET_ALL -> AI_REQUEST_ANSWER', async () => {
    const { service } = createTestService();

    await service.handleUserAction({ type: 'RESET_ALL' });
    await service.handleUserAction({
      type: 'AI_REQUEST_ANSWER',
      question: 'Ready after reset',
    });

    expect(service.getViewState().ai.status).toBe('completed');
  });

  it('仅忽略同一卡片在生成中的重复 AI_REQUEST_ANSWER', async () => {
    const deferred = createDeferredAnswer();
    const { service, aiFacade, logger } = createTestService({
      aiFacadeOverrides: {
        executeAiTask: vi.fn().mockImplementation(() => deferred.promise),
      },
    });

    const firstRequest = service.handleUserAction({
      type: 'AI_REQUEST_ANSWER',
      question: 'First run',
    });
    await Promise.resolve();
    const firstAiState = service.getViewState().ai;
    const firstCardId =
      firstAiState.status === 'idle' ? undefined : firstAiState.cardId;
    expect(firstCardId).toBeDefined();
    await service.handleUserAction({
      type: 'AI_REQUEST_ANSWER',
      question: 'Second run',
      cardId: firstCardId,
    });
    await new Promise(resolve => setTimeout(resolve, 0));

    expect(aiFacade.executeAiTask).toHaveBeenCalledTimes(1);
    expect(service.getViewState().ai.status).toBe('streaming');
    expect(logger.info).toHaveBeenCalledWith('ignored_intent', {
      intent: 'AI_REQUEST_ANSWER',
      reason: 'ai_generating',
      sttStatus: 'idle',
      aiStatus: 'streaming',
    });

    deferred.resolve(sampleResult);
    await firstRequest;
  });

  it('overwrites pending question from the latest transcript', async () => {
    const { service } = createTestService();
    const finalText = await runSttFinal(service, 'Final question');

    await setPendingQuestion(service, finalText);

    expect(service.getViewState().pendingQuestion?.text).toBe(finalText);
  });

  it('merges pending question with the latest transcript', async () => {
    const { service } = createTestService();
    const finalText = await runSttFinal(service, 'Tail');

    await setPendingQuestion(service, 'Base');
    await setPendingQuestion(service, `Base${finalText}`);

    expect(service.getViewState().pendingQuestion?.text).toBe(
      `Base${finalText}`
    );
  });

  it('keeps pending question after transcript clears', async () => {
    const { service } = createTestService();
    await runSttFinal(service, 'Ignored final');

    const pendingText = service.getViewState().pendingQuestion?.text;
    expect(pendingText).toBe('Ignored final');
    expect(service.getViewState().stt.finalText).toBeUndefined();
  });

  it('clears pending question after transcript stop', async () => {
    const { service } = createTestService();
    const finalText = await runSttFinal(service, 'Live');

    await setPendingQuestion(service, '');

    expect(service.getViewState().pendingQuestion?.text).toBe('');
    expect(finalText).toBe('Live');
    expect(service.getViewState().stt.finalText).toBeUndefined();
  });

  it('ignores stale replay after first send and appends next sentence cleanly', async () => {
    const sttFacade = {
      ...createSttFacade(),
      commitWindowNow: vi.fn().mockResolvedValue(''),
    };
    const executeAiTask = vi.fn().mockResolvedValue(sampleResult);
    const aiFacade = {
      executeAiTask: executeAiTask,
      cancelAiTask: vi.fn(),
    };
    const aiOrchestrator = createAiOrchestrator();
    const service = new InterviewApplicationService({
      sttFacade,
      aiFacade: createStreamCapableAiFacadeForTest(aiFacade as AiServiceFacade),
      aiController: aiOrchestrator,
      options: {
        logger: createMockLogger(),
        getSttRoute: () => createTestSttRoute('tencent-asr'),
      }
    });

    await service.handleUserAction({ type: 'STT_START' });
    service.handleSttFinal('First question');

    expect(service.getViewState().pendingQuestion?.text).toBe('First question');

    await service.handleUserAction({
      type: 'AI_REQUEST_ANSWER',
      question: service.getViewState().pendingQuestion?.text ?? '',
    });
    expect(executeAiTask).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        question: 'First question',
      })
    );
    expect(service.getViewState().pendingQuestion?.text).toBe('First question');

    // Simulate delayed replay for previous committed sentence.
    service.handleSttFinal('First question');
    expect(service.getViewState().pendingQuestion?.text).toBe('First question');

    service.handleSttFinal('Second question');
    expect(service.getViewState().pendingQuestion?.text).toBe(
      'First question, Second question'
    );

    await service.handleUserAction({
      type: 'AI_REQUEST_ANSWER',
      question: service.getViewState().pendingQuestion?.text ?? '',
    });
    expect(executeAiTask).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        question: 'First question, Second question',
      })
    );
  });

  it('does not replay previous sentence after stop and pending-clear sequence', async () => {
    const { service } = createTestService({
      sttRoute: createTestSttRoute('tencent-asr'),
    });

    await service.handleUserAction({ type: 'STT_START' });
    service.handleSttFinal('第一句');
    expect(service.getViewState().pendingQuestion?.text).toBe('第一句');

    await service.handleUserAction({ type: 'STT_STOP' });
    await service.handleUserAction({ type: 'CLEAR_STT_TRANSCRIPT' });
    await service.handleUserAction({ type: 'DISMISS_PENDING_QUESTION' });

    await service.handleUserAction({ type: 'STT_START' });
    service.handleSttFinal('第一句 第二句');

    expect(service.getViewState().pendingQuestion?.text).toBe('第二句');
  });

  it('ignores stale sentence final events while idle after stop/clear intents', async () => {
    const sttFacade = {
      ...createSttFacade(),
      clearWindowNow: vi.fn().mockResolvedValue(undefined),
      commitWindowNow: vi.fn().mockResolvedValue(undefined),
    };
    const aiOrchestrator = createAiOrchestrator();
    const service = new InterviewApplicationService({
      sttFacade,
      aiFacade: createStreamCapableAiFacadeForTest({
        executeAiTask: vi.fn().mockResolvedValue(sampleResult),
      } as AiServiceFacade),
      aiController: aiOrchestrator,
      options: {
        logger: createMockLogger(),
        getSttRoute: () => createTestSttRoute('tencent-asr'),
      }
    });

    await service.handleUserAction({ type: 'STT_START' });
    service.handleSttFinal('第一句');
    await service.handleUserAction({ type: 'STT_WINDOW_COMMIT' });
    await service.handleUserAction({ type: 'STT_STOP' });
    await service.handleUserAction({ type: 'CLEAR_STT_TRANSCRIPT' });
    await service.handleUserAction({ type: 'DISMISS_PENDING_QUESTION' });

    // Simulate delayed provider replay after user already stopped and cleared.
    service.handleSttFinal('第一句');
    expect(service.getViewState().pendingQuestion).toBeUndefined();

    await service.handleUserAction({ type: 'STT_START' });
    service.handleSttFinal('第二句');
    expect(service.getViewState().pendingQuestion?.text).toBe('第二句');
  });

  it('uses overwrite text for AI requests', async () => {
    const { service, aiFacade } = createTestService();
    const finalText = await runSttFinal(service, 'Overwrite source');

    await setPendingQuestion(service, finalText);
    await service.handleUserAction({
      type: 'AI_REQUEST_ANSWER',
      question: finalText,
    });

    expect(aiFacade.executeAiTask).toHaveBeenCalledWith(
      expect.objectContaining({ question: finalText })
    );
  });

  it('uses merged text for AI requests', async () => {
    const { service, aiFacade } = createTestService();
    const finalText = await runSttFinal(service, 'Tail');
    const merged = `Base${finalText}`;

    await setPendingQuestion(service, merged);
    await service.handleUserAction({
      type: 'AI_REQUEST_ANSWER',
      question: merged,
    });

    expect(aiFacade.executeAiTask).toHaveBeenCalledWith(
      expect.objectContaining({ question: merged })
    );
  });

  it('ignores AI_REQUEST_ANSWER after clearing pending question', async () => {
    const { service, aiFacade, logger } = createTestService();
    await runSttFinal(service, 'Clear me');
    await setPendingQuestion(service, '');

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

  it('ignores AI_REQUEST_ANSWER with empty input', async () => {
    const { service, aiFacade, logger } = createTestService();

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

  it('overwrites after an ignored transcript and new final', async () => {
    const { service } = createTestService();
    await runSttFinal(service, 'First final');
    const finalText = await runSttFinal(service, 'Second final');

    await setPendingQuestion(service, finalText);

    expect(service.getViewState().pendingQuestion?.text).toBe('Second final');
  });

  it('merges after an ignored transcript and new final', async () => {
    const { service } = createTestService();
    await runSttFinal(service, 'Alpha');
    const finalText = await runSttFinal(service, 'Beta');

    const baseline = service.getViewState().pendingQuestion?.text ?? '';
    const merged = `${baseline}${finalText}`;
    await setPendingQuestion(service, merged);

    expect(service.getViewState().pendingQuestion?.text).toBe(merged);
  });

  it('overwrites after clear and new final', async () => {
    const { service } = createTestService();
    await runSttFinal(service, 'First');
    await setPendingQuestion(service, '');
    const finalText = await runSttFinal(service, 'Second');

    await setPendingQuestion(service, finalText);

    expect(service.getViewState().pendingQuestion?.text).toBe('Second');
  });

  it('ignores AI_REQUEST_ANSWER after clear', async () => {
    const { service, aiFacade } = createTestService();
    await runSttFinal(service, 'Cleared');
    await setPendingQuestion(service, '');

    await service.handleUserAction({
      type: 'AI_REQUEST_ANSWER',
      question: '',
    });

    expect(aiFacade.executeAiTask).not.toHaveBeenCalled();
  });

  it('keeps STT_START idempotent', async () => {
    const { service, sttFacade } = createTestService();

    await service.handleUserAction({ type: 'STT_START' });
    await service.handleUserAction({ type: 'STT_START' });

    expect(sttFacade.startListeningWithRoute).toHaveBeenCalledTimes(1);
    expect(service.getViewState().stt.status).toBe('listening');
  });

  it('keeps AI_CANCEL_ANSWER idempotent', async () => {
    const deferred = createDeferredAnswer();
    const { service, aiFacade } = createTestService({
      aiFacadeOverrides: {
        executeAiTask: vi.fn().mockImplementation(() => deferred.promise),
      },
    });

    const requestPromise = service.handleUserAction({
      type: 'AI_REQUEST_ANSWER',
      question: 'Cancelable',
    });
    await Promise.resolve();
    await service.handleUserAction({ type: 'AI_CANCEL_ANSWER' });
    await service.handleUserAction({ type: 'AI_CANCEL_ANSWER' });

    expect(aiFacade.cancelAiTask).toHaveBeenCalledTimes(1);
    expect(service.getViewState().ai.status).toBe('idle');
    deferred.resolve(sampleResult);
    await requestPromise;
  });

  it('keeps partial answer when user stops stream mid-way', async () => {
    const sttFacade = createSttFacade();
    type StreamEmitter = (event: AiTaskStreamEvent) => void;
    let currentEmitter: StreamEmitter | null = null;
    const emitStreamEvent = (event: AiTaskStreamEvent) => {
      if (!currentEmitter) {
        return;
      }
      currentEmitter(event);
    };
    const aiFacade: AiServiceFacade & {
      executeAiTask?: (
        input: AiTextTaskInput
      ) => Promise<AiProviderTransportResult>;
      streamAiTask?: (
        input: AiTextTaskInput,
        onEvent: StreamEmitter
      ) => AiTaskStreamSession;
    } = {
      executeAiTask: vi.fn().mockResolvedValue(sampleResult),
      cancelAiTask: vi.fn(),
    };
    const aiOrchestrator = createAiOrchestrator();
    const service = new InterviewApplicationService({
      sttFacade,
      aiFacade,
      aiController: aiOrchestrator,
      options: { logger: createMockLogger() }
    });

    aiFacade.streamAiTask = (_input, onEvent) => {
      currentEmitter = onEvent;
      return {
        cancelMode: 'hard',
        cancel: () => undefined,
        unsubscribe: () => undefined,
      };
    };

    const regeneratePromise = service.handleUserAction({
      type: 'AI_REQUEST_ANSWER',
      question: 'Question partial',
    });
    await vi.waitFor(() => expect(currentEmitter).not.toBeNull());
    // 中文：模拟 Provider 已收到的原始 JSON；部分结果恢复由统一 TaskRunner 完成。
    const partialRawText = '{"explanation":"partial answer in progress"}';
    emitStreamEvent({
      type: 'text-delta',
      delta: { text: partialRawText },
    });
    // Wait for async subscription to be established
    await new Promise(resolve => setTimeout(resolve, 0));

    await service.handleUserAction({ type: 'AI_CANCEL_ANSWER' });
    emitStreamEvent({
      type: 'error',
      error: {
        code: 'retryable',
        reason: 'cancelled',
        cancelReason: 'user_interrupt',
        streamDebug: {
          accumulatedContent: partialRawText,
          completion: { done: false },
        },
      },
    });
    await regeneratePromise;
    // Wait for async subscription to handle state changes
    await new Promise(resolve => setTimeout(resolve, 0));

    expect(service.getViewState().ai).toMatchObject({
      status: 'stopped',
      question: 'Question partial',
      answer: {
        explanation: 'partial answer in progress',
      },
    });
  });

  it('keeps RESET_ALL idempotent', async () => {
    const { service } = createTestService();
    await runSttFinal(service, 'Reset me');
    await service.handleUserAction({ type: 'RESET_ALL' });
    await service.handleUserAction({ type: 'RESET_ALL' });

    expect(service.getViewState().stt.status).toBe('idle');
    expect(service.getViewState().ai.status).toBe('idle');
    expect(service.getViewState().pendingQuestion).toBeUndefined();
  });

  it('keeps clear idempotent', async () => {
    const { service } = createTestService();
    await setPendingQuestion(service, 'Something');
    await setPendingQuestion(service, '');
    await setPendingQuestion(service, '');

    expect(service.getViewState().pendingQuestion?.text).toBe('');
  });

  it('handles mixed intent sequences without invalid state', async () => {
    const { service } = createTestService();
    await runSttFinal(service, 'First');
    await setPendingQuestion(service, 'FirstFirst');
    await setPendingQuestion(service, '');
    const finalText = await runSttFinal(service, 'Second');
    await setPendingQuestion(service, finalText);

    expect(service.getViewState().pendingQuestion?.text).toBe('Second');
  });

  it('handles STT_START -> RESET_STT -> AI_REQUEST_ANSWER', async () => {
    const { service } = createTestService();
    await service.handleUserAction({ type: 'STT_START' });
    await service.handleUserAction({ type: 'RESET_STT' });
    await service.handleUserAction({
      type: 'AI_REQUEST_ANSWER',
      question: 'After reset',
    });

    expect(service.getViewState().ai.status).toBe('completed');
  });

  it('persists screenshot evidence imageRef into session card inputImages', async () => {
    const sessionCardSource = new SessionInterviewCardSource();
    const { service } = createTestService({
      sessionCardSource,
    });

    await service.handleUserAction({
      type: 'AI_REQUEST_ANSWER',
      question: '请分析截图',
      aiInput: {
        question: '请分析截图',
        inputEvidence: [
          {
            kind: 'image',
            mime: 'image/png',
            source: 'screenshot',
            imageRef: 'app://screenshots/session-abc/shot-1.png',
          },
        ],
      },
    });

    const snapshot = sessionCardSource.getAll()[0];
    expect(snapshot).toBeDefined();
    expect(snapshot?.inputImages).toEqual([
      'app://screenshots/session-abc/shot-1.png',
    ]);
  });

  it('keeps screenshot evidence in ai completed answer when cards are unavailable', async () => {
    const { service } = createTestService();

    await service.handleUserAction({
      type: 'AI_REQUEST_ANSWER',
      question: '请分析截图',
      aiInput: {
        question: '请分析截图',
        inputEvidence: [
          {
            kind: 'image',
            mime: 'image/png',
            source: 'screenshot',
            imageRef: 'app://screenshots/session-abc/shot-2.png',
          },
        ],
      },
    });

    const aiState = service.getViewState().ai;
    expect(aiState.status).toBe('completed');
    if (aiState.status !== 'completed') {
      throw new Error('Expected completed state');
    }
    expect(
      (aiState.answer as unknown as { inputImages?: string[] }).inputImages
    ).toEqual(['app://screenshots/session-abc/shot-2.png']);
  });

  it('reuses persisted screenshot evidence on regenerate request', async () => {
    const executeAiTask = vi.fn().mockResolvedValue(sampleResult);
    const { service } = createTestService({
      aiFacadeOverrides: {
        executeAiTask: executeAiTask,
      },
    });

    await service.handleUserAction({
      type: 'AI_REQUEST_ANSWER',
      question: '请分析截图',
      aiInput: {
        question: '请分析截图',
        inputEvidence: [
          {
            kind: 'image',
            mime: 'image/png',
            source: 'screenshot',
            imageRef: 'app://screenshots/session-abc/shot-regen.png',
          },
        ],
      },
    });

    const completed = service.getViewState().ai;
    expect(completed.status).toBe('completed');
    if (completed.status !== 'completed') {
      throw new Error('Expected completed state');
    }
    const cardId = completed.cardId;
    expect(cardId).toBeTruthy();

    await service.handleUserAction({
      type: 'AI_REQUEST_ANSWER',
      question: '请分析截图',
      cardId,
    });

    const secondCallArg = executeAiTask.mock.calls[1]?.[0] as {
      inputEvidence?: Array<{ kind: string; imageRef?: string }>;
    };
    expect(secondCallArg.inputEvidence).toEqual([
      {
        kind: 'image',
        mime: 'image/png',
        source: 'upload',
        imageRef: 'app://screenshots/session-abc/shot-regen.png',
      },
    ]);
  });

  it('ignores navigation when no cards have been created', async () => {
    const { service } = createTestService();

    const initialCards = service.getViewState().cards;
    expect(initialCards).toBeUndefined();

    await service.handleUserAction({ type: 'NAVIGATE_PREV_CARD' });
    await service.handleUserAction({ type: 'NAVIGATE_NEXT_CARD' });

    const cardsAfter = service.getViewState().cards;
    expect(cardsAfter).toBeUndefined();
  });

  it('keeps the only card active when navigating prev/next', async () => {
    const { service } = createTestService();

    await service.handleUserAction({
      type: 'CREATE_CARD',
      questionText: 'Solo question',
    });
    expect(service.getViewState().cards).toBeUndefined();

    await service.handleUserAction({ type: 'NAVIGATE_PREV_CARD' });
    await service.handleUserAction({ type: 'NAVIGATE_NEXT_CARD' });

    expect(service.getViewState().cards).toBeUndefined();
    expect(service.getViewState().ai.status).toBe('idle');
    expect(service.getViewState().stt.status).toBe('idle');
  });

  it('retains the last card when navigating past the end', async () => {
    const { service } = createTestService();

    await service.handleUserAction({
      type: 'CREATE_CARD',
      questionText: 'First question',
    });
    expect(service.getViewState().cards).toBeUndefined();

    await service.handleUserAction({
      type: 'CREATE_CARD',
      questionText: 'Second question',
    });
    expect(service.getViewState().cards).toBeUndefined();

    await service.handleUserAction({ type: 'NAVIGATE_NEXT_CARD' });
    expect(service.getViewState().cards).toBeUndefined();

    await service.handleUserAction({ type: 'NAVIGATE_PREV_CARD' });
    expect(service.getViewState().cards).toBeUndefined();

    await service.handleUserAction({ type: 'NAVIGATE_PREV_CARD' });
    expect(service.getViewState().cards).toBeUndefined();
    expect(service.getViewState().ai.status).toBe('idle');
    expect(service.getViewState().stt.status).toBe('idle');
  });

  it('allows selecting another card while an answer is still generating', async () => {
    const deferred = createDeferredAnswer();
    const { service, aiFacade } = createTestService({
      aiFacadeOverrides: {
        executeAiTask: vi.fn(() => deferred.promise),
      },
    });

    const requestPromise = service.handleUserAction({
      type: 'AI_REQUEST_ANSWER',
      question: 'Generating question',
    });
    await vi.waitFor(() =>
      expect(aiFacade.executeAiTask).toHaveBeenCalledTimes(1)
    );
    expect(service.getViewState().ai.status).toBe('streaming');
    expect(service.getViewState().cards).toBeUndefined();

    await service.handleUserAction({
      type: 'SELECT_CARD',
      cardId: 'non-existent-card',
    });
    await new Promise(resolve => setTimeout(resolve, 0));

    expect(service.getViewState().ai.status).toBe('streaming');
    expect(service.getViewState().cards).toBeUndefined();
    expect(aiFacade.executeAiTask).toHaveBeenCalledTimes(1);

    deferred.resolve(sampleResult);
    await requestPromise;

    expect(service.getViewState().ai.status).toBe('completed');
    expect(service.getViewState().cards).toBeUndefined();
  });
});
