// 传输边界测试：计时策略由 Renderer 冻结，真正生命周期由公共 Operation 执行。
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  AiProviderTransportResult,
  AiTaskExecutionMode,
  AiTaskStreamEvent,
  AiTaskStreamSession,
} from 'lib/ai/types';
import type { AiTaskExecutionDeps } from '../aiRequestFlowTypes';
import {
  createAiRequestTimingPolicy,
  executeAiTransportWait,
  startAiTransportStream,
} from '../aiTaskTransport';

const createDeps = (): AiTaskExecutionDeps => ({
  aiFacade: {},
  logger: {
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  },
  getAiRequestTimeoutMs: () => 1000,
  requestId: 1,
});

const createStreamSession = (): AiTaskStreamSession => ({
  cancelMode: 'hard',
  cancel: vi.fn(),
  unsubscribe: vi.fn(),
});

describe('AI 传输边界', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('等待型请求冻结总超时策略并只调用等待 Facade', async () => {
    const deps = createDeps();
    const result: AiProviderTransportResult = { rawText: '{"ok":true}' };
    const executeAiTask = vi.fn().mockResolvedValueOnce(result);
    Object.assign(deps.aiFacade, { executeAiTask });

    await expect(
      executeAiTransportWait({
        deps,
        input: { question: '生成计划' },
      })
    ).resolves.toBe(result);

    expect(executeAiTask).toHaveBeenCalledWith(
      { question: '生成计划' },
      {
        timingPolicy: { mode: 'wait', totalTimeoutMs: 1000 },
      }
    );
  });

  it('流式请求冻结首活动、空闲和硬截止策略，不在 Renderer 重建定时器', async () => {
    const deps = createDeps();
    const onEvent = vi.fn();
    const session = createStreamSession();
    let emit: ((event: AiTaskStreamEvent) => void) | undefined;
    const streamAiTask = vi.fn(
      (
        _input: unknown,
        onStreamEvent: (event: AiTaskStreamEvent) => void,
        _options?: unknown
      ) => {
        emit = onStreamEvent;
        return session;
      }
    );
    Object.assign(deps.aiFacade, { streamAiTask });
    Object.assign(deps, {
      getAiRequestFirstTokenTimeoutMs: () => 500,
      getAiRequestIdleTimeoutMs: () => 800,
      getAiRequestHardDeadlineMs: () => 1500,
    });

    startAiTransportStream({
      deps,
      input: { question: '流式任务' },
      onEvent,
    });

    expect(streamAiTask).toHaveBeenCalledWith(
      { question: '流式任务' },
      expect.any(Function),
      {
        timingPolicy: {
          mode: 'stream',
          firstActivityTimeoutMs: 500,
          idleTimeoutMs: 800,
          hardDeadlineMs: 1500,
        },
      }
    );

    await vi.advanceTimersByTimeAsync(2000);
    expect(session.unsubscribe).not.toHaveBeenCalled();
    expect(onEvent).not.toHaveBeenCalledWith(
      expect.objectContaining({ type: 'error' })
    );

    emit?.({ type: 'text-delta', delta: { text: '有效内容' } });
    expect(onEvent).toHaveBeenCalledWith({
      type: 'text-delta',
      delta: { text: '有效内容' },
    });
  });

  it('没有阶段配置时以总超时作为流式首活动和空闲回退', () => {
    const deps = createDeps();

    expect(createAiRequestTimingPolicy(deps, 'stream')).toEqual({
      mode: 'stream',
      firstActivityTimeoutMs: 1000,
      idleTimeoutMs: 1000,
    });
  });

  it('无效超时配置不会生成立即触发的定时策略', () => {
    const deps = createDeps();
    Object.assign(deps, {
      getAiRequestTimeoutMs: () => 0,
      getAiRequestFirstTokenTimeoutMs: () => Number.NaN,
      getAiRequestIdleTimeoutMs: () => -1,
      getAiRequestHardDeadlineMs: () => 0,
    });

    expect(
      createAiRequestTimingPolicy(deps, 'wait' as AiTaskExecutionMode)
    ).toEqual({ mode: 'wait' });
    expect(createAiRequestTimingPolicy(deps, 'stream')).toEqual({
      mode: 'stream',
    });
  });

  it('手动取消会真正调用底层流会话并投递一次稳定取消终态', () => {
    const deps = createDeps();
    const onEvent = vi.fn();
    const session = createStreamSession();
    Object.assign(deps.aiFacade, {
      streamAiTask: vi.fn(() => session),
    });

    const returnedSession = startAiTransportStream({
      deps,
      input: {
        question: '手动停止任务',
        requestMeta: { scopeKey: 'context-stream:manual-cancel' },
      },
      onEvent,
    });

    returnedSession.cancel();

    expect(session.cancel).toHaveBeenCalledOnce();
    expect(session.unsubscribe).not.toHaveBeenCalled();
    expect(onEvent).toHaveBeenCalledWith({
      type: 'error',
      error: expect.objectContaining({
        code: 'retryable',
        reason: 'cancelled',
        cancelReason: 'user_interrupt',
      }),
    });
  });

  it('底层流错误保留公共观察到的 partial debug', () => {
    const deps = createDeps();
    const onEvent = vi.fn();
    let emit: ((event: AiTaskStreamEvent) => void) | undefined;
    const session = createStreamSession();
    Object.assign(deps.aiFacade, {
      streamAiTask: vi.fn(
        (_input: unknown, onStreamEvent: (event: AiTaskStreamEvent) => void) => {
          emit = onStreamEvent;
          return session;
        }
      ),
    });

    startAiTransportStream({
      deps,
      input: { question: '流式错误' },
      onEvent,
    });
    emit?.({ type: 'text-delta', delta: { text: 'partial' } });
    emit?.({
      type: 'error',
      error: { code: 'provider_error', reason: 'network' },
    });

    expect(onEvent).toHaveBeenLastCalledWith({
      type: 'error',
      error: {
        code: 'provider_error',
        reason: 'network',
        streamDebug: {
          accumulatedContent: 'partial',
          completion: { done: false },
        },
      },
    });
  });
});
