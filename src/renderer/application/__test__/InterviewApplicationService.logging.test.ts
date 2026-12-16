// Logging coverage tests for InterviewApplicationService intents.
import { describe, expect, it, vi } from 'vitest';

import { createMockLogger } from 'lib/logger/__mocks__/mockLogger';
import { InterviewApplicationService } from '../domain/interview/InterviewApplicationService';
import {
  createSttFacade,
  sampleAnswer,
  createAiOrchestrator,
  testSttRoute,
} from './InterviewApplicationService.test-helpers';

const containsKey = (value: unknown, key: string): boolean => {
  if (!value || typeof value !== 'object') {
    return false;
  }
  if (Array.isArray(value)) {
    return value.some(entry => containsKey(entry, key));
  }
  return Object.entries(value).some(
    ([entryKey, entryValue]) => entryKey === key || containsKey(entryValue, key)
  );
};

const findIntentLog = (
  logger: ReturnType<typeof createMockLogger>,
  message: string,
  intent: string
) =>
  logger.info.mock.calls.find(
    (call) => {
      const loggedMessage = call[0];
      const meta = call[1];
      return loggedMessage === message &&
      Boolean(meta) &&
      typeof meta === 'object' &&
      'intent' in meta &&
      meta.intent === intent;
    }
  );

describe('InterviewApplicationService (logging)', () => {
  it('logs intent_received for all intents without sensitive payloads', async () => {
    const sttFacade = createSttFacade();
    let resolveAnswer: ((value: typeof sampleAnswer) => void) | undefined;
    const aiFacade = {
      generateAnswerResult: vi.fn().mockImplementation(
        () =>
          new Promise<typeof sampleAnswer>(resolve => {
            resolveAnswer = resolve;
          })
      ),
      cancelAiTask: vi.fn(),
    };
    const logger = createMockLogger();
    const aiOrchestrator = createAiOrchestrator();
    const service = new InterviewApplicationService({
      sttFacade,
      aiFacade: aiFacade as never,
      aiController: aiOrchestrator,
      options: { getSttRoute: () => testSttRoute, logger }
    });

    await service.handleUserAction({ type: 'STT_START' });
    await service.handleUserAction({ type: 'STT_STOP' });
    await service.handleUserAction({ type: 'RESET_STT' });

    await service.handleUserAction({ type: 'STT_START' });
    service.handleSttFinal('Format target');
    await service.handleUserAction({ type: 'TOGGLE_QUESTION_FORMAT' });

    const requestPromise = service.handleUserAction({
      type: 'AI_REQUEST_ANSWER',
      question: 'Explain queues.',
    });
    await Promise.resolve();
    await service.handleUserAction({ type: 'AI_CANCEL_ANSWER' });
    resolveAnswer?.(sampleAnswer);
    await requestPromise;

    await service.handleUserAction({ type: 'RESET_AI' });
    await service.handleUserAction({
      type: 'SET_PENDING_QUESTION',
      text: 'Draft',
      source: 'user',
    });
    await service.handleUserAction({ type: 'ACCEPT_PENDING_QUESTION' });
    await service.handleUserAction({ type: 'DISMISS_PENDING_QUESTION' });
    await service.handleUserAction({ type: 'RESET_ALL' });

    const intents = [
      'STT_START',
      'STT_STOP',
      'RESET_STT',
      'TOGGLE_QUESTION_FORMAT',
      'SET_PENDING_QUESTION',
      'AI_REQUEST_ANSWER',
      'AI_CANCEL_ANSWER',
      'RESET_AI',
      'ACCEPT_PENDING_QUESTION',
      'DISMISS_PENDING_QUESTION',
      'RESET_ALL',
    ];

    for (const intent of intents) {
      expect(findIntentLog(logger, 'intent_received', intent)).toBeTruthy();
    }

    for (const [, meta] of logger.info.mock.calls) {
      expect(containsKey(meta, 'question')).toBe(false);
    }
  });

  it('logs ignored_intent with a reason', async () => {
    const sttFacade = createSttFacade();
    const aiFacade = {
      generateAnswerResult: vi.fn().mockResolvedValue(sampleAnswer),
    };
    const logger = createMockLogger();
    const aiOrchestrator = createAiOrchestrator();
    const service = new InterviewApplicationService({
      sttFacade,
      aiFacade: aiFacade as never,
      aiController: aiOrchestrator,
      options: { getSttRoute: () => testSttRoute, logger }
    });

    await service.handleUserAction({ type: 'STT_START' });
    await service.handleUserAction({ type: 'STT_START' });

    expect(logger.info).toHaveBeenCalledWith('ignored_intent', {
      intent: 'STT_START',
      reason: 'stt_already_listening',
      sttStatus: 'listening',
      aiStatus: 'idle',
    });
  });
});
