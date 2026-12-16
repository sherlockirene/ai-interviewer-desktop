import { describe, expect, it, vi } from 'vitest';

import type { AiProviderTransportResult } from 'lib/ai/types';
import type { AiTaskDebugRecord } from 'lib/debug/aiTaskDebug';
import type { AiTaskDeliveredOutcome } from '../aiTaskOutcome';
import type { AiTaskBusinessDelivery } from '../aiTaskBusinessDelivery';
import type {
  AiTaskDebugDescriptor,
  AiTaskDebugWriter,
} from '../aiTaskDebugDelivery';
import {
  AiTaskDeliveryExecutor,
} from '../aiTaskDeliveryExecutor';
import type { AiTaskDeliveryExecutionPort } from '../aiTaskDeliveryTypes';

type TestResult = {
  /** 测试任务的领域结果，不绑定任何具体业务字段。 */
  value: string;
};

const createCompleteOutcome = (): AiTaskDeliveredOutcome<TestResult> => ({
  status: 'complete',
  result: { value: '有效结果' },
  terminalReason: 'completed',
});

const createExecutionPort = (input: {
  /** 测试用的统一任务终态。 */
  outcome?: AiTaskDeliveredOutcome<TestResult>;
  /** 测试用的公共生命周期回调。 */
  lifecycle?: {
    scopeKey: string;
    requestId: number;
    commitVersion: number;
    discardReason: () => undefined;
    canReceiveStreamEvent: () => boolean;
    canDeliverTerminal: () => boolean;
    canCommit: () => boolean;
    acceptTerminal: () => boolean;
    acceptCommit: () => boolean;
  };
}): AiTaskDeliveryExecutionPort => ({
  executeWaitTask: vi.fn(async (request: {
    /** 中文：测试用的公共生命周期观察回调。 */
    onLifecycle?: (lifecycle: unknown) => void;
  }) => {
    request.onLifecycle?.(input.lifecycle as never);
    return input.outcome ?? createCompleteOutcome();
  }) as unknown as AiTaskDeliveryExecutionPort['executeWaitTask'],
});

const createDebugDescriptor = (
  writer: AiTaskDebugWriter
): AiTaskDebugDescriptor<TestResult> => ({
  taskType: 'review-plan-generation',
  rawInput: () => '任务输入',
  rawResult: () =>
    ({
      rawText: '{"value":"有效结果"}',
      provider: { id: 'dashscope', displayName: '阿里云 DashScope' },
      model: 'qwen-plus',
    }) as AiProviderTransportResult,
  write: writer,
});

/** 中文：测试请求带有真实任务作用域，确保 Delivery 可以发布统一终态。 */
const createTaskRequest = (requestId: number) =>
  ({
    spec: { taskType: 'review-plan-generation' },
    requestId,
    presentationTarget: 'plan',
  }) as never;

describe('aiTaskDebugDelivery', () => {
  it('成功 Handler 的 Debug 在唯一业务提交之后写入一次', async () => {
    const writer = vi.fn<AiTaskDebugWriter>(async (_record: AiTaskDebugRecord) =>
      undefined
    );
    const executor = new AiTaskDeliveryExecutor(
      createExecutionPort({
        outcome: {
          status: 'complete',
          result: { value: '内部结果' },
          terminalReason: 'completed',
        },
        lifecycle: {
          scopeKey: 'debug-scope',
          requestId: 1,
          commitVersion: 100,
          discardReason: () => undefined,
          canReceiveStreamEvent: () => true,
          canDeliverTerminal: () => true,
          canCommit: () => true,
          acceptTerminal: () => true,
          acceptCommit: () => true,
        },
      })
    );

    await executor.executeWaitTask({
      request: createTaskRequest(1),
      debug: createDebugDescriptor(writer),
      handler: {
        handle: async (delivery: AiTaskBusinessDelivery<TestResult>) => {
          await delivery.complete({ persist: async () => true });
          return delivery.outcome.status === 'failed'
            ? undefined
            : delivery.outcome.result.value;
        },
      },
    });

    expect(writer).toHaveBeenCalledOnce();
    expect(writer.mock.calls[0]?.[0]).toMatchObject({
      rawInput: '任务输入',
      rawOutput: '{"value":"有效结果"}',
      delivery: { displayed: true, persisted: true },
      lifecycle: 'completed',
    });
  });

  it('任务可以只投影交给业务层的 Debug 结果，不把内部字段泄露到公共记录', async () => {
    const writer = vi.fn<AiTaskDebugWriter>(async () => undefined);
    const executor = new AiTaskDeliveryExecutor(
      createExecutionPort({
        lifecycle: {
          scopeKey: 'debug-projection-scope',
          requestId: 3,
          commitVersion: 300,
          discardReason: () => undefined,
          canReceiveStreamEvent: () => true,
          canDeliverTerminal: () => true,
          canCommit: () => true,
          acceptTerminal: () => true,
          acceptCommit: () => true,
        },
      })
    );

    await executor.executeWaitTask({
      request: createTaskRequest(3),
      debug: {
        ...createDebugDescriptor(writer),
        /** 中文：Debug 只记录业务可见结果，内部质量字段由公共层单独记录。 */
        result: ({ outcome }) =>
          outcome.status === 'failed' || outcome.status === 'discarded'
            ? undefined
            : { value: '业务结果' },
      },
      handler: {
        handle: async delivery => {
          await delivery.complete({ persist: async () => true });
        },
      },
    });

    expect(writer.mock.calls[0]?.[0]).toMatchObject({
      interpretation: { parsedResult: { value: '业务结果' } },
    });
  });

  it('Handler 异常仍在交付结束后写入一次失败 Debug', async () => {
    const writer = vi.fn<AiTaskDebugWriter>(async () => undefined);
    const executor = new AiTaskDeliveryExecutor(createExecutionPort({}));
    const handlerError = new Error('业务处理失败');

    await expect(
      executor.executeWaitTask({
        request: createTaskRequest(4),
        debug: createDebugDescriptor(writer),
        handler: {
          handle: async () => {
            throw handlerError;
          },
        },
      })
    ).rejects.toBe(handlerError);

    expect(writer).toHaveBeenCalledOnce();
    expect(writer.mock.calls[0]?.[0]).toMatchObject({
      error: { message: '业务处理失败' },
      delivery: { displayed: false, persisted: false },
    });
  });

  it('Provider 已完成但业务提交失败时，Debug 区分请求完成和持久化失败', async () => {
    const writer = vi.fn<AiTaskDebugWriter>(async () => undefined);
    const executor = new AiTaskDeliveryExecutor(
      createExecutionPort({
        outcome: createCompleteOutcome(),
        lifecycle: {
          scopeKey: 'persistence-failure-scope',
          requestId: 4,
          commitVersion: 400,
          discardReason: () => undefined,
          canReceiveStreamEvent: () => true,
          canDeliverTerminal: () => true,
          canCommit: () => true,
          acceptTerminal: () => true,
          acceptCommit: () => true,
        },
      })
    );
    const persistenceError = new Error('保存失败');

    await expect(
      executor.executeWaitTask({
        request: {
          spec: { taskType: 'review-plan-diagnosis' },
          requestId: 4,
          presentationTarget: 'plan',
        } as never,
        debug: {
          ...createDebugDescriptor(writer),
          rawResult: () => ({
            rawText: '{"value":"有效结果"}',
            provider: { id: 'dashscope', displayName: '阿里云 DashScope' },
            model: 'qwen-plus',
            completion: { state: 'completed', finishReason: 'stop' },
          }),
        },
        handler: {
          handle: async delivery => {
            await delivery.complete({
              persist: async () => {
                throw persistenceError;
              },
            });
          },
        },
      })
    ).resolves.toBeUndefined();

    expect(writer.mock.calls[0]?.[0]).toMatchObject({
      requestDiagnostics: {
        outcome: 'completed',
        providerCompleted: true,
      },
      delivery: {
        displayed: false,
        persisted: false,
        errorPhase: 'persistence',
      },
      error: {
        message: '保存失败',
        aiTaskDeliveryPhase: 'persistence',
      },
    });
  });

  it('discarded 不进入 Handler，但仍写入一次 discarded Debug', async () => {
    const writer = vi.fn<AiTaskDebugWriter>(async () => undefined);
    const handler = vi.fn();
    const discardedOutcome = {
      status: 'discarded' as const,
      reason: 'superseded' as const,
      scopeKey: 'debug-scope',
      requestId: 2,
    };
    const execution = {
      executeWaitTask: vi.fn(async () => discardedOutcome),
    } as unknown as AiTaskDeliveryExecutionPort;

    await expect(
      new AiTaskDeliveryExecutor(execution).executeWaitTask({
        request: {} as never,
        debug: createDebugDescriptor(writer),
        handler: { handle: handler },
        onDiscarded: vi.fn(),
      })
    ).resolves.toBeUndefined();

    expect(handler).not.toHaveBeenCalled();
    expect(writer).toHaveBeenCalledOnce();
    expect(writer.mock.calls[0]?.[0]).toMatchObject({
      lifecycle: 'discarded',
      delivery: { displayed: false, persisted: false },
    });
  });
});
