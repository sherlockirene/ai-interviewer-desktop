import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type {
  AiProviderTransportResult,
  AiQuestionInput,
  AiTaskStreamEvent,
  AiTaskStreamSession,
} from 'lib/ai/types';
import type { AiTaskSpec } from 'lib/ai/taskSpecs/AiTaskSpec';
import type { AiStreamPresentationPolicy } from 'lib/ai/stream/aiStreamDeliveryScheduler';
import type { AiRequestDeps } from '../aiRequestFlowTypes';
import {
  createAiTaskLifecycle,
  type AiTaskLifecycle,
} from '../aiTaskLifecycle';
import { streamAiTaskWithDeps } from '../aiTaskStreamExecution';
import { createAiTaskUserFacingStateRegistry } from '../aiTaskUserFacingState';

type LifecycleTaskInput = { question: string };
type LifecycleTaskResult = { text: string };

const createSpec = (): AiTaskSpec<
  LifecycleTaskInput,
  AiQuestionInput,
  AiProviderTransportResult,
  LifecycleTaskResult
> => ({
  taskType: 'interview-answer',
  composeRequest: input => ({
    question: input.question,
    requestMeta: {
      scopeKey: 'lifecycle-scope',
      cancelPolicy: 'supersede',
    },
  }),
  resultContract: {
    projectStreamDelta: delta => delta,
    resolve: () => ({
      result: { text: '完成' },
      state: 'complete',
    }),
  },
});

const createDeps = (
  emitters: Array<(event: AiTaskStreamEvent) => void>
): AiRequestDeps => ({
  aiFacade: {
    streamAiTask: vi.fn((_input, emit) => {
      emitters.push(emit);
      const session: AiTaskStreamSession = {
        cancelMode: 'hard',
        cancel: vi.fn(),
        unsubscribe: vi.fn(),
      };
      return session;
    }),
  },
  logger: {
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  },
  contextAssembler: {
    assembleStructured: vi.fn(),
    assemble: vi.fn(),
  },
  memoryProvider: {
    search: vi.fn(),
    write: vi.fn(),
  },
  interviewCardRepository: {
    getAll: vi.fn(() => []),
    getById: vi.fn(),
    getBefore: vi.fn(),
  } as never,
  getMemoryConfig: () => ({
    shortTermEnabled: false,
    longTermEnabled: false,
    shortTermN: 0,
    longTermTopK: 0,
  }),
  getAiRequestTimeoutMs: () => 10_000,
  requestId: 1,
});

describe('AiTaskLifecycle', () => {
  beforeEach(() => {
    vi.useRealTimers();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('流式任务也在公共生命周期入口登记运行态', () => {
    const emitters: Array<(event: AiTaskStreamEvent) => void> = [];
    const registry = createAiTaskUserFacingStateRegistry();
    const deps = createDeps(emitters);
    deps.userFacingStateRegistry = registry;

    streamAiTaskWithDeps({
      deps,
      spec: createSpec(),
      input: { question: '登记流式运行态' },
    });

    expect(registry.getAll()).toEqual([
      expect.objectContaining({
        status: 'running',
        scope: expect.objectContaining({
          taskType: 'interview-answer',
          requestId: '1',
        }),
      }),
    ]);
  });

  it('同一作用域的新请求替代后，旧请求不能接收事件、终态或提交', () => {
    const first = createAiTaskLifecycle({
      taskType: 'interview-answer',
      requestId: 1,
      scopeKey: 'same-scope',
      cancelPolicy: 'supersede',
    });

    const second = createAiTaskLifecycle({
      taskType: 'interview-answer',
      requestId: 2,
      scopeKey: 'same-scope',
      cancelPolicy: 'supersede',
    });

    expect(first.discardReason()).toBe('superseded');
    expect(first.canReceiveStreamEvent()).toBe(false);
    expect(first.canDeliverTerminal()).toBe(false);
    expect(first.canCommit()).toBe(false);
    expect(second.canReceiveStreamEvent()).toBe(true);
    expect(second.canCommit()).toBe(true);
  });

  it('不同作用域的请求不会互相替代', () => {
    const first = createAiTaskLifecycle({
      taskType: 'interview-context-resume',
      requestId: 1,
      scopeKey: 'resume:session-a',
      cancelPolicy: 'supersede',
    });
    const second = createAiTaskLifecycle({
      taskType: 'interview-context-job',
      requestId: 2,
      scopeKey: 'job:session-a',
      cancelPolicy: 'supersede',
    });

    expect(first.discardReason()).toBeUndefined();
    expect(second.discardReason()).toBeUndefined();
    expect(first.canCommit()).toBe(true);
    expect(second.canCommit()).toBe(true);
  });

  it('用户取消仍允许已有 partial 结果完成终态和提交', () => {
    const lifecycle = createAiTaskLifecycle({
      taskType: 'interview-answer',
      requestId: 3,
      scopeKey: 'cancelled-scope',
      cancelPolicy: 'supersede',
      isRequestActive: () => false,
      getCancelReason: () => 'user_interrupt',
    });

    expect(lifecycle.canReceiveStreamEvent()).toBe(false);
    expect(lifecycle.canDeliverTerminal()).toBe(true);
    expect(lifecycle.acceptTerminal()).toBe(true);
    expect(lifecycle.acceptTerminal()).toBe(false);
    expect(lifecycle.canCommit()).toBe(true);
  });

  it('同一请求最多占用一次最终提交资格', () => {
    const lifecycle = createAiTaskLifecycle({
      taskType: 'review-plan-generation',
      requestId: 4,
      scopeKey: 'single-commit-scope',
      cancelPolicy: 'supersede',
    });

    expect(lifecycle.acceptCommit()).toBe(true);
    expect(lifecycle.acceptCommit()).toBe(false);
  });

  it('业务交付结束后释放生命周期记录并拒绝后续操作', () => {
    const lifecycle = createAiTaskLifecycle({
      taskType: 'review-plan-generation',
      requestId: 40,
      scopeKey: 'released-scope',
      cancelPolicy: 'supersede',
    });

    lifecycle.release?.();

    expect(lifecycle.canReceiveStreamEvent()).toBe(false);
    expect(lifecycle.canDeliverTerminal()).toBe(false);
    expect(lifecycle.canCommit()).toBe(false);
    expect(lifecycle.acceptCommit()).toBe(false);
  });

  it('请求被替代后不能占用最终提交资格', () => {
    const first = createAiTaskLifecycle({
      taskType: 'review-plan-generation',
      requestId: 5,
      scopeKey: 'commit-superseded-scope',
      cancelPolicy: 'supersede',
    });
    createAiTaskLifecycle({
      taskType: 'review-plan-generation',
      requestId: 6,
      scopeKey: 'commit-superseded-scope',
      cancelPolicy: 'supersede',
    });

    expect(first.acceptCommit()).toBe(false);
  });

  it('流式执行会在业务回调之前丢弃旧请求的延迟事件', () => {
    const emitters: Array<(event: AiTaskStreamEvent) => void> = [];
    const deps = createDeps(emitters);
    const firstEvents: unknown[] = [];
    const secondEvents: unknown[] = [];

    streamAiTaskWithDeps({
      deps,
      spec: createSpec(),
      input: { question: '第一次请求' },
      onStreamEvent: event => firstEvents.push(event),
    });
    streamAiTaskWithDeps({
      deps,
      spec: createSpec(),
      input: { question: '第二次请求' },
      onStreamEvent: event => secondEvents.push(event),
    });

    emitters[0]?.({ type: 'text-delta', delta: { text: '旧内容' } });
    emitters[0]?.({ type: 'done', result: { rawText: '{}' } });
    emitters[1]?.({ type: 'text-delta', delta: { text: '新内容' } });

    expect(firstEvents).toEqual([]);
    expect(secondEvents).toEqual([
      { type: 'text-delta', delta: { text: '新内容' } },
    ]);
  });

  it('流式旧请求被替代时发出 discarded 终态，但不向业务事件回调透传', () => {
    const emitters: Array<(event: AiTaskStreamEvent) => void> = [];
    const deps = createDeps(emitters);
    const firstEvents: unknown[] = [];
    const discarded: unknown[] = [];

    streamAiTaskWithDeps({
      deps,
      spec: createSpec(),
      input: { question: '第一次请求' },
      onStreamEvent: event => firstEvents.push(event),
      onDiscarded: outcome => discarded.push(outcome),
    });
    streamAiTaskWithDeps({
      deps,
      spec: createSpec(),
      input: { question: '第二次请求' },
    });

    emitters[0]?.({
      type: 'error',
      error: { code: 'retryable', reason: 'superseded' } as never,
    });
    emitters[0]?.({
      type: 'error',
      error: { code: 'retryable', reason: 'superseded' } as never,
    });

    expect(firstEvents).toEqual([]);
    expect(discarded).toEqual([
      {
        status: 'discarded',
        reason: 'superseded',
        scopeKey: 'lifecycle-scope',
        requestId: 1,
      },
    ]);
  });

  it('在统一终态之前 flush 页面交付批次，并保留原始增量顺序', () => {
    vi.useFakeTimers();
    vi.spyOn(performance, 'now').mockReturnValue(100);
    const emitters: Array<(event: AiTaskStreamEvent) => void> = [];
    const deps = createDeps(emitters);
    const presentationPolicy: AiStreamPresentationPolicy = {
      /** 中文：集成测试开启统一页面交付节流。 */
      enabled: true,
      /** 中文：使用较长间隔，确保第二个增量留在待交付批次。 */
      contentBaseIntervalMs: 100,
      /** 中文：测试中的 reasoning 交付间隔。 */
      reasoningBaseIntervalMs: 100,
    };
    deps.getAiStreamPresentationPolicy = () => presentationPolicy;
    const events: unknown[] = [];

    streamAiTaskWithDeps({
      deps,
      spec: createSpec(),
      input: { question: '页面交付测试' },
      onStreamEvent: event => events.push(event),
    });

    emitters[0]?.({ type: 'text-delta', delta: { text: 'A' } });
    emitters[0]?.({ type: 'text-delta', delta: { text: 'B' } });
    expect(events).toEqual([{ type: 'text-delta', delta: { text: 'A' } }]);

    emitters[0]?.({ type: 'done', result: { rawText: '{}' } });

    expect(events).toEqual([
      { type: 'text-delta', delta: { text: 'A' } },
      { type: 'text-delta', delta: { text: 'B' } },
      expect.objectContaining({ type: 'done' }),
    ]);
  });

  it('终态时发布独立的原始增量和页面交付统计', () => {
    vi.useFakeTimers();
    vi.spyOn(performance, 'now').mockReturnValue(100);
    const emitters: Array<(event: AiTaskStreamEvent) => void> = [];
    const deps = createDeps(emitters);
    const presentationPolicy: AiStreamPresentationPolicy = {
      /** 中文：统计测试开启统一页面交付节流。 */
      enabled: true,
      /** 中文：确保两次增量能够合并为一次页面快照。 */
      contentBaseIntervalMs: 100,
      /** 中文：统计测试中的 reasoning 交付间隔。 */
      reasoningBaseIntervalMs: 100,
    };
    deps.getAiStreamPresentationPolicy = () => presentationPolicy;
    const stats: unknown[] = [];

    streamAiTaskWithDeps({
      deps,
      spec: createSpec(),
      input: { question: '统计测试' },
      onStreamDeliveryStats: value => stats.push(value),
    });

    emitters[0]?.({ type: 'text-delta', delta: { text: 'A' } });
    emitters[0]?.({ type: 'text-delta', delta: { text: 'B' } });
    emitters[0]?.({ type: 'done', result: { rawText: '{}' } });

    expect(stats).toEqual([
      {
        requestKey: 'lifecycle-scope',
        rawDeltaCount: 2,
        deliveredSnapshotCount: 2,
        /** 中文：测试时首个快照与调度器创建处于同一时间点。 */
        firstDeliveryLatencyMs: 0,
        /** 中文：测试只验证字段存在，绝对时间由系统时钟提供。 */
        lastDeltaAt: expect.any(Number),
      },
    ]);
  });

  it('公共流统计保留 transport fallback 标记，供业务终态性能复用', () => {
    const emitters: Array<(event: AiTaskStreamEvent) => void> = [];
    const deps = createDeps(emitters);
    const stats: unknown[] = [];

    streamAiTaskWithDeps({
      deps,
      spec: createSpec(),
      input: { question: 'fallback 统计测试' },
      onStreamDeliveryStats: value => stats.push(value),
    });

    emitters[0]?.({
      type: 'fallback',
      fallback: {
        reason: 'stream_failed',
        message: '流式连接失败，已切换为等待结果',
      },
    });
    emitters[0]?.({ type: 'done', result: { rawText: '{}' } });

    expect(stats).toEqual([
      expect.objectContaining({
        /** 中文：fallback 是公共 transport 事实，不应由 QA 重新推断。 */
        fallbackOccurred: true,
      }),
    ]);
  });

  it('终态交付后清理待交付批次，不再处理迟到的原始事件', () => {
    vi.useFakeTimers();
    vi.spyOn(performance, 'now').mockReturnValue(100);
    const emitters: Array<(event: AiTaskStreamEvent) => void> = [];
    const deps = createDeps(emitters);
    const presentationPolicy: AiStreamPresentationPolicy = {
      /** 中文：终态清理测试使用公共页面节流。 */
      enabled: true,
      /** 中文：延迟足够长，确保迟到事件进入待交付定时器。 */
      contentBaseIntervalMs: 100,
      /** 中文：测试中的 reasoning 交付间隔。 */
      reasoningBaseIntervalMs: 100,
    };
    deps.getAiStreamPresentationPolicy = () => presentationPolicy;
    const events: unknown[] = [];

    streamAiTaskWithDeps({
      deps,
      spec: createSpec(),
      input: { question: '终态清理测试' },
      onStreamEvent: event => events.push(event),
    });

    emitters[0]?.({ type: 'done', result: { rawText: '{}' } });
    emitters[0]?.({ type: 'text-delta', delta: { text: '迟到内容' } });
    vi.advanceTimersByTime(1000);

    expect(events.filter(event => (event as { type?: string }).type === 'text-delta')).toEqual([]);
  });

  it('Provider 错误没有携带 streamDebug 时也由公共累计原文恢复 partial', () => {
    const emitters: Array<(event: AiTaskStreamEvent) => void> = [];
    const events: unknown[] = [];
    const recoverPartial = vi.fn(
      (input: {
        /** 中文：公共执行器已经累计的原始文本增量。 */
        rawText: string;
        /** 中文：公共执行器已经累计的推理增量。 */
        reasoning?: string;
      }) => ({
        result: { text: input.rawText },
        state: 'partial' as const,
      })
    );
    const deps = createDeps(emitters);
    const spec: AiTaskSpec<
      LifecycleTaskInput,
      AiQuestionInput,
      AiProviderTransportResult,
      LifecycleTaskResult
    > = {
      ...createSpec(),
      resultContract: {
        projectStreamDelta: delta => delta,
        resolve: () => ({
          result: { text: '不会使用' },
          state: 'complete' as const,
        }),
        recoverPartial,
      },
    };

    streamAiTaskWithDeps({
      deps,
      spec,
      input: { question: '公共 partial 恢复' },
      onStreamEvent: event => events.push(event),
    });

    emitters[0]?.({ type: 'text-delta', delta: { text: '已收到的内容' } });
    emitters[0]?.({
      type: 'error',
      error: { code: 'provider_error', reason: 'network_error' } as never,
    });

    expect(recoverPartial).toHaveBeenCalledWith({
      rawText: '已收到的内容',
    });
    expect(events).toEqual([
      { type: 'text-delta', delta: { text: '已收到的内容' } },
      expect.objectContaining({
        type: 'error',
        outcome: expect.objectContaining({
          status: 'partial',
          result: { text: '已收到的内容' },
        }),
      }),
    ]);
  });

  it('流式 done 解析失败时也由公共结果契约恢复 partial', () => {
    const emitters: Array<(event: AiTaskStreamEvent) => void> = [];
    const events: unknown[] = [];
    const recoverPartial = vi.fn(
      (input: { rawText: string; reasoning?: string }) => ({
        result: { text: input.rawText },
        state: 'partial' as const,
      })
    );
    const deps = createDeps(emitters);
    const spec: AiTaskSpec<
      LifecycleTaskInput,
      AiQuestionInput,
      AiProviderTransportResult,
      LifecycleTaskResult
    > = {
      ...createSpec(),
      resultContract: {
        projectStreamDelta: delta => delta,
        resolve: () => {
          throw Object.assign(new Error('结果结构不完整'), {
            code: 'invalid_ai_result',
          });
        },
        recoverPartial,
      },
    };

    streamAiTaskWithDeps({
      deps,
      spec,
      input: { question: 'done 解析失败恢复' },
      onStreamEvent: event => events.push(event),
    });

    emitters[0]?.({ type: 'text-delta', delta: { text: '已收到的完整字段' } });
    emitters[0]?.({ type: 'done', result: { rawText: '解析失败但有内容' } });

    expect(recoverPartial).toHaveBeenCalledWith({
      rawText: '已收到的完整字段',
    });
    expect(events).toEqual([
      { type: 'text-delta', delta: { text: '已收到的完整字段' } },
      expect.objectContaining({
        type: 'error',
        error: expect.objectContaining({ aiTaskPhase: 'task_interpret' }),
        outcome: expect.objectContaining({
          status: 'partial',
          terminalReason: 'task_error',
          result: { text: '已收到的完整字段' },
        }),
      }),
    ]);
  });
});
