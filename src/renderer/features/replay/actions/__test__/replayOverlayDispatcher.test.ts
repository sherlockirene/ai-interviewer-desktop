import { describe, expect, it, vi } from 'vitest';

import { dispatchReplayOverlaySimpleAction } from '../replayOverlayDispatcher';
import { createTestAiTaskRequestController } from '../../../../application/flows/ai/__test__/testAiTaskRequestController';
import { toProductStatus } from '../../../../domain/ai/ErrorPolicy';
import type { AiError } from '../../../../domain/ai/contracts';

describe('dispatchReplayOverlaySimpleAction', () => {
  it('does not consume AI_CANCEL_ANSWER so cancel semantics stay in action executor', () => {
    const resetTaskStateForCard = vi.fn();
    const setErrorStatus = vi.fn();
    const setErrorStatusForCard = vi.fn();

    const handled = dispatchReplayOverlaySimpleAction({
      action: { type: 'AI_CANCEL_ANSWER' },
      viewState: {
        cards: [],
      } as never,
      activeCardId: null,
      setActiveCardId: vi.fn(),
      setPendingQuestion: vi.fn(),
      clearSttAppendContext: vi.fn(),
      resetTaskStateForCard,
      setErrorStatus,
      setErrorStatusForCard,
    });

    expect(handled).toBe(false);
    expect(resetTaskStateForCard).not.toHaveBeenCalled();
    expect(setErrorStatus).not.toHaveBeenCalled();
    expect(setErrorStatusForCard).not.toHaveBeenCalled();
  });

  it('resets only the active card AI state for RESET_AI', () => {
    const resetTaskStateForCard = vi.fn();
    const setErrorStatus = vi.fn();
    const setErrorStatusForCard = vi.fn();

    const handled = dispatchReplayOverlaySimpleAction({
      action: { type: 'RESET_AI' },
      viewState: {
        cards: [],
      } as never,
      activeCardId: 'card-1',
      setActiveCardId: vi.fn(),
      setPendingQuestion: vi.fn(),
      clearSttAppendContext: vi.fn(),
      resetTaskStateForCard,
      setErrorStatus,
      setErrorStatusForCard,
    });

    expect(handled).toBe(true);
    expect(resetTaskStateForCard).toHaveBeenCalledWith('card-1');
    expect(setErrorStatusForCard).toHaveBeenCalledWith('card-1', null);
    expect(setErrorStatus).toHaveBeenCalledWith(null);
  });

  it('resets only the active card AI state for RESET_ALL', () => {
    const resetTaskStateForCard = vi.fn();
    const setPendingQuestion = vi.fn();
    const setErrorStatus = vi.fn();
    const setErrorStatusForCard = vi.fn();

    const handled = dispatchReplayOverlaySimpleAction({
      action: { type: 'RESET_ALL' },
      viewState: {
        cards: [],
      } as never,
      activeCardId: 'card-2',
      setActiveCardId: vi.fn(),
      setPendingQuestion,
      clearSttAppendContext: vi.fn(),
      resetTaskStateForCard,
      setErrorStatus,
      setErrorStatusForCard,
    });

    expect(handled).toBe(true);
    expect(setPendingQuestion).toHaveBeenCalledWith(undefined);
    expect(resetTaskStateForCard).toHaveBeenCalledWith('card-2');
    expect(setErrorStatusForCard).toHaveBeenCalledWith('card-2', null);
    expect(setErrorStatus).toHaveBeenCalledWith(null);
  });

  it('stores and dismisses capture draft through simple dispatcher', () => {
    const setCaptureDraft = vi.fn();
    const draft = {
      id: 'draft-1',
      kind: 'candidate_answer' as const,
      text: '候选人回答',
      source: 'stt' as const,
      audioParty: 'remote' as const,
      semanticRole: 'candidate_answer_source' as const,
      createdAt: 1,
      updatedAt: 1,
    };

    expect(
      dispatchReplayOverlaySimpleAction({
        action: { type: 'SET_CAPTURE_DRAFT', draft },
        viewState: {
          cards: [],
        } as never,
        activeCardId: 'card-1',
        setActiveCardId: vi.fn(),
        setPendingQuestion: vi.fn(),
        setCaptureDraft,
        clearSttAppendContext: vi.fn(),
        resetTaskStateForCard: vi.fn(),
        setErrorStatus: vi.fn(),
        setErrorStatusForCard: vi.fn(),
      })
    ).toBe(true);
    expect(setCaptureDraft).toHaveBeenCalledWith(draft);

    expect(
      dispatchReplayOverlaySimpleAction({
        action: { type: 'DISMISS_CAPTURE_DRAFT' },
        viewState: {
          cards: [],
        } as never,
        activeCardId: 'card-1',
        setActiveCardId: vi.fn(),
        setPendingQuestion: vi.fn(),
        setCaptureDraft,
        clearSttAppendContext: vi.fn(),
        resetTaskStateForCard: vi.fn(),
        setErrorStatus: vi.fn(),
        setErrorStatusForCard: vi.fn(),
      })
    ).toBe(true);
    expect(setCaptureDraft).toHaveBeenCalledWith(undefined);
  });

  describe('AiTaskRequestController integration', () => {
    it('按请求代数推进生命周期，不承载结果正文', () => {
      const requestController = createTestAiTaskRequestController();

      const request = requestController.start({
        scope: {
          sessionId: 'session-1',
          taskType: 'interview-answer',
          target: 'card',
          cardId: 'card-1',
          requestId: 'request-1',
        },
        question: 'test question',
      });

      expect(requestController.isCurrentGeneration(request.generation)).toBe(
        true
      );
      expect(requestController.markStreaming(request.generation)).toBe(true);
      expect(requestController.getState()).toMatchObject({
        status: 'streaming',
        generation: request.generation,
      });
      expect(requestController.getState()).not.toHaveProperty('result');
    });

    it('重置后不再接受旧请求的生命周期更新', () => {
      const requestController = createTestAiTaskRequestController();
      const request = requestController.start({
        scope: {
          sessionId: 'session-1',
          taskType: 'interview-answer',
          target: 'card',
          cardId: 'card-1',
          requestId: 'request-1',
        },
        question: 'Q1',
      });

      requestController.reset();

      expect(requestController.getState()).toEqual({ status: 'idle' });
      expect(requestController.markStreaming(request.generation)).toBe(false);
    });
  });

  describe('ErrorPolicy integration', () => {
    it('should map provider errors to correct status', () => {
      const providerError: AiError = { type: 'provider' };
      const status = toProductStatus(providerError);
      expect(status).toBe('provider_error');
    });
  });
});
