// Streaming flow tests for InterviewApplicationService.
import { describe, expect, it, vi } from 'vitest';

import { MockSttEventSubscription } from './MockSttEventSubscription';
import { InterviewApplicationService } from '../domain/interview/InterviewApplicationService';
import {
  baseStreamChunk,
  createEventSubscriptionFacade,
  createSttFacade,
  requireStreamingSession,
  sampleAnswer,
  createAiOrchestrator,
  testSttRoute,
} from './InterviewApplicationService.test-helpers';

describe('InterviewApplicationService (streaming flow)', () => {
  it('maps streaming partial and final events into STT state', async () => {
    const sttFacade = createSttFacade();
    const aiFacade = {
      generateAnswerResult: vi.fn().mockResolvedValue(sampleAnswer),
    };
    const eventSubscription = new MockSttEventSubscription({
      chunkEvents: [
        [{ type: 'partial', text: 'streaming draft' }],
        [{ type: 'final', text: 'streaming final' }],
      ],
    });
    const { facade: sttEventSubscriptionFacade, getSession } =
      createEventSubscriptionFacade(eventSubscription);
    const aiOrchestrator = createAiOrchestrator();
    const service = new InterviewApplicationService({
      sttFacade,
      aiFacade: aiFacade as never,
      aiController: aiOrchestrator,
      options: {
        getSttRoute: () => testSttRoute,
        sttEventSubscriptionFacade,
        sttStreamingMode: 'streaming_only',
      }
    });

    await service.handleUserAction({ type: 'STT_START' });

    const session = requireStreamingSession(getSession());
    session.write(baseStreamChunk);
    expect(service.getViewState().stt).toEqual({
      status: 'listening',
      partialText: 'streaming draft',
      questionDisplayMode: 'raw',
    });

    session.write(baseStreamChunk);
    expect(service.getViewState().stt).toEqual({
      status: 'listening',
      finalText: 'streaming final',
      formattedFinalText: 'streaming final',
      questionDisplayMode: 'raw',
    });
  });

  it('unsubscribes streaming events after stop and reset', async () => {
    const sttFacade = createSttFacade();
    const aiFacade = {
      generateAnswerResult: vi.fn().mockResolvedValue(sampleAnswer),
    };
    const eventSubscription = new MockSttEventSubscription({
      chunkEvents: [[{ type: 'partial', text: 'first' }]],
    });
    const { facade: sttEventSubscriptionFacade, getSession } =
      createEventSubscriptionFacade(eventSubscription);
    const aiOrchestrator = createAiOrchestrator();
    const service = new InterviewApplicationService({
      sttFacade,
      aiFacade: aiFacade as never,
      aiController: aiOrchestrator,
      options: {
        getSttRoute: () => testSttRoute,
        sttEventSubscriptionFacade,
        sttStreamingMode: 'streaming_only',
      }
    });

    await service.handleUserAction({ type: 'STT_START' });
    const session = requireStreamingSession(getSession());
    session.write(baseStreamChunk);
    expect(service.getViewState().stt).toEqual({
      status: 'listening',
      partialText: 'first',
      questionDisplayMode: 'raw',
    });

    await service.handleUserAction({ type: 'STT_STOP' });
    session.write(baseStreamChunk);
    expect(service.getViewState().stt).toEqual({
      status: 'idle',
      questionDisplayMode: 'raw',
    });

    await service.handleUserAction({ type: 'STT_START' });
    await service.handleUserAction({ type: 'RESET_STT' });
    session.write(baseStreamChunk);
    expect(service.getViewState().stt).toEqual({
      status: 'idle',
      questionDisplayMode: 'raw',
    });
  });

  it('preserves batch mode when streaming facade is provided', async () => {
    const sttFacade = createSttFacade();
    const aiFacade = {
      generateAnswerResult: vi.fn().mockResolvedValue(sampleAnswer),
    };
    const startStreaming = vi.fn();
    const sttEventSubscriptionFacade = {
      subscribe: startStreaming,
    };
    const aiOrchestrator = createAiOrchestrator();
    const service = new InterviewApplicationService({
      sttFacade,
      aiFacade: aiFacade as never,
      aiController: aiOrchestrator,
      options: {
        getSttRoute: () => testSttRoute,
        sttEventSubscriptionFacade,
        sttStreamingMode: 'batch_only',
      }
    });

    await service.handleUserAction({ type: 'STT_START' });

    expect(sttFacade.startListeningWithRoute).toHaveBeenCalledTimes(1);
    expect(startStreaming).not.toHaveBeenCalled();
  });

  it('stops streaming after errors and keeps batch listening active', async () => {
    const sttFacade = createSttFacade();
    const aiFacade = {
      generateAnswerResult: vi.fn().mockResolvedValue(sampleAnswer),
    };
    const eventSubscription = new MockSttEventSubscription({
      chunkEvents: [
        [
          {
            type: 'error',
            error: {
              code: 'provider_error',
              message: 'stream failure',
              retryable: true,
            },
          },
        ],
        [{ type: 'partial', text: 'after-error' }],
      ],
    });
    const { facade: sttEventSubscriptionFacade, getSession } =
      createEventSubscriptionFacade(eventSubscription);
    const aiOrchestrator = createAiOrchestrator();
    const service = new InterviewApplicationService({
      sttFacade,
      aiFacade: aiFacade as never,
      aiController: aiOrchestrator,
      options: {
        getSttRoute: () => testSttRoute,
        sttEventSubscriptionFacade,
        sttStreamingMode: 'streaming_only',
      }
    });

    await service.handleUserAction({ type: 'STT_START' });
    const session = requireStreamingSession(getSession());
    session.write(baseStreamChunk);

    expect(service.getViewState().stt.status).toBe('idle');
    expect(service.getViewState().status).toBe('retryable_error');

    session.write(baseStreamChunk);
    expect(service.getViewState().stt).toEqual({
      status: 'idle',
      questionDisplayMode: 'raw',
    });
  });

  it('can switch back to batch-only and stop streaming updates', async () => {
    const sttFacade = createSttFacade();
    const aiFacade = {
      generateAnswerResult: vi.fn().mockResolvedValue(sampleAnswer),
    };
    const eventSubscription = new MockSttEventSubscription({
      chunkEvents: [
        [{ type: 'partial', text: 'first' }],
        [{ type: 'partial', text: 'second' }],
      ],
    });
    const { facade: sttEventSubscriptionFacade, getSession } =
      createEventSubscriptionFacade(eventSubscription);
    const aiOrchestrator = createAiOrchestrator();
    const service = new InterviewApplicationService({
      sttFacade,
      aiFacade: aiFacade as never,
      aiController: aiOrchestrator,
      options: {
        getSttRoute: () => testSttRoute,
        sttEventSubscriptionFacade,
        sttStreamingMode: 'streaming_only',
      }
    });

    await service.handleUserAction({ type: 'STT_START' });
    const session = getSession();
    session?.write(baseStreamChunk);
    expect(service.getViewState().stt).toEqual({
      status: 'listening',
      partialText: 'first',
      questionDisplayMode: 'raw',
    });

    service.setSttStreamingMode('batch_only');
    await Promise.resolve();

    session?.write(baseStreamChunk);
    expect(service.getViewState().stt).toEqual({
      status: 'listening',
      partialText: 'first',
      questionDisplayMode: 'raw',
    });
  });

  it('passes the active frozen route when streaming is enabled after STT starts', async () => {
    const sttFacade = createSttFacade();
    const aiFacade = {
      generateAnswerResult: vi.fn().mockResolvedValue(sampleAnswer),
    };
    const startStreaming = vi.fn().mockReturnValue({
      write: vi.fn(),
      stop: vi.fn().mockResolvedValue(undefined),
      cancel: vi.fn().mockResolvedValue(undefined),
      unsubscribe: vi.fn(),
    });
    const aiOrchestrator = createAiOrchestrator();
    const service = new InterviewApplicationService({
      sttFacade,
      aiFacade: aiFacade as never,
      aiController: aiOrchestrator,
      options: {
        getSttRoute: () => testSttRoute,
      sttEventSubscriptionFacade: { subscribe: startStreaming },
        sttStreamingMode: 'batch_only',
      },
    });

    await service.handleUserAction({ type: 'STT_START' });
    service.setSttStreamingMode('streaming_only');

    expect(startStreaming).toHaveBeenCalledWith(
      expect.any(Function),
      testSttRoute
    );
  });
});
