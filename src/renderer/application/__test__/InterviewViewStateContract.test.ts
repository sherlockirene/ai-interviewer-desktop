// Contract tests to protect InterviewViewState shape across scenarios.
import { describe, expect, it, vi } from 'vitest';

import type { AiProviderTransportResult, AiTaskStreamEvent } from 'lib/ai/types';
import { AiSessionController } from '../controllers/AiSessionController';
import type { AppError } from '../mapping/InterviewErrorMapper';
import { InterviewApplicationService } from '../domain/interview/InterviewApplicationService';
import { testSttRoute } from './InterviewApplicationService.test-helpers';

const sampleAnswer = {
  summary: 'Use a token bucket.',
  keyPoints: ['Refill over time', 'Allow bursts'],
  explanation: '```text\nUse a token bucket.\n```',
};
const sampleResult: AiProviderTransportResult = {
  rawText: JSON.stringify(sampleAnswer),
};

const createSttFacade = () => ({
  startListeningWithRoute: vi.fn().mockResolvedValue(undefined),
  stopListening: vi.fn().mockResolvedValue(undefined),
  updateConfig: vi.fn().mockResolvedValue(undefined),
});

const createAiFacadeWithStream = () => {
  const executeAiTaskResult = vi.fn().mockResolvedValue(sampleResult);
  const cancelAiTask = vi.fn();
  const streamAiTask = vi.fn((input, onEvent: (event: AiTaskStreamEvent) => void) => {
    let active = true;
    void executeAiTaskResult(input)
      .then((result: AiProviderTransportResult) => {
        if (!active) {
          return;
        }
        onEvent({
          type: 'done',
          result,
        });
      })
      .catch((error: unknown) => {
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
      cancelMode: 'soft' as const,
      cancel: () => {
        active = false;
      },
      unsubscribe: () => {
        active = false;
      },
    };
  });
  return {
    executeAiTask: executeAiTaskResult,
    cancelAiTask,
    streamAiTask: streamAiTask,
  };
};

const createAiOrchestrator = () => new AiSessionController();

function expectViewStateShape(
  viewState: ReturnType<InterviewApplicationService['getViewState']>
) {
  expect(viewState.status).toBeDefined();
  expect(viewState.stt.status).toBeDefined();
  expect(viewState.ai.status).toBeDefined();
  expect('errorType' in viewState.stt).toBe(false);
  expect('errorType' in viewState.ai).toBe(false);
}

describe('InterviewViewState contract', () => {
  it('keeps required fields for STT listening and AI done', async () => {
    const aiOrchestrator = createAiOrchestrator();
    const service = new InterviewApplicationService({
      sttFacade: createSttFacade(),
      aiFacade: createAiFacadeWithStream(),
      aiController: aiOrchestrator,
      options: { getSttRoute: () => testSttRoute },
    });

    await service.handleUserAction({ type: 'STT_START' });
    await service.handleUserAction({
      type: 'AI_REQUEST_ANSWER',
      question: 'Explain queues.',
    });

    const viewState = service.getViewState();
    expectViewStateShape(viewState);
    expect(viewState.status).toBe('generated');
    expect(viewState.stt.status).toBe('listening');
    expect(viewState.ai.status).toBe('completed');
    const aiState = viewState.ai;
    expect(aiState.status === 'completed' ? aiState.answer : undefined).toBeDefined();
  });

  it('keeps error fields in AI error scenarios', async () => {
    const aiFacade = createAiFacadeWithStream();
    const retryableError: AppError = { code: 'retryable' };
    aiFacade.executeAiTask.mockRejectedValueOnce(retryableError);
    const aiOrchestrator = createAiOrchestrator();
    const service = new InterviewApplicationService({
      sttFacade: createSttFacade(),
      aiFacade,
      aiController: aiOrchestrator,
      options: { getSttRoute: () => testSttRoute },
    });

    await service.handleUserAction({
      type: 'AI_REQUEST_ANSWER',
      question: 'Explain queues.',
    });

    const viewState = service.getViewState();
    expectViewStateShape(viewState);
    expect(viewState.ai.status).toBe('failed');
    expect(viewState.status).toBe('retryable_error');
  });

  it('keeps permission denied status for STT start failures', async () => {
    const sttFacade = createSttFacade();
    const permissionError: AppError = { code: 'permission_denied' };
    sttFacade.startListeningWithRoute.mockRejectedValueOnce(permissionError);
    const aiOrchestrator = createAiOrchestrator();
    const service = new InterviewApplicationService({
      sttFacade,
      aiFacade: createAiFacadeWithStream(),
      aiController: aiOrchestrator,
      options: { getSttRoute: () => testSttRoute },
    });

    await service.handleUserAction({ type: 'STT_START' });

    const viewState = service.getViewState();
    expectViewStateShape(viewState);
    expect(viewState.status).toBe('permission_denied');
  });

  it('keeps provider configuration status for AI errors', async () => {
    const aiFacade = createAiFacadeWithStream();
    const configError: AppError = { code: 'provider_not_configured' };
    aiFacade.executeAiTask.mockRejectedValueOnce(configError);
    const aiOrchestrator = createAiOrchestrator();
    const service = new InterviewApplicationService({
      sttFacade: createSttFacade(),
      aiFacade,
      aiController: aiOrchestrator,
      options: { getSttRoute: () => testSttRoute },
    });

    await service.handleUserAction({
      type: 'AI_REQUEST_ANSWER',
      question: 'Explain queues.',
    });

    const viewState = service.getViewState();
    expectViewStateShape(viewState);
    expect(viewState.status).toBe('provider_not_configured');
    expect(viewState.ai.status).toBe('failed');
    const aiState = viewState.ai;
    expect(aiState.status === 'failed' ? aiState.question : undefined).toBe('Explain queues.');
  });

  it('keeps fatal errors mapped to fatal_error', async () => {
    const aiFacade = createAiFacadeWithStream();
    const fatalError: AppError = { code: 'fatal' };
    aiFacade.executeAiTask.mockRejectedValueOnce(fatalError);
    const aiOrchestrator = createAiOrchestrator();
    const service = new InterviewApplicationService({
      sttFacade: createSttFacade(),
      aiFacade,
      aiController: aiOrchestrator,
      options: { getSttRoute: () => testSttRoute },
    });

    await service.handleUserAction({
      type: 'AI_REQUEST_ANSWER',
      question: 'Explain queues.',
    });

    const viewState = service.getViewState();
    expectViewStateShape(viewState);
    expect(viewState.status).toBe('fatal_error');
    expect(viewState.ai.status).toBe('failed');
    const aiState = viewState.ai;
    expect(aiState.status === 'failed' ? aiState.question : undefined).toBe('Explain queues.');
  });

  it('keeps STT error fields without breaking AI shape', async () => {
    const aiOrchestrator = createAiOrchestrator();
    const service = new InterviewApplicationService({
      sttFacade: createSttFacade(),
      aiFacade: createAiFacadeWithStream(),
      aiController: aiOrchestrator,
      options: { getSttRoute: () => testSttRoute },
    });

    await service.handleUserAction({ type: 'STT_START' });
    service.handleSttError('stt');

    const viewState = service.getViewState();
    expectViewStateShape(viewState);
    expect(viewState.status).toBe('retryable_error');
  });
});
