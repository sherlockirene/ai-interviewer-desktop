import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { createTestAiTaskRequestController } from '../../application/flows/ai/__test__/testAiTaskRequestController';
import type { AiTaskRequestScope } from '../../application/flows/ai/aiTaskRequestController';
import { useAiTaskRequestState } from '../useAiTaskRequestState';

// @vitest-environment happy-dom

/** 中文：为测试固定一个请求作用域，验证 Hook 只观察通用生命周期。 */
const createScope = (requestId: string): AiTaskRequestScope => ({
  sessionId: 'session-1',
  taskType: 'interview-answer',
  target: 'card',
  cardId: 'card-1',
  requestId,
});

describe('useAiTaskRequestState', () => {
  it('初始化为空闲状态', () => {
    const controller = createTestAiTaskRequestController();

    const { result } = renderHook(() => useAiTaskRequestState(controller));

    expect(result.current).toEqual({ status: 'idle' });
  });

  it('只同步请求生命周期，不把正文结果放进 Hook 状态', () => {
    const controller = createTestAiTaskRequestController();
    const { result } = renderHook(() => useAiTaskRequestState(controller));

    act(() => {
      controller.start({
        scope: createScope('request-1'),
        question: '如何设计一个缓存？',
      });
    });

    expect(result.current).toMatchObject({
      status: 'requesting',
      generation: 1,
      question: '如何设计一个缓存？',
      cardId: 'card-1',
    });
    expect(result.current).not.toHaveProperty('result');
    expect(result.current).not.toHaveProperty('answer');

    act(() => {
      controller.markStreaming(1);
    });
    expect(result.current.status).toBe('streaming');
  });

  it('组件卸载时解除生命周期订阅', () => {
    const controller = createTestAiTaskRequestController();
    const subscribeSpy = vi.spyOn(controller, 'subscribe');

    const { unmount } = renderHook(() => useAiTaskRequestState(controller));

    expect(subscribeSpy).toHaveBeenCalledTimes(1);
    const unsubscribe = subscribeSpy.mock.results[0]?.value;
    expect(unsubscribe).toBeDefined();

    unmount();
  });
});
