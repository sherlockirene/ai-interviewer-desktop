// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';

import { useReplayOverlayTaskState } from '../useReplayOverlayTaskState';
import { createTestAiTaskRequestController } from '../../../../application/flows/ai/__test__/testAiTaskRequestController';
import { toProductStatus } from '../../../../domain/ai/ErrorPolicy';
import type { AiError } from '../../../../domain/ai/contracts';

const mountedRoots: ReturnType<typeof createRoot>[] = [];

/** 中文：测试中启动通用请求控制器并推进到流式阶段。 */
const startTask = (
  /** 中文：请求控制器。 */
  controller: ReturnType<typeof createTestAiTaskRequestController>,
  /** 中文：问题文本。 */
  question: string,
  /** 中文：卡片 ID。 */
  cardId: string,
  /** 中文：请求编号。 */
  requestId: string
): number => {
  const request = controller.start({
    scope: {
      taskType: 'interview-answer',
      target: 'card',
      cardId,
      requestId,
    },
    question,
  });
  controller.markStreaming(request.generation);
  return request.generation;
};

afterEach(() => {
  for (const root of mountedRoots.splice(0)) {
    act(() => {
      root.unmount();
    });
  }
  document.body.innerHTML = '';
});

describe('useReplayOverlayTaskState', () => {
  it('projects the active card ai state and error status', async () => {
    let snapshot: ReturnType<typeof useReplayOverlayTaskState> | null = null;

    function Probe() {
      snapshot = useReplayOverlayTaskState('card-2');
      return null;
    }

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    await act(async () => {
      root.render(<Probe />);
    });

    const getSnapshot = () => {
      if (!snapshot) {
        throw new Error('Hook snapshot not ready');
      }
      return snapshot;
    };

    await act(async () => {
      // 获取请求控制器并通过公共作用域设置状态
      const orchestrator1 = getSnapshot().getTaskControllerForCard('card-1');
      const orchestrator2 = getSnapshot().getTaskControllerForCard('card-2');

      // Set up card-1 as done
      const generation1 = startTask(orchestrator1, 'Q1', 'card-1', 'request-1');
      orchestrator1.publishPresentation(
        {
          phase: 'completed',
          rawText: '',
          result: { summary: 'S1', keyPoints: [], explanation: '' },
        },
        generation1
      );
      orchestrator1.markCompleted(generation1);

      // Set up card-2 as streaming (generating)
      startTask(orchestrator2, 'Q2', 'card-2', 'request-2');

      // Set error status (this still uses the old API)
      getSnapshot().setErrorStatusForCard('card-1', 'retryable_error');
      getSnapshot().setErrorStatusForCard('card-2', 'provider_not_configured');
    });
    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 20));
    });

    // The active card is 'card-2', so aiState should reflect its state
    expect(getSnapshot().taskState).toMatchObject({
      status: 'streaming',  // Now returns AiAnswerState directly
      cardId: 'card-2',
    });
    expect(getSnapshot().activeErrorStatus).toBe('provider_not_configured');
  });

  it('clears only the targeted card error entry', async () => {
    let snapshot: ReturnType<typeof useReplayOverlayTaskState> | null = null;

    function Probe() {
      snapshot = useReplayOverlayTaskState('card-1');
      return null;
    }

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    await act(async () => {
      root.render(<Probe />);
    });

    const getSnapshot = () => {
      if (!snapshot) {
        throw new Error('Hook snapshot not ready');
      }
      return snapshot;
    };

    await act(async () => {
      getSnapshot().setErrorStatusForCard('card-1', 'retryable_error');
      getSnapshot().setErrorStatusForCard(
        'card-2',
        'provider_not_configured'
      );
      getSnapshot().setErrorStatusForCard('card-1', null);
    });

    expect(getSnapshot().activeErrorStatus).toBeNull();
  });

  describe('通用请求控制器集成', () => {
    it('should manage AI state using the generic request controller', () => {
      const orchestrator = createTestAiTaskRequestController();

      // Verify initial state
      expect(orchestrator.getState().status).toBe('idle');

      // Start a request
      const result = orchestrator.start({
        scope: {
          taskType: 'interview-answer',
          target: 'card',
          cardId: 'card-1',
          requestId: 'request-1',
        },
        question: 'test question',
      });
      expect(result.generation).toBe(1);
      expect(orchestrator.getState().status).toBe('requesting');

      // Begin streaming
      const streamStarted = orchestrator.markStreaming(result.generation);
      expect(streamStarted).toBe(true);
      expect(orchestrator.getState().status).toBe('streaming');
    });

    it('should track generation correctly', () => {
      const orchestrator = createTestAiTaskRequestController();

      expect(orchestrator.getState()).toEqual({ status: 'idle' });

      const result = orchestrator.start({
        scope: {
          taskType: 'interview-answer',
          target: 'card',
          cardId: 'card-1',
          requestId: 'request-1',
        },
        question: 'question',
      });
      expect(result.generation).toBe(1);
      expect(orchestrator.isCurrentGeneration(result.generation)).toBe(true);
    });
  });

  describe('ErrorPolicy integration', () => {
    it('should map errors to product status using ErrorPolicy', () => {
      const timeoutError: AiError = { type: 'timeout' };
      expect(toProductStatus(timeoutError)).toBe('ai_timeout');

      const networkError: AiError = { type: 'network' };
      expect(toProductStatus(networkError)).toBe('retryable_error');

      const providerError: AiError = { type: 'provider' };
      expect(toProductStatus(providerError)).toBe('provider_error');
    });
  });
});
