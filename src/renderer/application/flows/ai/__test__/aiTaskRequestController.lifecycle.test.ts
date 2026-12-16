import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  createAiTaskRequestController,
  type AiTaskRequestScope,
} from '../aiTaskRequestController';
import { createAiTaskPresentationRegistry } from '../aiTaskPresentationStore';
import type { AiTaskUserFacingTerminalEvent } from '../aiTaskUserFacingState';

/** 中文：为生命周期测试创建稳定且彼此独立的完整请求作用域。 */
const createScope = (
  requestId: string,
  overrides: Partial<AiTaskRequestScope> = {}
): AiTaskRequestScope => ({
  sessionId: 'session-1',
  taskType: 'interview-answer',
  target: 'card',
  cardId: 'card-1',
  requestId,
  ...overrides,
});

describe('AiTaskRequestController 生命周期', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('初始状态为空闲且没有请求代数', () => {
    const controller = createAiTaskRequestController({
      registry: createAiTaskPresentationRegistry(),
    });

    expect(controller.getState()).toEqual({ status: 'idle' });
    expect(controller.getCurrentRequestId()).toBeUndefined();
    expect(controller.getCurrentPresentationScope()).toBeUndefined();
  });

  it('启动请求后只保存身份与生命周期，输入图片会随请求固定', () => {
    const controller = createAiTaskRequestController({
      registry: createAiTaskPresentationRegistry(),
    });
    const scope = createScope('request-1');

    expect(
      controller.start({
        scope,
        question: '多模态问题',
        inputImages: ['app://screenshots/shot-1.png'],
      })
    ).toEqual({ generation: 1 });

    expect(controller.getState()).toMatchObject({
      status: 'requesting',
      generation: 1,
      taskType: 'interview-answer',
      requestId: 'request-1',
      question: '多模态问题',
      inputImages: ['app://screenshots/shot-1.png'],
    });
    expect(controller.getPresentationSnapshot()).toMatchObject({
      phase: 'requesting',
      rawText: '',
    });
    expect(controller.getState()).not.toHaveProperty('result');
    expect(controller.getState()).not.toHaveProperty('answer');
  });

  it('新请求会结束同一控制器上的旧请求并使用新的代数', () => {
    const controller = createAiTaskRequestController({
      registry: createAiTaskPresentationRegistry(),
    });
    const first = controller.start({
      scope: createScope('request-1'),
      question: '问题一',
    });
    controller.markStreaming(first.generation);

    const second = controller.start({
      scope: createScope('request-2'),
      question: '问题二',
    });

    expect(second).toEqual({ generation: 2 });
    expect(controller.getState()).toMatchObject({
      status: 'requesting',
      generation: 2,
      requestId: 'request-2',
      question: '问题二',
    });
    expect(controller.isCurrentGeneration(first.generation)).toBe(false);
    expect(controller.isGenerationActive(first.generation)).toBe(false);
  });

  it('生命周期订阅会立即收到当前状态，并支持解除订阅', () => {
    const controller = createAiTaskRequestController({
      registry: createAiTaskPresentationRegistry(),
    });
    const listener = vi.fn();
    const unsubscribe = controller.subscribe(listener);

    expect(listener).toHaveBeenCalledWith({ status: 'idle' });
    listener.mockClear();

    controller.start({
      scope: createScope('request-1'),
      question: '测试问题',
    });
    expect(listener).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'requesting' })
    );

    listener.mockClear();
    unsubscribe();
    controller.markStreaming(1);
    expect(listener).not.toHaveBeenCalled();
  });

  it('只允许当前代数从 requesting 进入 streaming', () => {
    const controller = createAiTaskRequestController({
      registry: createAiTaskPresentationRegistry(),
    });
    const request = controller.start({
      scope: createScope('request-1'),
      question: '测试问题',
    });

    expect(controller.markStreaming(999)).toBe(false);
    expect(controller.markStreaming(request.generation)).toBe(true);
    expect(controller.getState().status).toBe('streaming');
    expect(controller.markStreaming(request.generation)).toBe(false);
  });

  it('停止请求时保留同一 Store 中已经收到的部分结果', () => {
    const controller = createAiTaskRequestController({
      registry: createAiTaskPresentationRegistry(),
    });
    const request = controller.start({
      scope: createScope('request-1'),
      question: '测试问题',
    });
    controller.markStreaming(request.generation);
    controller.publishPresentation(
      {
        phase: 'streaming',
        rawText: '已经收到的有效内容',
        result: { summary: '已经收到的有效内容' },
      },
      request.generation
    );

    expect(controller.markStopped(request.generation)).toBe(true);
    expect(controller.getState().status).toBe('stopped');
    expect(controller.getPresentationSnapshot()).toMatchObject({
      phase: 'stopped',
      rawText: '已经收到的有效内容',
      result: { summary: '已经收到的有效内容' },
    });
  });

  it('公共结果交接后可以完成请求，持久化失败只增加标记不清除结果', () => {
    const controller = createAiTaskRequestController({
      registry: createAiTaskPresentationRegistry(),
    });
    const request = controller.start({
      scope: createScope('request-1'),
      question: '测试问题',
    });
    controller.markStreaming(request.generation);
    controller.publishPresentation(
      {
        phase: 'streaming',
        rawText: '最终文本',
        result: { summary: '最终结果' },
      },
      request.generation
    );

    expect(controller.markCompleted(request.generation)).toBe(true);
    expect(controller.markPersistenceFailed(request.generation)).toBe(true);
    expect(controller.getState()).toMatchObject({
      status: 'completed',
      persistenceStatus: 'failed',
    });
    expect(controller.getPresentationSnapshot()).toMatchObject({
      phase: 'completed',
      result: { summary: '最终结果' },
    });
  });

  it('通过公共终态一次性投影页面状态，避免业务层重复判断终态', () => {
    const controller = createAiTaskRequestController({
      registry: createAiTaskPresentationRegistry(),
    });
    const request = controller.start({
      scope: createScope('request-1'),
      question: '测试问题',
    });
    controller.markStreaming(request.generation);
    controller.publishPresentation(
      {
        phase: 'streaming',
        rawText: '部分结果',
        result: { summary: '部分结果' },
      },
      request.generation
    );

    const terminalEvent: AiTaskUserFacingTerminalEvent = {
      // 中文：字段顺序刻意与 start 输入不同，验证比较基于身份而不是 JSON 文本。
      scope: {
        requestId: 'request-1',
        cardId: 'card-1',
        target: 'card',
        taskType: 'interview-answer',
        sessionId: 'session-1',
      },
      status: 'partial',
      hasUsableResult: true,
      persistence: 'succeeded',
      occurredAt: '2026-09-14T00:00:00.000Z',
    };

    expect(
      controller.applyTerminalEvent(terminalEvent, request.generation)
    ).toBe(true);
    expect(controller.getState()).toMatchObject({ status: 'stopped' });
    expect(controller.getPresentationSnapshot()).toMatchObject({
      phase: 'stopped',
      result: { summary: '部分结果' },
    });
  });

  it('公共取消终态只清理对应请求，迟到的旧事件不能清理新请求', () => {
    const controller = createAiTaskRequestController({
      registry: createAiTaskPresentationRegistry(),
    });
    const first = controller.start({
      scope: createScope('request-1'),
      question: '问题一',
    });
    controller.markStreaming(first.generation);

    const cancelled: AiTaskUserFacingTerminalEvent = {
      scope: createScope('request-1'),
      status: 'cancelled',
      hasUsableResult: false,
      persistence: 'not_required',
      occurredAt: '2026-09-14T00:00:00.000Z',
    };
    expect(controller.applyTerminalEvent(cancelled, first.generation)).toBe(
      true
    );
    expect(controller.getState()).toEqual({ status: 'idle' });

    const second = controller.start({
      scope: createScope('request-2'),
      question: '问题二',
    });
    expect(controller.applyTerminalEvent(cancelled, first.generation)).toBe(
      false
    );
    expect(controller.getState()).toMatchObject({
      status: 'requesting',
      generation: second.generation,
      requestId: 'request-2',
    });
  });

  it('公共失败和持久化失败终态分别映射错误与未保存标记', () => {
    const controller = createAiTaskRequestController({
      registry: createAiTaskPresentationRegistry(),
    });
    const request = controller.start({
      scope: createScope('request-1'),
      question: '测试问题',
    });
    controller.markStreaming(request.generation);

    const failure = {
      origin: 'provider' as const,
      category: 'network' as const,
      cause: new Error('网络失败'),
    };
    const failed: AiTaskUserFacingTerminalEvent = {
      scope: createScope('request-1'),
      status: 'failed',
      hasUsableResult: false,
      persistence: 'not_required',
      failure,
      occurredAt: '2026-09-14T00:00:00.000Z',
    };

    expect(controller.applyTerminalEvent(failed, request.generation)).toBe(
      true
    );
    expect(controller.getState()).toMatchObject({
      status: 'failed',
      error: failure,
    });

    const completed = controller.start({
      scope: createScope('request-2'),
      question: '再次测试',
    });
    controller.markStreaming(completed.generation);
    controller.publishPresentation(
      {
        phase: 'completed',
        rawText: '已生成',
        result: { summary: '已生成' },
      },
      completed.generation
    );
    const persistenceFailed: AiTaskUserFacingTerminalEvent = {
      scope: createScope('request-2'),
      status: 'persistence_failed',
      hasUsableResult: true,
      persistence: 'failed',
      failure: {
        origin: 'persistence',
        category: 'persistence',
        cause: new Error('保存失败'),
      },
      occurredAt: '2026-09-14T00:00:00.000Z',
    };

    expect(
      controller.applyTerminalEvent(
        persistenceFailed,
        completed.generation
      )
    ).toBe(true);
    expect(controller.getState()).toMatchObject({
      status: 'completed',
      persistenceStatus: 'failed',
    });
    expect(controller.getPresentationSnapshot()).toMatchObject({
      phase: 'completed',
      result: { summary: '已生成' },
    });
  });

  it('失败会保留原始错误和已交接的正文', () => {
    const controller = createAiTaskRequestController({
      registry: createAiTaskPresentationRegistry(),
    });
    const request = controller.start({
      scope: createScope('request-1'),
      question: '测试问题',
    });
    const error = new Error('provider failed');

    controller.publishPresentation(
      {
        phase: 'requesting',
        rawText: '错误前内容',
      },
      request.generation
    );

    expect(controller.markFailed(request.generation, error)).toBe(true);
    expect(controller.getState()).toMatchObject({ status: 'failed', error });
    expect(controller.getPresentationSnapshot()).toMatchObject({
      phase: 'failed',
      rawText: '错误前内容',
    });
  });

  it('重置后回到空闲并拒绝旧代数的迟到写入', () => {
    const controller = createAiTaskRequestController({
      registry: createAiTaskPresentationRegistry(),
    });
    const request = controller.start({
      scope: createScope('request-1'),
      question: '测试问题',
    });

    controller.reset();

    expect(controller.getState()).toEqual({ status: 'idle' });
    expect(controller.isCurrentGeneration(request.generation)).toBe(false);
    expect(
      controller.publishPresentation(
        { phase: 'completed', rawText: '迟到内容' },
        request.generation
      )
    ).toBe(false);
  });
});
