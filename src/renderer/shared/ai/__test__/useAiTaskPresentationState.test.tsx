// @vitest-environment jsdom
// 中文：验证页面叶子组件只订阅精确 AI 请求作用域的公共快照。
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  createAiTaskPresentationRegistry,
  type AiTaskPresentationScope,
} from '../../../application/flows/ai/aiTaskPresentationStore';
import { useAiTaskPresentationState } from '../useAiTaskPresentationState';

const scope: AiTaskPresentationScope = {
  sessionId: 'session-a',
  taskType: 'interview-answer',
  target: 'card',
  cardId: 'card-1',
  requestId: 'request-1',
};

describe('useAiTaskPresentationState', () => {
  it('只响应完全相同作用域的增量，其他请求不会触发叶子组件更新', () => {
    const registry = createAiTaskPresentationRegistry();
    const ownStore = registry.getOrCreate(scope);
    const otherStore = registry.getOrCreate({
      ...scope,
      requestId: 'request-2',
    });
    const { result } = renderHook(() =>
      useAiTaskPresentationState(scope, registry)
    );

    expect(result.current).toMatchObject({ phase: 'idle', rawText: '' });

    act(() => {
      otherStore.publish({
        scope: { ...scope, requestId: 'request-2' },
        phase: 'streaming',
        rawText: '其他请求',
      });
    });
    expect(result.current).toMatchObject({ phase: 'idle', rawText: '' });

    act(() => {
      ownStore.publish({
        scope,
        phase: 'streaming',
        rawText: '当前请求',
        result: { summary: '当前增量' },
      });
    });
    expect(result.current).toMatchObject({
      phase: 'streaming',
      rawText: '当前请求',
      result: { summary: '当前增量' },
    });
  });
});
