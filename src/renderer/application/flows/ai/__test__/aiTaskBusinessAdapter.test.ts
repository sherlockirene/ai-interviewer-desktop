import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { AiProviderTransportResult, AiQuestionInput } from 'lib/ai/types';
import type { AiTaskSpec } from 'lib/ai/taskSpecs/AiTaskSpec';
import type { AiTokenTelemetryUpdate } from 'preload/ai/request/aiTokenTelemetryStore';
import type { AiTaskBusinessDelivery } from '../aiTaskBusinessDelivery';
import type { AiTaskInputPreparationRequest } from '../aiRequestExecution';
import type { AiTaskStreamExecutionSession } from '../aiTaskStreamExecution';
import type { AiTaskBusinessAdapterFactoryInput } from '../aiTaskBusinessAdapter';
import { AiTaskDeliveryExecutor } from '../aiTaskDeliveryExecutor';
import type { AiTaskDeliveryExecutionPort } from '../aiTaskDeliveryTypes';
import { createAiTaskBusinessAdapter } from '../aiTaskBusinessAdapter';

const resolvePolicy = vi.hoisted(() => vi.fn());
/** 中文：测试运行时注入的纯策略解析器，验证适配器不再直接读取设置。 */
const resolveInjectedPolicy = vi.hoisted(() => vi.fn());

type TestInput = {
  /** 测试任务的领域输入。 */
  text: string;
};

type TestResult = {
  /** 测试任务的领域结果。 */
  text: string;
};

const createSpec = (): AiTaskSpec<
  TestInput,
  AiQuestionInput,
  AiProviderTransportResult,
  TestResult
> => ({
  taskType: 'review-plan-generation',
  promptContractVersion: 'test-v1',
  composeRequest: input => ({
    question: input.text,
    requestMeta: { taskType: 'review-plan-generation' },
  }),
  resultContract: {
    resolve: result => ({
      state: 'complete',
      result: { text: result.rawText },
    }),
  },
});

const createTelemetryUpdate = (): AiTokenTelemetryUpdate => ({
  requestKey: 'request-1',
  scopeKey: 'scope-1',
  groupId: 'group-1',
  taskType: 'review-plan-generation',
  lifecycle: 'completed',
  snapshot: {
    estimatedInputTokens: 10,
    estimatedOutputTokens: 20,
    actualInputTokens: 10,
    actualOutputTokens: 5,
    source: 'provider_usage',
  },
});

const createWaitExecution = (update: AiTokenTelemetryUpdate) => {
  const execution: AiTaskDeliveryExecutionPort = {
    executeWaitTask: vi.fn(async request => {
      request.onLifecycle?.({
        scopeKey: 'scope-1',
        requestId: 1,
        commitVersion: 1,
        discardReason: () => undefined,
        canReceiveStreamEvent: () => true,
        canDeliverTerminal: () => true,
        canCommit: () => true,
        acceptTerminal: () => true,
        acceptCommit: () => true,
      });
      request.onPreparedInput?.({ question: '发送给 Provider 的文本' });
      request.onRawResult?.({ rawText: '{"text":"完成"}' });
      request.onTokenTelemetryChange?.(update);
      return {
        status: 'complete',
        result: { text: '完成' },
        terminalReason: 'completed',
      } as never;
    }),
  };
  return execution;
};

describe('AiTaskBusinessAdapter', () => {
  it('把准备前冻结的选择与预算一起交给唯一执行入口', async () => {
    const selectionSnapshot = {
      binding: {
        bindingId: 'frozen',
        domain: 'ai' as const,
        providerId: 'ollama',
        serviceId: 'llm',
        source: 'byok' as const,
        modelId: 'old-model',
        validation: 'valid' as const,
      },
    };
    const execution = createWaitExecution(createTelemetryUpdate());
    const adapter = createAiTaskBusinessAdapter({
      prepareTaskInput: async <TTaskInput>() => ({}) as TTaskInput,
      createDeliveryExecutor: () => new AiTaskDeliveryExecutor(execution),
      resolveTaskExecutionPolicy: () => ({
        selectionSnapshot,
        resourcePolicy: { maxOutputTokens: 1000 },
        diagnostics: {
          source: 'automatic',
          modelCapabilityKnown: false,
          clamped: false,
          runtimeContextWindowConfigurable: false,
        },
      }),
    } as unknown as AiTaskBusinessAdapterFactoryInput);
    await adapter.executeWaitTaskWithDelivery({
      input: { text: '问题' },
      spec: createSpec(),
    });
    expect(execution.executeWaitTask).toHaveBeenCalledWith(
      expect.objectContaining({
        selectionSnapshot,
        resourcePolicy: { maxOutputTokens: 1000 },
      })
    );
  });
  beforeEach(() => {
    resolvePolicy.mockReset();
    resolveInjectedPolicy.mockReset();
  });

  it('使用运行时注入的策略解析器，不直接调用设置解析旁路', async () => {
    resolvePolicy.mockReset().mockImplementation(() => {
      throw new Error('不应调用旧的设置解析器');
    });
    resolveInjectedPolicy.mockReset().mockReturnValue({
      resourcePolicy: { latencyClass: 'background', inputBudgetTokens: 100 },
      diagnostics: {
        source: 'automatic',
        modelCapabilityKnown: true,
        clamped: false,
        runtimeContextWindowConfigurable: true,
      },
    });
    const execution = createWaitExecution(createTelemetryUpdate());
    const adapter = createAiTaskBusinessAdapter({
      prepareTaskInput: async <TTaskInput>() => ({}) as TTaskInput,
      createDeliveryExecutor: () => new AiTaskDeliveryExecutor(execution),
      /** 中文：由运行时组合层提供策略，业务适配器只消费解析结果。 */
      resolveTaskExecutionPolicy: resolveInjectedPolicy,
    } as unknown as AiTaskBusinessAdapterFactoryInput);

    await expect(
      adapter.executeWaitTaskWithDelivery({
        spec: createSpec(),
        input: { text: '业务输入' },
        presentationTarget: 'plan',
        taskResourcePolicy: { latencyClass: 'background' },
      })
    ).resolves.toMatchObject({
      outcome: { result: { text: '完成' } },
    });

    expect(resolveInjectedPolicy).toHaveBeenCalledWith({
      taskType: 'review-plan-generation',
      taskResourcePolicy: { latencyClass: 'background' },
    });
    expect(resolvePolicy).not.toHaveBeenCalled();
  });

  it('输入准备沿用适配器默认作用域并允许请求覆盖卡片和分组', async () => {
    const prepareTaskInput = vi.fn().mockResolvedValue({ text: '准备完成' });
    const adapter = createAiTaskBusinessAdapter({
      prepareTaskInput:
        prepareTaskInput as unknown as AiTaskBusinessAdapterFactoryInput['prepareTaskInput'],
      scope: {
        sessionId: 'session-default',
        cardId: 'card-default',
        groupId: 'group-default',
      },
      createDeliveryExecutor: () =>
        new AiTaskDeliveryExecutor({} as AiTaskDeliveryExecutionPort),
      resolveTaskExecutionPolicy: resolvePolicy,
    });

    const request: AiTaskInputPreparationRequest<TestInput> = {
      prepareInput: async () => ({ text: '业务输入' }),
      requestId: 7,
      cardId: 'card-request',
    };

    await expect(adapter.prepareTaskInput(request)).resolves.toEqual({
      text: '准备完成',
    });
    expect(prepareTaskInput).toHaveBeenCalledWith(
      {
        sessionId: 'session-default',
        cardId: 'card-request',
        groupId: 'group-default',
      },
      expect.objectContaining({
        requestId: 7,
        cardId: 'card-request',
        groupId: 'group-default',
      })
    );
  });

  it('等待型任务统一解析策略、采集公共诊断并把最终 Token 快照交给业务', async () => {
    const update = createTelemetryUpdate();
    resolvePolicy.mockReturnValue({
      resourcePolicy: { latencyClass: 'background', inputBudgetTokens: 100 },
      diagnostics: {
        source: 'automatic',
        modelCapabilityKnown: true,
        clamped: false,
        runtimeContextWindowConfigurable: true,
      },
    });
    const execution = createWaitExecution(update);
    const debugWriter = vi.fn(async () => undefined);
    const adapter = createAiTaskBusinessAdapter({
      prepareTaskInput: async <TTaskInput>() => ({}) as TTaskInput,
      createDeliveryExecutor: () => new AiTaskDeliveryExecutor(execution),
      resolveTaskExecutionPolicy: resolvePolicy,
    });
    const received: AiTaskBusinessDelivery<TestResult>[] = [];

    await adapter.executeWaitTask({
      spec: createSpec(),
      input: { text: '业务输入' },
      presentationTarget: 'plan',
      taskResourcePolicy: { latencyClass: 'background' },
      debug: { rawInput: () => '业务原始输入', write: debugWriter },
      handler: {
        handle: async delivery => {
          received.push(delivery);
          expect(delivery.telemetry).toMatchObject({
            requestKey: 'request-1',
            snapshot: update.snapshot,
          });
          await delivery.complete({ persist: async () => true });
        },
      },
    });

    expect(resolvePolicy).toHaveBeenCalledOnce();
    expect(resolvePolicy).toHaveBeenCalledWith({
      taskType: 'review-plan-generation',
      taskResourcePolicy: { latencyClass: 'background' },
    });
    expect(received).toHaveLength(1);
    expect(debugWriter).toHaveBeenCalledOnce();
    expect(debugWriter).toHaveBeenCalledWith(
      expect.objectContaining({
        telemetry: {
          input: 10,
          output: 5,
          source: 'telemetry_fallback',
        },
      })
    );
  });

  it('流式任务沿用同一公共接线，并把每请求 Token 观察回调传给业务', async () => {
    const update = createTelemetryUpdate();
    const streamDelivery = {
      requestKey: 'scope-1',
      rawDeltaCount: 3,
      deliveredSnapshotCount: 2,
    };
    resolvePolicy.mockReturnValue({
      resourcePolicy: { latencyClass: 'background' },
      diagnostics: {
        source: 'automatic',
        modelCapabilityKnown: true,
        clamped: false,
        runtimeContextWindowConfigurable: true,
      },
    });
    const session: AiTaskStreamExecutionSession<TestResult> = {
      cancelMode: 'hard',
      cancel: vi.fn(),
      unsubscribe: vi.fn(),
      /** 中文：模拟公共流执行器等待 Delivery 补齐结果后发布唯一终态。 */
      finalizePresentation: vi.fn(),
    };
    const execution: AiTaskDeliveryExecutionPort = {
      executeWaitTask: vi.fn(),
      executeStreamTask: vi.fn(request => {
        /** 中文：模拟公共执行器在同步 Provider 事件前绑定唯一终态发布器。 */
        request.onPresentationFinalizer?.(session.finalizePresentation);
        request.onLifecycle?.({
          scopeKey: 'scope-1',
          requestId: 1,
          commitVersion: 1,
          discardReason: () => undefined,
          canReceiveStreamEvent: () => true,
          canDeliverTerminal: () => true,
          canCommit: () => true,
          acceptTerminal: () => true,
          acceptCommit: () => true,
        });
        request.onTokenTelemetryChange?.(update);
        request.onStreamDeliveryStats?.(streamDelivery);
        request.onInterpretError?.(new Error('解释失败'));
        request.onStreamEvent?.({
          type: 'text-delta',
          delta: { text: '增量' },
        });
        request.onStreamEvent?.({
          type: 'done',
          result: { text: '完成' },
          outcome: {
            status: 'complete',
            result: { text: '完成' },
            terminalReason: 'completed',
          },
        });
        return session;
      }),
    };
    const adapter = createAiTaskBusinessAdapter({
      prepareTaskInput: async <TTaskInput>() => ({}) as TTaskInput,
      createDeliveryExecutor: () => new AiTaskDeliveryExecutor(execution),
      resolveTaskExecutionPolicy: resolvePolicy,
    });
    const observed: AiTokenTelemetryUpdate[] = [];
    const debugWriter = vi.fn(async () => undefined);
    /** 中文：业务流式展示收到的 TaskSpec 事件。 */
    const observedEvents: unknown[] = [];
    /** 中文：业务侧记录的解释错误，不参与公共终态判断。 */
    const observedInterpretErrors: unknown[] = [];
    const handler = vi.fn(
      async (delivery: AiTaskBusinessDelivery<TestResult>) => {
        expect(delivery.telemetry?.requestKey).toBe('request-1');
        await delivery.complete({ persist: async () => true });
      }
    );

    const returned = adapter.executeStreamTask({
      spec: createSpec(),
      input: { text: '业务输入' },
      presentationTarget: 'plan',
      taskResourcePolicy: { latencyClass: 'background' },
      debug: { rawInput: () => '业务原始输入', write: debugWriter },
      onTokenTelemetryChange: updateItem => observed.push(updateItem),
      onStreamEvent: event => observedEvents.push(event),
      onInterpretError: error => observedInterpretErrors.push(error),
      handler: { handle: handler as never },
    });

    await returned.completion;
    expect(returned.session).toBe(session);
    expect(observed).toEqual([update]);
    expect(observedEvents).toEqual([
      { type: 'text-delta', delta: { text: '增量' } },
      expect.objectContaining({ type: 'done' }),
    ]);
    expect(observedInterpretErrors).toHaveLength(1);
    expect(handler).toHaveBeenCalledOnce();
    expect(debugWriter).toHaveBeenCalledWith(
      expect.objectContaining({ streamDelivery })
    );
  });
});
