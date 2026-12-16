// AI 任务结果交付边界的失败测试。

import { describe, expect, it, vi } from 'vitest';
import type { TaskResultQuality } from 'lib/ai/resultQuality/taskResultQuality';
import type {
  AiProviderTransportResult,
  AiQuestionInput,
  AiTaskStreamSession,
} from 'lib/ai/types';
import type { AiTaskSpec } from 'lib/ai/taskSpecs/AiTaskSpec';
import type { AiRequestDeps } from '../aiRequestFlowTypes';
import {
  createAiTaskDeliveryContext,
  createAiTaskOutcome,
  type AiTaskOutcome,
} from '../aiTaskOutcome';
import { createAiTaskLifecycle } from '../aiTaskLifecycle';
import {
  createAiTaskBusinessDelivery,
  readAiTaskBusinessResult,
} from '../aiTaskBusinessDelivery';
import { executeAiTaskWithOutcome } from '../executeAiTask';
import { streamAiTaskWithDeps } from '../aiTaskStreamExecution';

type TestTaskInput = { question: string };
type TestTaskResult = { text: string };

const quality: TaskResultQuality = {
  contractVersion: 'test-v1',
  state: 'partial',
  corePercentage: 50,
  groups: [],
  acceptedPaths: ['text'],
  extensionPaths: [],
};

const createSpec = (
  resolve: AiTaskSpec<
    TestTaskInput,
    TestTaskInput,
    AiProviderTransportResult,
    TestTaskResult
  >['resultContract']['resolve']
): AiTaskSpec<
  TestTaskInput,
  TestTaskInput,
  AiProviderTransportResult,
  TestTaskResult
> => ({
  taskType: 'interview-answer',
  composeRequest: input => input,
  resultContract: { resolve },
});

describe('AiTaskOutcome', () => {
  it('业务结果边界透传 partial 元数据并把 failed 交回错误语义', async () => {
    /** 测试用的部分结果终态，确认 Handler 不会把状态降级成裸对象。 */
    const partialOutcome: AiTaskOutcome<TestTaskResult> = {
      status: 'partial',
      result: { text: '已有内容' },
      terminalReason: 'cancelled',
      quality,
    };
    const failure = new Error('没有可交付结果');

    const partialDelivery = createAiTaskBusinessDelivery({
      outcome: partialOutcome,
      context: createAiTaskDeliveryContext(),
    });
    expect(readAiTaskBusinessResult(partialDelivery)).toEqual(
      partialOutcome.result
    );
    const failedDelivery = createAiTaskBusinessDelivery({
      outcome: { status: 'failed', error: failure },
      context: createAiTaskDeliveryContext(),
    });
    expect(() => readAiTaskBusinessResult(failedDelivery)).toThrow(failure);
  });

  it('保留 Resolution 的状态、质量和诊断，形成唯一 Outcome', () => {
    const diagnostics = { acceptedPaths: ['text'] };
    const cause = { code: 'timeout' };
    const outcome = createAiTaskOutcome({
      resolution: {
        result: { text: '已有内容' },
        state: 'partial',
        quality,
        diagnostics,
      },
      terminalReason: 'timeout',
      cause,
    });
    expect(outcome).toEqual({
      status: 'partial',
      result: { text: '已有内容' },
      terminalReason: 'timeout',
      quality,
      diagnostics,
      cause,
    });
  });

  it('业务交付对象保留与请求生命周期绑定的提交身份', async () => {
    const outcome: AiTaskOutcome<TestTaskResult> = {
      status: 'complete',
      result: { text: '已处理' },
      terminalReason: 'completed',
    };
    const lifecycle = {
      scopeKey: 'delivery-scope',
      requestId: 9,
      commitVersion: 90,
      discardReason: () => undefined,
      canReceiveStreamEvent: () => true,
      canDeliverTerminal: () => true,
      canCommit: vi.fn(() => true),
      acceptTerminal: () => true,
      acceptDiscardedTerminal: () => false,
      acceptCommit: vi.fn(() => true),
      release: vi.fn(),
    };
    const delivery = createAiTaskBusinessDelivery({
      outcome,
      context: createAiTaskDeliveryContext(lifecycle),
      presentationScope: {
        taskType: 'interview-answer',
        target: 'answer',
        requestId: 'delivery-scope-9',
      },
    });

    expect(delivery.commitContext).toEqual({
      scopeKey: 'delivery-scope',
      requestVersion: 90,
    });
    await expect(
      delivery.complete({ persist: async () => true })
    ).resolves.toMatchObject({
      status: 'completed',
      persistence: 'succeeded',
    });
    expect(lifecycle.acceptCommit).toHaveBeenCalledOnce();
    expect(lifecycle.release).toHaveBeenCalledOnce();
  });

  it('提交版本不复用重启后会重置的业务 requestId', () => {
    const nowSpy = vi
      .spyOn(Date, 'now')
      .mockReturnValue(1_750_000_000_000);
    try {
      const lifecycle = createAiTaskLifecycle({
        taskType: 'review-plan-generation',
        requestId: 1,
        scopeKey: 'commit-version-restart-scope',
        cancelPolicy: 'supersede',
      });
      const context = createAiTaskDeliveryContext(lifecycle);

      expect(context.commitContext?.requestVersion).toBeGreaterThan(1_000_000);
      expect(context.commitContext?.requestVersion).not.toBe(
        lifecycle.requestId
      );
    } finally {
      nowSpy.mockRestore();
    }
  });

  it('没有生命周期时仍提供兼容的无条件提交上下文', async () => {
    const context = createAiTaskDeliveryContext();

    expect(context.lifecycle).toBeUndefined();
    expect(context.canCommit()).toBe(true);
    expect(context.acceptCommit()).toBe(true);
  });

  it('公共提交上下文只在业务持久化完成后执行一次收口回调', async () => {
    const context = createAiTaskDeliveryContext();
    const afterCommit = vi.fn();

    context.registerAfterCommit(afterCommit);
    expect(afterCommit).not.toHaveBeenCalled();

    await expect(context.completeCommit()).resolves.toBe(true);
    expect(afterCommit).toHaveBeenCalledWith({ committed: true });

    await expect(context.completeCommit()).resolves.toBe(false);
    expect(afterCommit).toHaveBeenCalledTimes(1);
  });

  it('公共提交上下文能明确报告请求失效而不把它当作已提交', async () => {
    const context = createAiTaskDeliveryContext();
    const afterCommit = vi.fn();

    context.registerAfterCommit(afterCommit);
    await expect(context.completeCommit(false)).resolves.toBe(false);

    expect(afterCommit).toHaveBeenCalledWith({ committed: false });
  });

  it('公共受保护提交在持久化过程中失效时返回未提交', async () => {
    let active = true;
    const lifecycle = {
      scopeKey: 'commit-scope',
      requestId: 11,
      commitVersion: 110,
      discardReason: () => undefined,
      canReceiveStreamEvent: () => true,
      canDeliverTerminal: () => true,
      canCommit: vi.fn(() => active),
      acceptTerminal: () => true,
      acceptDiscardedTerminal: () => false,
      acceptCommit: vi.fn(() => active),
    };
    const persist = vi.fn(async () => {
      active = false;
      return true;
    });
    const context = createAiTaskDeliveryContext(lifecycle);

    await expect(context.runGuardedCommit(persist)).resolves.toBe(false);
    expect(persist).toHaveBeenCalledOnce();
    expect(context.canCommit()).toBe(false);
  });

  it('公共受保护提交在开始前失效时不会执行业务写入', async () => {
    const persist = vi.fn(async () => true);
    const lifecycle = {
      scopeKey: 'inactive-commit-scope',
      requestId: 12,
      commitVersion: 120,
      discardReason: () => undefined,
      canReceiveStreamEvent: () => false,
      canDeliverTerminal: () => false,
      canCommit: () => false,
      acceptTerminal: () => false,
      acceptDiscardedTerminal: () => false,
      acceptCommit: vi.fn(() => true),
    };
    const context = createAiTaskDeliveryContext(lifecycle);

    await expect(context.runGuardedCommit(persist)).resolves.toBe(false);

    expect(persist).not.toHaveBeenCalled();
    expect(lifecycle.acceptCommit).not.toHaveBeenCalled();
  });

  it('等待型公共执行器交付完整 Resolution，而不是裸业务结果', async () => {
    const rawResult: AiProviderTransportResult = { rawText: '原始内容' };
    const outcome = await executeAiTaskWithOutcome({
      spec: createSpec(() => ({
        result: { text: '有效内容' },
        state: 'partial',
        quality,
        diagnostics: { source: 'contract' },
      })),
      input: { question: '问题' },
      execute: async () => rawResult,
    });

    expect(outcome).toEqual({
      status: 'partial',
      result: { text: '有效内容' },
      terminalReason: 'completed',
      quality,
      diagnostics: { source: 'contract' },
      requestContext: {
        taskType: 'interview-answer',
      },
    });
  });

  it('传输中止时最多恢复一次，并保留取消原因', async () => {
    const transportError = {
      code: 'cancelled',
      reason: 'cancelled',
      cancelReason: 'user_interrupt' as const,
      streamDebug: {
        accumulatedContent: '中止前内容',
        reasoning: '中止前思考',
      },
    };
    const recoverPartial = vi.fn(() => ({
      result: { text: '中止前内容' },
      state: 'partial' as const,
      quality,
    }));

    const outcome = await executeAiTaskWithOutcome({
      spec: {
        ...createSpec(() => ({
          result: { text: '不会使用' },
          state: 'complete',
        })),
        resultContract: {
          resolve: () => ({
            result: { text: '不会使用' },
            state: 'complete' as const,
          }),
          recoverPartial,
        },
      },
      input: { question: '问题' },
      execute: async () => Promise.reject(transportError),
    });

    expect(recoverPartial).toHaveBeenCalledTimes(1);
    expect(recoverPartial).toHaveBeenCalledWith({
      rawText: '中止前内容',
      reasoning: '中止前思考',
    });
    expect(outcome).toMatchObject({
      status: 'partial',
      result: { text: '中止前内容' },
      terminalReason: 'cancelled',
      cause: transportError,
    });
  });

  it('公共 Outcome 入口保留恢复结果与原始终止原因', async () => {
    const transportError = {
      code: 'cancelled',
      reason: 'cancelled',
      cancelReason: 'user_interrupt' as const,
      streamDebug: { accumulatedContent: '中止前内容' },
    };

    const outcome = await executeAiTaskWithOutcome({
      spec: {
        ...createSpec(() => ({
          result: { text: '不会使用' },
          state: 'complete',
        })),
        resultContract: {
          resolve: () => ({
            result: { text: '不会使用' },
            state: 'complete' as const,
          }),
          recoverPartial: () => ({
            result: { text: '中止前内容' },
            state: 'partial' as const,
          }),
        },
      },
      input: { question: '问题' },
      execute: async () => Promise.reject(transportError),
    });

    expect(outcome).toMatchObject({
      status: 'partial',
      result: { text: '中止前内容' },
      terminalReason: 'cancelled',
      cause: transportError,
    });
  });

  it('没有可恢复内容时交付 failed，而不是伪造空结果', async () => {
    const transportError = { code: 'network_error', message: '网络失败' };

    const outcome = await executeAiTaskWithOutcome({
      spec: createSpec(() => ({
        result: { text: '不会使用' },
        state: 'complete',
      })),
      input: { question: '问题' },
      execute: async () => Promise.reject(transportError),
    });

    expect(outcome).toMatchObject({
      status: 'failed',
      error: {
        code: 'network_error',
        message: '网络失败',
        aiTaskPhase: 'provider_transport',
      },
    });
  });

  it('流式完成与等待型任务交付相同的完整 Outcome 结构', () => {
    const onStreamEvent = vi.fn();
    const rawResult: AiProviderTransportResult = { rawText: '流式原文' };
    const session: AiTaskStreamSession = {
      cancelMode: 'hard',
      cancel: vi.fn(),
      unsubscribe: vi.fn(),
    };
    const deps = {
      aiFacade: {
        streamAiTask: vi.fn((_input: unknown, emit) => {
          emit({ type: 'done', result: rawResult });
          return session;
        }),
      },
      getAiRequestTimeoutMs: () => 1000,
    } as unknown as AiRequestDeps;
    const spec: AiTaskSpec<
      TestTaskInput,
      AiQuestionInput,
      AiProviderTransportResult,
      TestTaskResult
    > = {
      taskType: 'interview-answer',
      composeRequest: input => input,
      resultContract: {
        resolve: () => ({
          result: { text: '流式有效内容' },
          state: 'complete',
          quality,
          diagnostics: { source: 'stream' },
        }),
      },
    };

    streamAiTaskWithDeps({
      deps,
      spec,
      input: { question: '问题' },
      onStreamEvent,
    });

    expect(onStreamEvent).toHaveBeenCalledWith({
      type: 'done',
      result: { text: '流式有效内容' },
      outcome: {
        status: 'complete',
        result: { text: '流式有效内容' },
        terminalReason: 'completed',
        quality,
        diagnostics: { source: 'stream' },
        requestContext: expect.objectContaining({
          taskType: 'interview-answer',
        }),
      },
    });
  });
});
