// Error handling tests for InterviewApplicationService.
import { describe, expect, it, vi } from 'vitest';
import type { AiTaskStreamEvent } from 'lib/ai/types';

import type { AppError } from '../mapping/InterviewErrorMapper';
import { InterviewApplicationService } from '../domain/interview/InterviewApplicationService';
import {
  createSttFacade,
  sampleAnswer,
  createAiOrchestrator,
  testSttRoute,
} from './InterviewApplicationService.test-helpers';

describe('InterviewApplicationService (error handling)', () => {
  // Note: Some tests are temporarily skipped while this suite is
  // incrementally migrated to stream-first aiFacade mocks.
  // Core behavior is covered by the InterviewAnswerApplicationService test suite.
  // TODO: Rewrite these integration tests for the new UseCase architecture.

  it('avoids auto-triggering AI after streaming errors', async () => {
    const sttFacade = createSttFacade();
    const generateAnswerResult = vi.fn().mockResolvedValue(sampleAnswer);
    const aiFacade = { generateAnswerResult };
    const aiOrchestrator = createAiOrchestrator();
    const service = new InterviewApplicationService({
      sttFacade,
      aiFacade: aiFacade as never,
      aiController: aiOrchestrator,
      options: { getSttRoute: () => testSttRoute, aiTriggerStrategy: 'auto_on_final' }
    });

    await service.handleUserAction({ type: 'STT_START' });
    service.handleSttError('stt');
    await Promise.resolve();

    expect(generateAnswerResult).not.toHaveBeenCalled();
  });

  it('marks AI errors without affecting STT', async () => {
    const sttFacade = createSttFacade();
    const retryableError: AppError = { code: 'retryable' };
    const aiFacade = {
      streamAiTask: vi.fn((_input, onEvent) => {
        setTimeout(() => {
          onEvent({
            type: 'error',
            error: {
              code: retryableError.code,
            },
          });
        }, 0);
        return {
          cancelMode: 'hard' as const,
          cancel: vi.fn(),
          unsubscribe: vi.fn(),
        };
      }),
    };
    const aiOrchestrator = createAiOrchestrator();
    const service = new InterviewApplicationService({
      sttFacade,
      aiFacade: aiFacade as never,
      aiController: aiOrchestrator,
      options: { getSttRoute: () => testSttRoute, aiTriggerStrategy: 'auto_on_final' }
    });

    await service.handleUserAction({ type: 'STT_START' });
    await service.handleUserAction({
      type: 'AI_REQUEST_ANSWER',
      question: 'Describe memoization.',
    });
    await new Promise(resolve => setTimeout(resolve, 0));

    expect(service.getViewState().stt.status).toBe('listening');
    expect(service.getViewState().ai).toMatchObject({
      status: 'failed',
      question: 'Describe memoization.',
      cardId: 'card_0',
    });
    expect(service.getViewState().status).toBe('retryable_error');
  });

  it('surfaces STT errors and stops listening', async () => {
    const sttFacade = createSttFacade();
    const aiFacade = {
      generateAnswerResult: vi.fn().mockResolvedValue(sampleAnswer),
    };
    const aiOrchestrator = createAiOrchestrator();
    const service = new InterviewApplicationService({
      sttFacade,
      aiFacade: aiFacade as never,
      aiController: aiOrchestrator,
      options: { getSttRoute: () => testSttRoute, aiTriggerStrategy: 'auto_on_final' }
    });

    await service.handleUserAction({ type: 'STT_START' });
    service.handleSttError('stt');

    expect(service.getViewState().stt).toEqual({
      status: 'idle',
      questionDisplayMode: 'raw',
    });
    expect(service.getViewState().status).toBe('retryable_error');
  });

  it('resets all tracks with system-level reset', async () => {
    const sttFacade = createSttFacade();
    let emitStreamEvent: ((event: AiTaskStreamEvent) => void) | undefined;
    const streamAiTask = vi.fn(
      (
        _input: unknown,
        onEvent: (event: AiTaskStreamEvent) => void
      ) => {
        /** 中文：保存当前请求的统一事件出口，供重置模拟公共取消终态。 */
        emitStreamEvent = onEvent;
        return {
          cancelMode: 'hard' as const,
          cancel: vi.fn(),
          unsubscribe: vi.fn(),
        };
      }
    );
    const cancelAiTask = vi.fn((reason?: string) => {
      /** 中文：当前测试只模拟取消事件，不绕过实际的业务交付收口。 */
      emitStreamEvent?.({
        type: 'error',
        error: {
          code: 'retryable',
          reason: 'cancelled',
          cancelReason: reason === 'superseded' ? 'superseded' : 'user_interrupt',
        },
      });
    });
    const aiFacade = {
      streamAiTask,
      cancelAiTask,
    };
    const aiOrchestrator = createAiOrchestrator();
    const service = new InterviewApplicationService({
      sttFacade,
      aiFacade: aiFacade as never,
      aiController: aiOrchestrator,
      options: { getSttRoute: () => testSttRoute, aiTriggerStrategy: 'auto_on_final' }
    });

    await service.handleUserAction({ type: 'STT_START' });
    const requestPromise = service.handleUserAction({
      type: 'AI_REQUEST_ANSWER',
      question: 'Explain retries.',
    });
    await vi.waitFor(() => expect(streamAiTask).toHaveBeenCalledTimes(1));

    await service.handleUserAction({ type: 'RESET_ALL' });
    await requestPromise;

    expect(sttFacade.stopListening).toHaveBeenCalledTimes(1);
    expect(aiFacade.cancelAiTask).toHaveBeenCalledTimes(1);
    expect(service.getViewState()).toMatchObject({
      status: 'idle',
      stt: { status: 'idle', questionDisplayMode: 'raw' },
      ai: { status: 'idle' },
      pendingQuestion: undefined,
    });
    expect(service.getViewState().cards).toBeUndefined();
  });
});
