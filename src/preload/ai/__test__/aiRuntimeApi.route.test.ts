import { describe, expect, it, vi } from 'vitest';

import type {
  AiProviderTransportResult,
  AiTaskStreamEvent,
  AiTextTaskInput,
} from 'lib/ai/types';
import { createAiRuntimeApi } from '../aiRuntimeApi';

const createApi = (input: {
  /** 中文：测试用的设置层路由解析结果。 */
  route: unknown;
  /** 中文：替身执行器，用于确认执行层收到的是已解析路由。 */
  generate: ReturnType<typeof vi.fn>;
  /** 中文：单条 Embedding 替身，用于验证请求级取消信号。 */
  generateEmbedding?: ReturnType<typeof vi.fn>;
  /** 中文：批量 Embedding 替身，用于验证请求级取消信号。 */
  generateEmbeddings?: ReturnType<typeof vi.fn>;
  /** 中文：设置层解析器，不应被执行核心自行替代。 */
  resolveTaskSelection: ReturnType<typeof vi.fn>;
}) =>
  createAiRuntimeApi({
    generateAiTaskInternal: input.generate,
    generateEmbeddingInternal: input.generateEmbedding ?? vi.fn(),
    generateEmbeddingsInternal: input.generateEmbeddings ?? vi.fn(),
    requestState: { requestsByScope: {}, latestScopeKey: null },
    getUsageSettlementState: () => ({
      pendingCount: 0,
      reconcilePendingCount: 0,
      dueCount: 0,
    }),
    getUsageCancelState: () => ({
      pendingCount: 0,
      reconcilePendingCount: 0,
      dueCount: 0,
    }),
    getEgressReportState: () => ({
      pendingCount: 0,
      reconcilePendingCount: 0,
      dueCount: 0,
    }),
    onUsageSettlementStateChange: () => () => undefined,
    onUsageCancelStateChange: () => () => undefined,
    onEgressReportStateChange: () => () => undefined,
    getTokenTelemetryState: () => null,
    onTokenTelemetryStateChange: () => () => undefined,
    resolveTaskSelection: input.resolveTaskSelection,
  } as never);

const createDeferred = <T,>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(complete => {
    resolve = complete;
  });
  return { promise, resolve };
};

const cancelEmbedding = (api: ReturnType<typeof createApi>) =>
  api.cancelEmbedding;

const createInput = (): AiTextTaskInput => ({
  question: '测试问题',
  requestMeta: {
    /** 中文：用来验证任务类型只参与设置层路由解析，不进入执行分支。 */
    taskType: 'interview-answer',
  },
});

const createResult = (): AiProviderTransportResult => ({
  requestContext: {
    requestKey: 'request-1',
    providerId: 'openai',
    source: 'byok',
  },
  rawText: '完成',
});

describe('createAiRuntimeApi - settings/execution boundary', () => {
  it('resolves the route before wait execution and passes it unchanged', async () => {
    const route = { providerId: 'openai', source: 'byok' };
    const resolveTaskSelection = vi.fn().mockResolvedValue(route);
    const generate = vi.fn().mockResolvedValue(createResult());
    const api = createApi({ route, generate, resolveTaskSelection });
    const input = createInput();

    await api.executeAiTask(input);

    expect(resolveTaskSelection).toHaveBeenCalledWith({
      taskType: 'interview-answer',
    });
    expect(generate).toHaveBeenCalledWith(
      input,
      expect.objectContaining({ mode: 'wait', selection: expect.any(Promise) })
    );
    expect(
      await (generate.mock.calls[0]?.[1] as { selection: Promise<unknown> })
        .selection
    ).toBe(route);
  });

  it('resolves the same route before stream execution and passes it unchanged', async () => {
    const route = { providerId: 'ollama', source: 'byok' };
    const resolveTaskSelection = vi.fn().mockResolvedValue(route);
    const generate = vi.fn().mockResolvedValue(createResult());
    const api = createApi({ route, generate, resolveTaskSelection });
    const events: AiTaskStreamEvent[] = [];

    api.streamAiTask(createInput(), event => events.push(event));
    await new Promise(resolve => setTimeout(resolve, 0));

    expect(resolveTaskSelection).toHaveBeenCalledWith({
      taskType: 'interview-answer',
    });
    expect(generate).toHaveBeenCalledOnce();
    expect(generate.mock.calls[0]?.[1]).toEqual(
      expect.objectContaining({
        mode: 'stream',
        selection: expect.any(Promise),
      })
    );
    expect(
      await (generate.mock.calls[0]?.[1] as { selection: Promise<unknown> })
        .selection
    ).toBe(route);
    expect(events.at(-1)?.type).toBe('done');
  });

  it('cancels keyed single and batch Embedding requests independently', async () => {
    const singleResult = createDeferred<unknown>();
    const batchResult = createDeferred<unknown>();
    const generateEmbedding = vi.fn(
      (_input: unknown, _signal?: AbortSignal) => singleResult.promise
    );
    const generateEmbeddings = vi.fn(
      (_input: unknown, _signal?: AbortSignal) => batchResult.promise
    );
    const api = createApi({
      route: {},
      generate: vi.fn(),
      generateEmbedding,
      generateEmbeddings,
      resolveTaskSelection: vi.fn(),
    });
    const cancelTextTask = vi.spyOn(api, 'cancelAiTask');
    const cancelByKey = cancelEmbedding(api);
    const singleInput = {
      route: {} as never,
      text: '单条 Embedding',
      requestKey: 'embedding-single',
    };
    const batchInput = {
      route: {} as never,
      text: ['批量 Embedding 一', '批量 Embedding 二'],
      requestKey: 'embedding-batch',
    };

    const singlePending = api.generateEmbedding(singleInput as never);
    const batchPending = api.generateEmbeddings(batchInput as never);

    expect(generateEmbedding.mock.calls[0]?.[0]).toEqual(singleInput);
    expect(generateEmbeddings.mock.calls[0]?.[0]).toEqual(batchInput);
    expect(await cancelByKey('embedding-single')).toBe(true);
    expect(await cancelByKey('embedding-batch')).toBe(true);
    expect(await cancelByKey('missing-embedding')).toBe(false);

    const singleSignal = generateEmbedding.mock.calls[0]?.[1] as
      | AbortSignal
      | undefined;
    const batchSignal = generateEmbeddings.mock.calls[0]?.[1] as
      | AbortSignal
      | undefined;
    expect(singleSignal).toBeInstanceOf(AbortSignal);
    expect(batchSignal).toBeInstanceOf(AbortSignal);
    expect(singleSignal?.aborted).toBe(true);
    expect(batchSignal?.aborted).toBe(true);
    expect(cancelTextTask).not.toHaveBeenCalled();

    singleResult.resolve({ embedding: [0.1] });
    batchResult.resolve({ embeddings: [[0.2]] });
    await expect(singlePending).resolves.toEqual({ embedding: [0.1] });
    await expect(batchPending).resolves.toEqual({ embeddings: [[0.2]] });
    expect(await cancelByKey('embedding-single')).toBe(false);
    expect(await cancelByKey('embedding-batch')).toBe(false);
  });

  it('preserves the legacy Embedding call shape when requestKey is omitted', async () => {
    const generateEmbedding = vi.fn().mockResolvedValue({ embedding: [] });
    const generateEmbeddings = vi
      .fn()
      .mockResolvedValue({ embeddings: [] });
    const api = createApi({
      route: {},
      generate: vi.fn(),
      generateEmbedding,
      generateEmbeddings,
      resolveTaskSelection: vi.fn(),
    });
    const singleInput = { route: {} as never, text: 'legacy single' };
    const batchInput = {
      route: {} as never,
      text: ['legacy batch'],
    };

    await api.generateEmbedding(singleInput as never);
    await api.generateEmbeddings(batchInput as never);

    expect(generateEmbedding.mock.calls[0]).toEqual([singleInput]);
    expect(generateEmbeddings.mock.calls[0]).toEqual([batchInput]);
  });
});
