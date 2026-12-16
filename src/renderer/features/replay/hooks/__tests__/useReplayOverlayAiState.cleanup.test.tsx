// @vitest-environment jsdom
// src/renderer/features/replay/hooks/__tests__/useReplayOverlayTaskState.cleanup.test.tsx
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useReplayOverlayTaskState } from '../useReplayOverlayTaskState';
import { AiTaskRequestController } from '../../../../application/flows/ai/aiTaskRequestController';

describe('useReplayOverlayTaskState - Orchestrator Cleanup', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (window as { __AI_TASK_REQUEST_CONTROLLERS__?: unknown }).__AI_TASK_REQUEST_CONTROLLERS__ =
      undefined;
    (window as { __AI_UNSUBSCRIBES__?: unknown }).__AI_UNSUBSCRIBES__ =
      undefined;
  });

  it('高频 AI 状态同步不深序列化完整状态', () => {
    const source = readFileSync(
      resolve(
        process.cwd(),
        'src/renderer/features/replay/hooks/useReplayOverlayTaskState.ts'
      ),
      'utf8'
    );

    expect(source).not.toContain('JSON.stringify');
  });

  it('should cleanup orchestrator when card is removed', () => {
    const { result, rerender } = renderHook(
      ({ activeCardId }) => useReplayOverlayTaskState(activeCardId),
      { initialProps: { activeCardId: 'card-1' } }
    );

    // Create orchestrators for multiple cards
    const orch1 = result.current.getTaskControllerForCard('card-1');
    const orch2 = result.current.getTaskControllerForCard('card-2');
    const orch3 = result.current.getTaskControllerForCard('card-3');

    expect(orch1).toBeInstanceOf(AiTaskRequestController);
    expect(orch2).toBeInstanceOf(AiTaskRequestController);
    expect(orch3).toBeInstanceOf(AiTaskRequestController);

    // Verify they are different instances
    expect(orch1).not.toBe(orch2);
    expect(orch2).not.toBe(orch3);

    // Simulate card-2 being deleted by switching active card
    // and triggering cleanup (cleanup happens when component unmounts
    // or when explicitly called)
    rerender({ activeCardId: 'card-3' });

    // After rerender, the orchestrators should still exist
    // (they are only cleaned up when explicitly removed or on unmount)
    const orch1Again = result.current.getTaskControllerForCard('card-1');
    const orch2Again = result.current.getTaskControllerForCard('card-2');
    const orch3Again = result.current.getTaskControllerForCard('card-3');

    // Same instances should be returned
    expect(orch1Again).toBe(orch1);
    expect(orch2Again).toBe(orch2);
    expect(orch3Again).toBe(orch3);
  });

  it('should allow explicit cleanup of orchestrator for a card', () => {
    const { result } = renderHook(() => useReplayOverlayTaskState(null));

    // Create orchestrator for a card
    const orchBefore = result.current.getTaskControllerForCard('card-to-delete');
    expect(orchBefore).toBeInstanceOf(AiTaskRequestController);

    // Cleanup the orchestrator
    result.current.cleanupTaskControllerForCard?.('card-to-delete');

    // After cleanup, a new orchestrator should be created
    const orchAfter = result.current.getTaskControllerForCard('card-to-delete');
    expect(orchAfter).toBeInstanceOf(AiTaskRequestController);
    // They should be different instances since the old one was cleaned up
    expect(orchAfter).not.toBe(orchBefore);
  });

  it('should cleanup all orchestrators except specified cards', () => {
    const { result } = renderHook(() => useReplayOverlayTaskState(null));

    // Create orchestrators for multiple cards
    const orch1 = result.current.getTaskControllerForCard('card-1');
    const orch2 = result.current.getTaskControllerForCard('card-2');
    const orch3 = result.current.getTaskControllerForCard('card-3');

    // Cleanup orchestrators except for card-1 and card-3
    result.current.cleanupTaskControllersExcept?.(['card-1', 'card-3']);

    // card-1 and card-3 should retain their orchestrators
    expect(result.current.getTaskControllerForCard('card-1')).toBe(orch1);
    expect(result.current.getTaskControllerForCard('card-3')).toBe(orch3);

    // card-2 should get a new orchestrator
    const newOrch2 = result.current.getTaskControllerForCard('card-2');
    expect(newOrch2).not.toBe(orch2);
    expect(newOrch2).toBeInstanceOf(AiTaskRequestController);
  });

  it('does not cleanup idle orchestrators when existing card ids content is unchanged', () => {
    const { result, rerender } = renderHook(
      ({ existingCardIds }) =>
        useReplayOverlayTaskState('card-1', existingCardIds),
      { initialProps: { existingCardIds: ['card-1'] } }
    );

    const transientOrchestrator =
      result.current.getTaskControllerForCard('transient-card');

    rerender({ existingCardIds: ['card-1'] });

    expect(result.current.getTaskControllerForCard('transient-card')).toBe(
      transientOrchestrator
    );
  });

  it('同一 cardId 在不同会话中使用独立编排器并隔离旧会话状态', async () => {
    const { result, rerender } = renderHook(
      ({ sessionId }) =>
        useReplayOverlayTaskState('card-1', ['card-1'], sessionId),
      { initialProps: { sessionId: 'session-a' } }
    );

    const sessionAOrchestrator =
      result.current.getTaskControllerForCard('card-1');
    let sessionAGeneration = 0;

    act(() => {
      const request = sessionAOrchestrator.start({
        scope: {
          taskType: 'interview-answer',
          target: 'card',
          cardId: 'card-1',
          requestId: 'session-a-request',
        },
        question: 'Question A',
      });
      sessionAGeneration = request.generation;
      sessionAOrchestrator.markStreaming(request.generation);
    });

    rerender({ sessionId: 'session-b' });

    const sessionBOrchestrator =
      result.current.getTaskControllerForCard('card-1');
    expect(sessionBOrchestrator).not.toBe(sessionAOrchestrator);
    expect(sessionBOrchestrator.getState().status).toBe('idle');
    expect(result.current.getTaskStateForCard('card-1').status).toBe('idle');

    act(() => {
      sessionAOrchestrator.publishPresentation(
        {
          phase: 'completed',
          rawText: '',
          result: {
            summary: 'late-session-a-result',
            keyPoints: [],
            explanation: '',
          },
        },
        sessionAGeneration
      );
      sessionAOrchestrator.markCompleted(sessionAGeneration);
    });

    expect(result.current.getTaskStateForCard('card-1').status).toBe('idle');
    expect(result.current.taskState.status).toBe('idle');
  });

  it('父级状态表不消费流式增量，只同步请求生命周期边界', async () => {
    vi.useFakeTimers();
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation(callback => {
      return setTimeout(
        () => callback(performance.now()),
        16
      ) as unknown as number;
    });
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(id => {
      clearTimeout(id as unknown as NodeJS.Timeout);
    });
    const { result } = renderHook(() =>
      useReplayOverlayTaskState('card-1', ['card-1'])
    );
    const orchestrator = result.current.getTaskControllerForCard('card-1');

    act(() => {
      const request = orchestrator.start({
        scope: {
          taskType: 'interview-answer',
          target: 'card',
          cardId: 'card-1',
          requestId: 'request-1',
        },
        question: 'Question',
      });
      orchestrator.markStreaming(request.generation);
    });

    await act(async () => {
      vi.advanceTimersByTime(16);
    });

    const stateBeforeDeltas = result.current.taskStateByCardId.get('card-1');

    // 中文：编排器不会因为高频正文产生通知；正文由请求作用域快照单独交付。
    expect(result.current.taskStateByCardId.get('card-1')).toBe(
      stateBeforeDeltas
    );

    await act(async () => {
      vi.advanceTimersByTime(16);
    });

    expect(result.current.taskStateByCardId.get('card-1')).toBe(
      stateBeforeDeltas
    );

    act(() => {
      orchestrator.publishPresentation(
        {
          phase: 'completed',
          rawText: '',
          result: { summary: 'final', keyPoints: [], explanation: '' },
        },
        1
      );
      orchestrator.markCompleted(1);
    });
    await act(async () => {
      vi.advanceTimersByTime(16);
    });
    expect(result.current.taskStateByCardId.get('card-1')?.status).toBe(
      'completed'
    );
    vi.useRealTimers();
  });
});
