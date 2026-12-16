// STT flow tests for InterviewApplicationService.
import { SessionInterviewCardSource } from '../cards/SessionInterviewCardSource';
import { describe, expect, it, vi } from 'vitest';

import type {
  AiProviderTransportResult,
  AiTaskStreamEvent,
  AiTaskStreamSession,
} from 'lib/ai/types';
import { createMockLogger } from 'lib/logger/__mocks__/mockLogger';
import { InterviewApplicationService } from '../domain/interview/InterviewApplicationService';
import {
  createSttFacade,
  sampleAnswer,
  createAiOrchestrator,
  testSttRoute,
} from './InterviewApplicationService.test-helpers';

describe('InterviewApplicationService (stt flow)', () => {
  const createAnswerFacade = () => {
    const result: AiProviderTransportResult = {
      rawText: JSON.stringify(sampleAnswer),
    };
    const aiFacade = {
      streamAiTask: vi.fn(
        (
          _input: unknown,
          onEvent: (event: AiTaskStreamEvent) => void
        ): AiTaskStreamSession => {
          queueMicrotask(() => onEvent({ type: 'done', result }));
          return {
            cancelMode: 'hard',
            cancel: vi.fn(),
            unsubscribe: vi.fn(),
          };
        }
      ),
      executeAiTask: vi.fn().mockResolvedValue(result),
    };
    return aiFacade;
  };

  it('does not silently select macOS when the settings route is missing', async () => {
    const sttFacade = createSttFacade();
    const aiFacade = {
      generateAnswerResult: vi.fn().mockResolvedValue(sampleAnswer),
    };
    const service = new InterviewApplicationService({
      sttFacade,
      aiFacade: aiFacade as never,
      aiController: createAiOrchestrator(),
      options: { logger: createMockLogger() },
    });

    await service.handleUserAction({ type: 'STT_START' });

    expect(sttFacade.startListeningWithRoute).not.toHaveBeenCalled();
    expect(service.getViewState().stt.status).toBe('idle');
  });

  it('starts and stops STT listening', async () => {
    const sttFacade = createSttFacade();
    const aiFacade = {
      generateAnswerResult: vi.fn().mockResolvedValue(sampleAnswer),
    };
    const aiOrchestrator = createAiOrchestrator();
    const service = new InterviewApplicationService({
      sttFacade,
      aiFacade: aiFacade as never,
      aiController: aiOrchestrator,
      options: {
        logger: createMockLogger(),
        getSttRoute: () => testSttRoute,
      }
    });

    await service.handleUserAction({ type: 'STT_START' });
    expect(service.getViewState().stt).toEqual({
      status: 'listening',
      questionDisplayMode: 'raw',
    });
    expect(service.getViewState().status).toBe('capturing');

    await service.handleUserAction({ type: 'STT_STOP' });
    expect(service.getViewState().stt).toEqual({
      status: 'idle',
      questionDisplayMode: 'raw',
    });
    expect(service.getViewState().status).toBe('idle');
  });

  it('passes auto-commit silence config when starting STT', async () => {
    const sttFacade = createSttFacade();
    const aiFacade = {
      generateAnswerResult: vi.fn().mockResolvedValue(sampleAnswer),
    };
    const aiOrchestrator = createAiOrchestrator();
    const service = new InterviewApplicationService({
      sttFacade,
      aiFacade: aiFacade as never,
      aiController: aiOrchestrator,
      options: {
        logger: createMockLogger(),
        getSttRoute: () => testSttRoute,
      }
    });

    service.setSttAutoCommitConfig({ silenceMs: 1500, minChars: 6 });
    await service.handleUserAction({ type: 'STT_START' });

    expect(sttFacade.startListeningWithRoute).toHaveBeenCalledWith(
      expect.objectContaining({
        domain: 'stt',
        providerId: 'macos',
        source: 'local',
      }),
      { autoCommitSilenceMs: 1500 }
    );
  });

  it('exposes partial and final STT updates', () => {
    const sttFacade = createSttFacade();
    const aiFacade = {
      generateAnswerResult: vi.fn().mockResolvedValue(sampleAnswer),
    };
    const aiOrchestrator = createAiOrchestrator();
    const service = new InterviewApplicationService({
      sttFacade,
      aiFacade: aiFacade as never,
      aiController: aiOrchestrator,
      options: {
        logger: createMockLogger(),
        getSttRoute: () => testSttRoute,
      }
    });

    service.handleSttPartial('Draft');
    expect(service.getViewState().stt).toEqual({
      status: 'idle',
      questionDisplayMode: 'raw',
    });

    void service.handleUserAction({ type: 'STT_START' });
    service.handleSttPartial('Draft');
    expect(service.getViewState().stt).toEqual({
      status: 'listening',
      operation: 'starting',
      partialText: 'Draft',
      questionDisplayMode: 'raw',
    });

    service.handleSttFinal('Final transcript');
    expect(service.getViewState().stt).toEqual({
      status: 'listening',
      finalText: 'Final transcript',
      partialText: undefined,
      operation: 'starting',
      formattedFinalText: 'Final transcript',
      questionDisplayMode: 'raw',
    });
  });

  it('appends pending question text on STT final updates', async () => {
    const sttFacade = createSttFacade();
    const aiFacade = {
      generateAnswerResult: vi.fn().mockResolvedValue(sampleAnswer),
    };
    const aiOrchestrator = createAiOrchestrator();
    const service = new InterviewApplicationService({
      sttFacade,
      aiFacade: aiFacade as never,
      aiController: aiOrchestrator,
      options: {
        logger: createMockLogger(),
        getSttRoute: () => testSttRoute,
      }
    });

    await service.handleUserAction({ type: 'STT_START' });
    service.handleSttFinal('First question');
    expect(service.getViewState().pendingQuestion?.text).toBe('First question');

    service.handleSttFinal('Second question');
    expect(service.getViewState().pendingQuestion?.text).toBe(
      'First question, Second question'
    );
  });

  it('routes the send boundary through the application and isolates later STT segments', async () => {
    const sttFacade = createSttFacade();
    const aiFacade = {
      generateAnswerResult: vi.fn().mockResolvedValue(sampleAnswer),
    };
    const aiOrchestrator = createAiOrchestrator();
    const service = new InterviewApplicationService({
      sttFacade,
      aiFacade: aiFacade as never,
      aiController: aiOrchestrator,
      options: {
        logger: createMockLogger(),
        getSttRoute: () => testSttRoute,
      },
    });

    await service.handleUserAction({ type: 'STT_START' });
    const firstSegment = {
      /** 中文：发送前已经观察到的第一题分段。 */
      sessionId: 'macos-session-1',
      segmentId: 1,
      revision: 1,
    };
    const secondSegment = {
      /** 中文：发送边界后产生的第二题分段。 */
      sessionId: 'macos-session-1',
      segmentId: 2,
      revision: 1,
    };
    service.handleSttPartial('第一题临时文本', {
      replace: true,
      segmentIdentity: firstSegment,
    });
    service.handleSttFinal('第一题最终文本', {
      segmentIdentity: firstSegment,
    });
    const firstPendingTimestamp =
      service.getViewState().pendingQuestion?.timestamp;

    await service.handleUserAction({
      type: 'PREPARE_PENDING_QUESTION_SEND',
      expectedTimestamp: firstPendingTimestamp,
    });

    expect(service.getViewState().pendingQuestion).toBeUndefined();
    expect(service.getViewState().stt.partialText).toBeUndefined();
    expect(service.getViewState().stt.finalText).toBeUndefined();

    service.handleSttFinal('第一题迟到重写', {
      segmentIdentity: { ...firstSegment, revision: 2 },
    });
    expect(service.getViewState().pendingQuestion).toBeUndefined();

    service.handleSttFinal('第二题最终文本', {
      segmentIdentity: secondSegment,
    });
    expect(service.getViewState().pendingQuestion?.text).toBe('第二题最终文本');
    expect(sttFacade.startListeningWithRoute).toHaveBeenCalledTimes(1);
    expect(sttFacade.stopListening).not.toHaveBeenCalled();
  });

  it('creates a new card on ACCEPT_PENDING_QUESTION', async () => {
    const sttFacade = createSttFacade();
    const aiFacade = {
      generateAnswerResult: vi.fn().mockResolvedValue(sampleAnswer),
    };
    const aiOrchestrator = createAiOrchestrator();
    const service = new InterviewApplicationService({
      sttFacade,
      aiFacade: aiFacade as never,
      aiController: aiOrchestrator,
      options: {
        logger: createMockLogger(),
        getSttRoute: () => testSttRoute,
      }
    });

    await service.handleUserAction({ type: 'STT_START' });
    service.handleSttFinal('Pending question');

    await service.handleUserAction({
      type: 'ACCEPT_PENDING_QUESTION',
      mode: 'create',
    });

    const viewState = service.getViewState();
    expect(viewState.pendingQuestion).toBeUndefined();
    expect(viewState.acceptedPendingQuestion?.cardId).toBe('card_0');
    expect(viewState.acceptedPendingQuestion?.questionText).toBe(
      'Pending question'
    );
  });

  it('clears pending question on ACCEPT_PENDING_QUESTION reuse', async () => {
    const sttFacade = createSttFacade();
    const aiFacade = {
      generateAnswerResult: vi.fn().mockResolvedValue(sampleAnswer),
    };
    const aiOrchestrator = createAiOrchestrator();
    const service = new InterviewApplicationService({
      sttFacade,
      aiFacade: aiFacade as never,
      aiController: aiOrchestrator,
      options: {
        logger: createMockLogger(),
        getSttRoute: () => testSttRoute,
      }
    });

    await service.handleUserAction({ type: 'STT_START' });
    service.handleSttFinal('Pending question');

    await service.handleUserAction({
      type: 'ACCEPT_PENDING_QUESTION',
      mode: 'reuse',
    });

    const viewState = service.getViewState();
    expect(viewState.pendingQuestion).toBeUndefined();
    expect(viewState.acceptedPendingQuestion).toBeUndefined();
  });

  it('toggles question display mode after formatting is available', () => {
    const sttFacade = createSttFacade();
    const aiFacade = {
      generateAnswerResult: vi.fn().mockResolvedValue(sampleAnswer),
    };
    const aiOrchestrator = createAiOrchestrator();
    const service = new InterviewApplicationService({
      sttFacade,
      aiFacade: aiFacade as never,
      aiController: aiOrchestrator,
      options: {
        logger: createMockLogger(),
        getSttRoute: () => testSttRoute,
      }
    });

    void service.handleUserAction({ type: 'STT_START' });
    service.handleSttFinal('Raw question, cleaned');

    expect(service.getViewState().stt.questionDisplayMode).toBe('raw');

    void service.handleUserAction({ type: 'TOGGLE_QUESTION_FORMAT' });
    expect(service.getViewState().stt.questionDisplayMode).toBe('formatted');

    void service.handleUserAction({ type: 'TOGGLE_QUESTION_FORMAT' });
    expect(service.getViewState().stt.questionDisplayMode).toBe('raw');
  });

  it('formats final question text using basic cleanup', () => {
    const sttFacade = createSttFacade();
    const aiFacade = {
      generateAnswerResult: vi.fn().mockResolvedValue(sampleAnswer),
    };
    const aiOrchestrator = createAiOrchestrator();
    const service = new InterviewApplicationService({
      sttFacade,
      aiFacade: aiFacade as never,
      aiController: aiOrchestrator,
      options: {
        logger: createMockLogger(),
        getSttRoute: () => testSttRoute,
      }
    });

    void service.handleUserAction({ type: 'STT_START' });
    service.handleSttFinal('你好， 你好, 这是, 测 试, 好吗');

    expect(service.getViewState().stt.formattedFinalText).toBe(
      '你好, 这是, 测 试, 好吗'
    );
  });

  it('resets STT without affecting AI', async () => {
    const sttFacade = createSttFacade();
    const aiFacade = createAnswerFacade();
    const aiOrchestrator = createAiOrchestrator();
    const service = new InterviewApplicationService({
      sttFacade,
      aiFacade: aiFacade as never,
      aiController: aiOrchestrator,
      options: {
        logger: createMockLogger(),
        getSttRoute: () => testSttRoute,
      }
    });

    await service.handleUserAction({ type: 'STT_START' });
    await service.handleUserAction({
      type: 'AI_REQUEST_ANSWER',
      question: 'Explain retries.',
    });
    await service.handleUserAction({ type: 'RESET_STT' });

    expect(service.getViewState().stt.status).toBe('idle');
    expect(service.getViewState().ai.status).toBe('completed');
    expect(service.getViewState().status).toBe('generated');
  });

  it('resets all tracks and clears STT text fields', async () => {
    const sessionCardSource = new SessionInterviewCardSource();
    const sttFacade = createSttFacade();
    const aiFacade = createAnswerFacade();
    const logger = createMockLogger();
    const aiOrchestrator = createAiOrchestrator();
    const service = new InterviewApplicationService({
      sttFacade,
      aiFacade: aiFacade as never,
      aiController: aiOrchestrator,
      options: {
        logger,
        sessionCardSource,
        getSttRoute: () => testSttRoute,
      }
    });

    await service.handleUserAction({ type: 'STT_START' });
    service.handleSttPartial('Draft');
    service.handleSttFinal('Reset me');
    await service.handleUserAction({
      type: 'AI_REQUEST_ANSWER',
      question: 'Reset me',
    });
    // Wait for async subscription to be established
    await new Promise(resolve => setTimeout(resolve, 0));

    expect(service.getViewState().ai).toMatchObject({
      status: 'completed',
      question: 'Reset me',
      cardId: 'card_0',
      answer: sampleAnswer,
    });
    expect(sessionCardSource.getActiveCardId()).toBe('card_0');
    await service.handleUserAction({ type: 'RESET_ALL' });

    expect(sessionCardSource.getActiveCardId()).toBe('card_0');
    // 页面不再维护卡片副本。重置实时轨道后，从会话仓库核对已保存的问题和完整回答。
    expect(sessionCardSource.getAll()).toMatchObject([
      { cardId: 'card_0', questionText: 'Reset me', ...sampleAnswer },
    ]);

    expect(service.getViewState()).toEqual({
      status: 'idle',
      stt: { status: 'idle', questionDisplayMode: 'raw' },
      ai: { status: 'idle', question: undefined, answer: undefined },
      cards: undefined,
      acceptedPendingQuestion: undefined,
      pendingQuestion: undefined,
    });
    expect(service.getViewState().pendingQuestion).toBeUndefined();
    expect(logger.info).toHaveBeenCalledWith('intent_received', {
      intent: 'RESET_ALL',
      sttStatus: 'listening',
      aiStatus: 'completed',
    });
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

  it('allows STT_STOP when idle and still hard-stops preload facade', async () => {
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
      options: {
        logger,
        getSttRoute: () => testSttRoute,
      }
    });

    await service.handleUserAction({ type: 'STT_STOP' });

    expect(sttFacade.stopListening).toHaveBeenCalledTimes(1);
    expect(logger.info).toHaveBeenCalledWith('intent_received', {
      intent: 'STT_STOP',
      sttStatus: 'idle',
      aiStatus: 'idle',
    });
    expect(logger.info).not.toHaveBeenCalledWith('ignored_intent', {
      intent: 'STT_STOP',
      reason: 'stt_already_idle',
      sttStatus: 'idle',
      aiStatus: 'idle',
    });
  });

  it('logs state transitions for STT_START', async () => {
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
      options: {
        logger,
        getSttRoute: () => testSttRoute,
      }
    });

    await service.handleUserAction({ type: 'STT_START' });

    expect(logger.info).toHaveBeenCalledWith('intent_received', {
      intent: 'STT_START',
      sttStatus: 'idle',
      aiStatus: 'idle',
    });
    expect(logger.info).toHaveBeenCalledWith('state_transition', {
      intent: 'STT_START',
      from: {
        sttStatus: 'idle',
        aiStatus: 'idle',
        questionDisplayMode: 'raw',
        hasPartial: false,
        hasFinal: false,
        hasFormatted: false,
      },
      to: {
        sttStatus: 'listening',
        aiStatus: 'idle',
        questionDisplayMode: 'raw',
        hasPartial: false,
        hasFinal: false,
        hasFormatted: false,
      },
    });
  });

  it('logs state transitions for RESET_STT', async () => {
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
      options: {
        logger,
        getSttRoute: () => testSttRoute,
      }
    });

    await service.handleUserAction({ type: 'STT_START' });
    service.handleSttFinal('Reset target');
    await service.handleUserAction({ type: 'RESET_STT' });

    expect(logger.info).toHaveBeenCalledWith('state_transition', {
      intent: 'RESET_STT',
      from: {
        sttStatus: 'listening',
        aiStatus: 'idle',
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
