import { describe, expect, it } from 'vitest';
import {
  createAiTaskRequestController,
  type AiTaskRequestScope,
} from '../aiTaskRequestController';
import { createAiTaskPresentationRegistry } from '../aiTaskPresentationStore';

const createScope = (requestId: string): AiTaskRequestScope => ({
  sessionId: 'session-1',
  taskType: 'interview-answer',
  target: 'card',
  cardId: 'card-1',
  requestId,
});

describe('AiTaskRequestController', () => {
  it('独立读取尚未交付页面的流式上下文，重新生成后不保留旧请求正文', () => {
    const registry = createAiTaskPresentationRegistry();
    const controller = createAiTaskRequestController({ registry });
    const first = createScope('request-1');
    controller.start({ scope: first, question: '问题' });
    const store = registry.getOrCreate(first);
    let notifications = 0;
    const unsubscribe = store.subscribe(() => {
      notifications += 1;
    });
    store.setContextRawText('{"summary":"完成"');
    expect(controller.getContextRawText()).toBe('{"summary":"完成"');
    expect(notifications).toBe(0);
    controller.start({ scope: createScope('request-2'), question: '重试' });
    expect(controller.getContextRawText()).toBe('');
    unsubscribe();
  });
  it('只保存请求生命周期，结果正文从请求级 Presentation Store 读取', () => {
    const registry = createAiTaskPresentationRegistry();
    const controller = createAiTaskRequestController({ registry });
    const scope = createScope('request-1');

    const started = controller.start({
      scope,
      question: '如何设计一个缓存？',
    });
    expect(started).toEqual({ generation: 1 });

    const store = registry.getOrCreate<{ summary: string }>(scope);
    store.publish({
      scope,
      phase: 'streaming',
      rawText: '缓存可以降低重复计算成本',
      result: { summary: '缓存可以降低重复计算成本' },
    });

    expect(controller.getState()).toMatchObject({
      status: 'requesting',
      generation: 1,
      cardId: 'card-1',
    });
    expect(controller.getPresentationSnapshot()).toMatchObject({
      phase: 'streaming',
      result: { summary: '缓存可以降低重复计算成本' },
    });
    expect(controller.getState()).not.toHaveProperty('result');
    expect(controller.getState()).not.toHaveProperty('answer');
  });

  it('每个控制器只影响自己的请求作用域，停止只改变本请求生命周期', () => {
    const registry = createAiTaskPresentationRegistry();
    const first = createAiTaskRequestController({ registry });
    const second = createAiTaskRequestController({ registry });

    first.start({ scope: createScope('request-1'), question: '问题一' });
    second.start({ scope: createScope('request-2'), question: '问题二' });
    expect(first.markStreaming(1)).toBe(true);
    expect(second.markStreaming(1)).toBe(true);
    // 中文：流式阶段快照由公共 TaskRunner 发布，控制器只负责低频生命周期。
    second.publishPresentation({ phase: 'streaming', rawText: '' }, 1);

    expect(first.markStopped(1)).toBe(true);

    expect(first.getState().status).toBe('stopped');
    expect(second.getState().status).toBe('streaming');
    expect(
      registry.getOrCreate(createScope('request-1')).getSnapshot().phase
    ).toBe('stopped');
    expect(
      registry.getOrCreate(createScope('request-2')).getSnapshot().phase
    ).toBe('streaming');
  });
});
