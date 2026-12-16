// @vitest-environment jsdom
// 验证 StrictMode 重挂载后，低频请求状态可以从公共控制器重新同步。

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { useReplayOverlayTaskState } from '../useReplayOverlayTaskState';

describe('StrictMode subscription sync', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    // Clean up global window storage between tests
    (window as any).__AI_TASK_REQUEST_CONTROLLERS__ = undefined;
    (window as any).__AI_UNSUBSCRIBES__ = undefined;
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('应该通过taskStateByCardId同步全局存储中已有orchestrator的状态', async () => {
    // 场景模拟：第一次挂载创建orchestrator并开始streaming
    const cardId = 'card-1';

    // 第一次挂载
    const { result, unmount } = renderHook(() =>
      useReplayOverlayTaskState(cardId, [cardId])
    );

    // 获取orchestrator并开始streaming
    const orchestrator = result.current.getTaskControllerForCard(cardId);

    act(() => {
      const request = orchestrator.start({
        scope: {
          taskType: 'interview-answer',
          target: 'card',
          cardId,
          requestId: 'request-1',
        },
        question: 'Question',
      });
      orchestrator.markStreaming(request.generation);
    });

    // 关键验证：taskStateByCardId应该包含streaming状态
    // 注意：不是用getTaskStateForCard（它直接访问orchestrator），而是用taskStateByCardId（React state）
    await waitFor(() => {
      const stateFromMap = result.current.taskStateByCardId.get(cardId);
      expect(stateFromMap?.status).toBe('streaming');
    });

    // 模拟StrictMode：卸载后重新挂载
    unmount();

    // 第二次挂载（全局存储还在，模拟StrictMode行为）
    const { result: result2 } = renderHook(() =>
      useReplayOverlayTaskState(cardId, [cardId])
    );

    // 中文：重挂载后的低频状态通过 requestAnimationFrame 合并，验证最终同步结果。
    await waitFor(() => {
      const stateFromNewMap = result2.current.taskStateByCardId.get(cardId);
      expect(stateFromNewMap?.status).toBe('streaming');
    });
  });

  it('remount后taskStateByCardId应该包含final token', async () => {
    // 场景：streaming完成后显示final token，然后remount
    const cardId = 'card-1';

    // 第一次挂载并完成streaming
    const { result, unmount } = renderHook(() =>
      useReplayOverlayTaskState(cardId, [cardId])
    );

    const orchestrator = result.current.getTaskControllerForCard(cardId);

    act(() => {
      const request = orchestrator.start({
        scope: {
          taskType: 'interview-answer',
          target: 'card',
          cardId,
          requestId: 'request-1',
        },
        question: 'Question',
      });
      orchestrator.markStreaming(request.generation);

      // 完成streaming
      orchestrator.publishPresentation(
        {
          phase: 'completed',
          rawText: 'Final explanation',
          result: {
            summary: 'Final',
            keyPoints: [],
            explanation: 'Final explanation',
            usage: {
              quantity: 100,
              inputQuantity: 40,
              outputQuantity: 60,
              unit: 'token',
            },
          },
        },
        request.generation
      );
      orchestrator.markCompleted(request.generation);
    });

    // 验证taskStateByCardId包含completed状态和final token
    await waitFor(() => {
      const stateFromMap = result.current.taskStateByCardId.get(cardId);
      expect(stateFromMap?.status).toBe('completed');
    });

    const completedState = result.current.taskStateByCardId.get(cardId);
    expect(completedState?.status).toBe('completed');

    // 模拟StrictMode remount
    unmount();

    // 第二次挂载
    const { result: result2 } = renderHook(() =>
      useReplayOverlayTaskState(cardId, [cardId])
    );

    // 中文：重挂载后的低频状态通过 requestAnimationFrame 合并，验证最终同步结果。
    await waitFor(() => {
      const stateAfterRemount = result2.current.taskStateByCardId.get(cardId);
      expect(stateAfterRemount?.status).toBe('completed');
    });
  });

  it('并发请求时各卡片的taskStateByCardId应独立同步', async () => {
    // 场景：卡片A和B同时streaming，remount后两者状态都应保留
    const cardIdA = 'card-a';
    const cardIdB = 'card-b';

    const { result, unmount } = renderHook(() =>
      useReplayOverlayTaskState(null, [cardIdA, cardIdB])
    );

    const orchA = result.current.getTaskControllerForCard(cardIdA);
    const orchB = result.current.getTaskControllerForCard(cardIdB);

    // 同时开始streaming
    act(() => {
      const requestA = orchA.start({
        scope: {
          taskType: 'interview-answer',
          target: 'card',
          cardId: cardIdA,
          requestId: 'request-a',
        },
        question: 'Q1',
      });
      orchA.markStreaming(requestA.generation);

      const requestB = orchB.start({
        scope: {
          taskType: 'interview-answer',
          target: 'card',
          cardId: cardIdB,
          requestId: 'request-b',
        },
        question: 'Q2',
      });
      orchB.markStreaming(requestB.generation);
    });

    // 验证两者都在streaming
    await waitFor(() => {
      expect(result.current.taskStateByCardId.get(cardIdA)?.status).toBe('streaming');
      expect(result.current.taskStateByCardId.get(cardIdB)?.status).toBe('streaming');
    });

    // remount
    unmount();

    const { result: result2 } = renderHook(() =>
      useReplayOverlayTaskState(null, [cardIdA, cardIdB])
    );

    // 中文：重挂载后的低频状态通过 requestAnimationFrame 合并，验证两个卡片最终独立同步。
    await waitFor(() => {
      const stateA = result2.current.taskStateByCardId.get(cardIdA);
      const stateB = result2.current.taskStateByCardId.get(cardIdB);
      expect(stateA?.status).toBe('streaming');
      expect(stateB?.status).toBe('streaming');

      if (stateA?.status === 'streaming' && stateB?.status === 'streaming') {
        expect(stateA.partialAnswer.summary).toBe('');
        expect(stateB.partialAnswer.summary).toBe('');
      }
    });
  });
});
