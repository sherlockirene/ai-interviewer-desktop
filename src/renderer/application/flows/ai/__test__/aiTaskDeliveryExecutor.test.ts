import { describe, expect, it, vi } from 'vitest';

import type { AiTaskStreamSession } from 'lib/ai/types';
import type {
  AiTaskDeliveredOutcome,
  AiTaskExecutionOutcome,
} from '../aiTaskOutcome';
import {
  AiTaskDeliveryExecutor,
} from '../aiTaskDeliveryExecutor';
import type {
  AiTaskBusinessResultHandler,
  AiTaskDeliveryExecutionPort,
} from '../aiTaskDeliveryTypes';
import type { UnifiedAiTaskRequestInput } from '../aiRequestExecution';
import type { UnifiedAiTaskStreamEvent } from '../aiTaskStreamExecution';
import type { AiTaskBusinessDelivery } from '../aiTaskBusinessDelivery';
import type { AiTaskPresentationFinalizer } from '../aiTaskPresentationStore';
import { isAiTaskDiscardedError } from '../aiTaskOutcome';
import { createAiTaskUserFacingStateRegistry } from '../aiTaskUserFacingState';

const legacyWaitExecutionName = ['executeTask', 'AndWait'].join('');

type TestResult = {
  /** 测试用的任务领域结果，不代表任何具体业务字段。 */
  text: string;
};

const createLifecycle = (scopeKey: string) => ({
  scopeKey,
  requestId: 1,
  commitVersion: 1_000,
  discardReason: vi.fn(() => undefined),
  canReceiveStreamEvent: vi.fn(() => true),
  canDeliverTerminal: vi.fn(() => true),
  canCommit: vi.fn(() => true),
  acceptTerminal: vi.fn(() => true),
  acceptCommit: vi.fn(() => true),
  release: vi.fn(),
});

const createCompleteOutcome = (): AiTaskDeliveredOutcome<TestResult> => ({
  status: 'complete',
  result: { text: '已完成' },
  terminalReason: 'completed',
});

/** 中文：测试请求带有任务目标和稳定编号，模拟真实页面交付作用域。 */
const createTaskRequest = (
  /** 中文：当前测试任务的稳定编号。 */
  requestId: number,
  /** 中文：当前测试任务的业务类型。 */
  taskType = 'review-plan-diagnosis'
) =>
  ({
    spec: { taskType },
    requestId,
    presentationTarget: 'plan',
  }) as never;

const createExecutionPort = (input: {
  /** 测试用的等待型结果；模拟统一 TaskRunner 已经完成结果解释。 */
  outcome?: AiTaskExecutionOutcome<TestResult>;
  /** 测试用的等待型生命周期；模拟 TaskRunner 创建的公共生命周期。 */
  lifecycle?: ReturnType<typeof createLifecycle>;
}): AiTaskDeliveryExecutionPort => {
  const outcome = input.outcome ?? createCompleteOutcome();
  const lifecycle = input.lifecycle;
  return {
    executeWaitTask: vi.fn(async request => {
      request.onLifecycle?.(lifecycle as never);
      return outcome;
    }),
    executeStreamTask: vi.fn(() => ({
      cancelMode: 'hard' as const,
      cancel: vi.fn(),
      unsubscribe: vi.fn(),
    })),
  } as unknown as AiTaskDeliveryExecutionPort;
};

describe('AiTaskDeliveryExecutor', () => {
  it('同步启动异常也进入唯一失败 Handler，completion 完成并释放生命周期', async () => {
    const lifecycle = createLifecycle('stream-start-failure');
    const error = new Error('provider_start_failed');
    const execution = createExecutionPort({});
    execution.executeStreamTask = request => {
      request.onLifecycle?.(lifecycle as never);
      throw error;
    };
    const handler = vi.fn((delivery: AiTaskBusinessDelivery<TestResult>) => delivery.outcome.status);
    const executor = new AiTaskDeliveryExecutor(execution);
    let completion: Promise<unknown> | undefined;
    expect(() => {
      completion = executor.executeStreamTask({ request: createTaskRequest(1), handler: { handle: handler } }).completion;
    }).not.toThrow();
    await expect(completion).resolves.toBe('failed');
    expect(handler).toHaveBeenCalledOnce();
    expect(handler.mock.calls[0][0].outcome).toEqual({ status: 'failed', error });
    expect(lifecycle.release).toHaveBeenCalledOnce();
  });
  it('启动失败已被新请求取代时不调用旧业务 Handler', async () => {
    const lifecycle = createLifecycle('superseded-start-failure');
    lifecycle.discardReason = vi.fn(() => 'superseded') as never;
    const execution = createExecutionPort({});
    execution.executeStreamTask = request => {
      request.onLifecycle?.(lifecycle as never);
      throw new Error('旧请求启动失败');
    };
    const handler = vi.fn();
    const onDiscarded = vi.fn();
    const session = new AiTaskDeliveryExecutor(execution).executeStreamTask({
      request: createTaskRequest(1),
      handler: { handle: handler },
      onDiscarded,
    });
    await session.completion;
    expect(handler).not.toHaveBeenCalled();
    expect(onDiscarded).toHaveBeenCalledOnce();
    expect(lifecycle.release).toHaveBeenCalledOnce();
  });
  it('提供能区分最终结果、自动处理和流式交付的公共命名', () => {
    const executor = new AiTaskDeliveryExecutor(createExecutionPort({}));
    const namedExecutor = executor as unknown as {
      /** 中文：等待并返回业务交付对象。 */
      executeTask?: unknown;
      /** 中文：等待并自动调用业务 Handler。 */
      executeWaitTask?: unknown;
      /** 中文：等待任务并明确把 Delivery 交给调用方管理。 */
      executeWaitTaskWithDelivery?: unknown;
      /** 中文：启动增量交付并返回流式 session。 */
      executeStreamTask?: unknown;
    };

    expect(namedExecutor.executeTask).toBeUndefined();
    expect(namedExecutor.executeWaitTaskWithDelivery).toEqual(expect.any(Function));
    expect(namedExecutor.executeWaitTask).toEqual(expect.any(Function));
    expect(namedExecutor.executeStreamTask).toEqual(expect.any(Function));
    expect(namedExecutor).not.toHaveProperty(legacyWaitExecutionName);
    expect(namedExecutor).not.toHaveProperty('executeTaskWithHandler');
    expect(namedExecutor).not.toHaveProperty('executeTaskAsStream');
  });

  it('自动交付入口在 Handler 不手动完成时也会收口公共终态', async () => {
    const lifecycle = createLifecycle('delivery-auto-finalize');
    const registry = createAiTaskUserFacingStateRegistry();
    const execution = createExecutionPort({ lifecycle });
    const executor = new AiTaskDeliveryExecutor(execution, registry);

    await expect(
      executor.executeWaitTask({
        request: createTaskRequest(6),
        handler: {
          handle: delivery => delivery.outcome.status,
        },
      })
    ).resolves.toBe('complete');

    expect(
      registry.get({
        taskType: 'review-plan-diagnosis',
        target: 'plan',
        requestId: '6',
      })
    ).toMatchObject({
      status: 'completed',
      persistence: 'not_required',
    });
    expect(lifecycle.release).toHaveBeenCalledOnce();
  });

  it('等待型终态由业务 Delivery 补齐后只通过唯一发布器发布一次', async () => {
    const lifecycle = createLifecycle('delivery-wait-finalization');
    const outcome = createCompleteOutcome();
    const finalizePresentation = vi.fn<AiTaskPresentationFinalizer>();
    const execution = {
      executeWaitTask: vi.fn(request => {
        expect(request.deferPresentationTerminal).toBe(true);
        request.onLifecycle?.(lifecycle as never);
        request.onPresentationFinalizer?.(finalizePresentation);
        return Promise.resolve(outcome);
      }),
      executeStreamTask: vi.fn(),
    } as unknown as AiTaskDeliveryExecutionPort;

    await new AiTaskDeliveryExecutor(execution).executeWaitTask({
      request: createTaskRequest(16),
      handler: {
        handle: async delivery => {
          await delivery.complete({
            /** 中文：业务层只补齐领域终态，不直接操作页面 Store。 */
            presentation: { result: { text: '等待型业务补齐结果' } },
          });
        },
      },
    });

    expect(finalizePresentation).toHaveBeenCalledOnce();
    expect(finalizePresentation).toHaveBeenCalledWith({
      result: { text: '等待型业务补齐结果' },
    });
  });

  it('自动交付入口统一收口失败和取消终态，不把异常留给业务层补生命周期', async () => {
    const lifecycle = createLifecycle('delivery-auto-cancelled');
    const registry = createAiTaskUserFacingStateRegistry();
    const execution = createExecutionPort({
      lifecycle,
      outcome: {
        status: 'failed',
        error: { code: 'retryable', reason: 'cancelled' },
      },
    });

    await expect(
      new AiTaskDeliveryExecutor(execution, registry).executeWaitTask({
        request: createTaskRequest(7),
        handler: {
          handle: () => '不应覆盖取消终态',
        },
      })
    ).resolves.toBe('不应覆盖取消终态');

    expect(
      registry.get({
        taskType: 'review-plan-diagnosis',
        target: 'plan',
        requestId: '7',
      })
    ).toMatchObject({
      status: 'cancelled',
      persistence: 'not_required',
      hasUsableResult: false,
    });
    expect(lifecycle.release).toHaveBeenCalledOnce();
  });

  it('等待型结果只创建一次交付上下文并只调用一次业务 Handler', async () => {
    const lifecycle = createLifecycle('delivery-wait');
    const execution = createExecutionPort({ lifecycle });
    const executor = new AiTaskDeliveryExecutor(execution);
    const deliveries: AiTaskBusinessDelivery<TestResult>[] = [];
    const handler: AiTaskBusinessResultHandler<TestResult, string> = {
      handle: vi.fn(async delivery => {
        deliveries.push(delivery);
        expect(delivery.outcome.status).toBe('complete');
        return delivery.outcome.status === 'complete'
          ? delivery.outcome.result.text
          : '不可用';
      }),
    };

    const result = await executor.executeWaitTask({
      request: createTaskRequest(1),
      handler,
    });

    expect(result).toBe('已完成');
    expect(execution.executeWaitTask).toHaveBeenCalledOnce();
    expect(handler.handle).toHaveBeenCalledOnce();
    expect(deliveries).toHaveLength(1);
    expect(deliveries[0].commitContext).toMatchObject({
      scopeKey: 'delivery-wait',
      requestVersion: 1_000,
    });
  });

  it('等待型 partial 和 failed 终态都只进入同一个业务 Handler', async () => {
    const cause = new Error('请求超时');
    const partialExecution = createExecutionPort({
      outcome: {
        status: 'partial',
        result: { text: '已有内容' },
        terminalReason: 'timeout',
        cause,
      },
    });
    const partialHandler = vi.fn(
      (delivery: AiTaskBusinessDelivery<TestResult>) => delivery.outcome.status
    );

    await expect(
      new AiTaskDeliveryExecutor(partialExecution).executeWaitTask({
        request: createTaskRequest(2),
        handler: { handle: partialHandler },
      })
    ).resolves.toBe('partial');

    const failed = new Error('解析失败');
    const failedExecution = createExecutionPort({
      outcome: { status: 'failed', error: failed },
    });
    const failedHandler = vi.fn(
      (delivery: AiTaskBusinessDelivery<TestResult>) => delivery.outcome.status
    );

    await expect(
      new AiTaskDeliveryExecutor(failedExecution).executeWaitTask({
        request: createTaskRequest(3),
        handler: { handle: failedHandler },
      })
    ).resolves.toBe('failed');

    expect(partialHandler).toHaveBeenCalledOnce();
    expect(failedHandler).toHaveBeenCalledOnce();
  });

  it('业务 Handler 接收统一交付对象而不是旁路上下文和裸 Outcome', async () => {
    const execution = createExecutionPort({});
    const handler = {
      handle: vi.fn(
        (delivery: AiTaskBusinessDelivery<TestResult>) =>
          delivery.outcome.status === 'complete'
            ? delivery.outcome.result.text
            : '不可用'
      ),
    };

    await expect(
      new AiTaskDeliveryExecutor(execution).executeWaitTask({
        request: createTaskRequest(4),
        handler: handler as never,
      })
    ).resolves.toBe('已完成');

    expect(handler.handle).toHaveBeenCalledOnce();
  });

  it('等待型任务直接返回唯一业务交付对象，并由调用方完成提交收口', async () => {
    const execution = createExecutionPort({});
    const executor = new AiTaskDeliveryExecutor(execution);
    const persist = vi.fn(async () => true);

    const delivery = await executor.executeWaitTaskWithDelivery({
      request: createTaskRequest(5),
    });

    expect(delivery.outcome).toMatchObject({
      status: 'complete',
      result: { text: '已完成' },
    });
    await expect(delivery.complete({ persist })).resolves.toMatchObject({
      status: 'completed',
      persistence: 'succeeded',
    });
    expect(persist).toHaveBeenCalledOnce();
  });

  it('等待型 Delivery 的唯一完成入口负责提交并发布公共终态', async () => {
    const registry = createAiTaskUserFacingStateRegistry();
    const execution = createExecutionPort({});
    const executor = new AiTaskDeliveryExecutor(execution, registry);
    const delivery = await executor.executeWaitTaskWithDelivery({
      request: {
        spec: { taskType: 'review-plan-diagnosis' },
        requestId: 18,
        presentationTarget: 'plan',
      } as never,
    });
    const persist = vi.fn(async () => true);

    const event = await delivery.complete({ persist });

    expect(event).toMatchObject({
      status: 'completed',
      hasUsableResult: true,
      persistence: 'succeeded',
    });
    expect(registry.get({
      taskType: 'review-plan-diagnosis',
      target: 'plan',
      requestId: '18',
    })).toMatchObject({ status: 'completed' });
    expect(persist).toHaveBeenCalledOnce();
  });

  it('Handler 通过 Delivery 完成时由公共层只发布一次请求级终态通知', async () => {
    const registry = createAiTaskUserFacingStateRegistry();
    const terminalEvents = vi.fn();
    registry.subscribeTerminal(terminalEvents);
    const execution = createExecutionPort({});
    const executor = new AiTaskDeliveryExecutor(execution, registry);
    const persist = vi.fn(async () => true);

    const result = await executor.executeWaitTask({
      request: {
        spec: { taskType: 'review-plan-diagnosis' },
        requestId: 19,
        presentationTarget: 'plan',
        /** 中文：模拟公共通知动作所需的请求级参数，不注入消息中心。 */
        notificationContext: {
          retryContext: {
            kind: 'ai_request',
            question: '测试问题',
          },
        },
      } as never,
      handler: {
        handle: async delivery => {
          await delivery.complete({ persist });
          return '已交付';
        },
      },
    });

    expect(result).toBe('已交付');
    expect(persist).toHaveBeenCalledOnce();
    expect(terminalEvents).toHaveBeenCalledOnce();
    expect(terminalEvents).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 'completed',
        scope: expect.objectContaining({ requestId: '19' }),
        notificationContext: expect.objectContaining({
          retryContext: expect.objectContaining({ question: '测试问题' }),
        }),
      })
    );
  });

  it('交付对象携带 TaskRunner 已知的完整用户终态作用域', async () => {
    const execution = createExecutionPort({
      lifecycle: createLifecycle('replay-card-review:session-1:card-1'),
    });
    const executor = new AiTaskDeliveryExecutor(execution);

    const delivery = await executor.executeWaitTaskWithDelivery({
      request: {
        spec: { taskType: 'replay-card-review' },
        sessionId: 'session-1',
        cardId: 'card-1',
        requestId: 17,
        presentationTarget: 'card',
      } as never,
    });

    expect(delivery.presentationScope).toEqual({
      sessionId: 'session-1',
      taskType: 'replay-card-review',
      target: 'card',
      cardId: 'card-1',
      requestId: '17',
    });
    await delivery.discard();
  });

  it('TaskRunner 提前丢弃请求时也替换公共运行态，避免状态栏永久生成中', async () => {
    const registry = createAiTaskUserFacingStateRegistry();
    const scope = {
      sessionId: 'session-1',
      taskType: 'replay-card-review',
      target: 'card',
      cardId: 'card-1',
      requestId: '17',
    };
    registry.start(scope);
    const executor = new AiTaskDeliveryExecutor(
      createExecutionPort({
        outcome: {
          status: 'discarded',
          reason: 'superseded',
          scopeKey: 'replay-card-review:session-1:card-1',
          requestId: 17,
        },
      }),
      registry
    );

    await expect(
      executor.executeWaitTaskWithDelivery({
        request: {
          spec: { taskType: 'replay-card-review' },
          sessionId: 'session-1',
          cardId: 'card-1',
          requestId: 17,
          presentationTarget: 'card',
        } as never,
      })
    ).rejects.toSatisfy(isAiTaskDiscardedError);

    expect(registry.get(scope)).toMatchObject({ status: 'discarded' });
  });

  it('业务 Handler 在终态协调前异常时由执行器兜底发布失败终态', async () => {
    const registry = createAiTaskUserFacingStateRegistry();
    const scope = {
      taskType: 'review-plan-diagnosis',
      target: 'plan',
      requestId: '23',
    };
    registry.start(scope);
    const executor = new AiTaskDeliveryExecutor(
      createExecutionPort({}),
      registry
    );

    await expect(
      executor.executeWaitTask({
        request: {
          spec: { taskType: 'review-plan-diagnosis' },
          requestId: 23,
          presentationTarget: 'plan',
        } as never,
        handler: {
          handle: async () => {
            throw new Error('业务校验异常');
          },
        },
      })
    ).rejects.toThrow('业务校验异常');

    expect(registry.get(scope)).toMatchObject({ status: 'failed' });
  });

  it('Delivery 尚未创建时，公共执行器仍能按请求作用域发布一次失败终态', () => {
    const registry = createAiTaskUserFacingStateRegistry();
    const executor = new AiTaskDeliveryExecutor(
      createExecutionPort({}),
      registry
    );
    /** 中文：模拟输入准备或 Provider 选择阶段尚未创建 Delivery 的失败。 */
    const report = {
      scope: {
        sessionId: 'session-report-failure',
        taskType: 'interview-context-resume' as const,
        target: 'resume',
        requestId: '31',
      },
      error: { code: 'provider_not_configured', reason: 'missing_model' },
      fallbackOrigin: 'provider' as const,
    };

    const first = executor.reportFailure(report);
    const second = executor.reportFailure(report);

    expect(first).toMatchObject({
      status: 'failed',
      failure: { category: 'configuration', origin: 'provider' },
    });
    expect(second).toBe(first);
    expect(registry.get(report.scope)).toBe(first);
  });

  it('业务 Handler 未显式形成终态时由执行器完成默认公共收口', async () => {
    const registry = createAiTaskUserFacingStateRegistry();
    const scope = {
      taskType: 'review-plan-diagnosis',
      target: 'plan',
      requestId: '24',
    };
    registry.start(scope);
    const executor = new AiTaskDeliveryExecutor(
      createExecutionPort({}),
      registry
    );

    await executor.executeWaitTask({
      request: {
        spec: { taskType: 'review-plan-diagnosis' },
        requestId: 24,
        presentationTarget: 'plan',
      } as never,
      handler: { handle: async () => undefined },
    });

    expect(registry.get(scope)).toMatchObject({
      status: 'completed',
      hasUsableResult: true,
    });
  });

  it('等待型执行异常也转换为 failed 业务交付对象，避免业务层丢失提交边界', async () => {
    const failure = new Error('transport failed');
    const execution: AiTaskDeliveryExecutionPort = {
      executeWaitTask: vi.fn(async () => {
        throw failure;
      }),
    };
    const executor = new AiTaskDeliveryExecutor(execution);

    const delivery = await executor.executeWaitTaskWithDelivery({
      request: createTaskRequest(12),
    });

    expect(delivery.outcome).toMatchObject({
      status: 'failed',
      error: failure,
    });
    await delivery.discard();
  });

  it('公共层丢弃结果时不进入业务 Handler，只执行一次旧请求收口', async () => {
    const discarded: AiTaskExecutionOutcome<TestResult> = {
      status: 'discarded',
      reason: 'superseded',
      scopeKey: 'delivery-discarded',
      requestId: 2,
    };
    const execution = createExecutionPort({ outcome: discarded });
    const executor = new AiTaskDeliveryExecutor(execution);
    const handler: AiTaskBusinessResultHandler<TestResult, string> = {
      handle: vi.fn(() => '不应进入业务层'),
    };
    const onDiscarded = vi.fn(() => '旧请求已收口');

    await expect(
      executor.executeWaitTask({
        request: {} as never,
        handler,
        onDiscarded,
      })
    ).resolves.toBe('旧请求已收口');

    expect(handler.handle).not.toHaveBeenCalled();
    expect(onDiscarded).toHaveBeenCalledOnce();
  });

  it('新的业务交付入口将 superseded 作为明确丢弃错误，不进入业务 Handler', async () => {
    const discarded: AiTaskExecutionOutcome<TestResult> = {
      status: 'discarded',
      reason: 'superseded',
      scopeKey: 'delivery-business-discarded',
      requestId: 3,
    };
    const execution = createExecutionPort({ outcome: discarded });
    const handler = {
      handle: vi.fn(),
    };

    const error = await new AiTaskDeliveryExecutor(
      execution
    ).executeWaitTask({
      request: createTaskRequest(9),
      handler: handler as never,
    }).catch(reason => reason);

    expect(error).toMatchObject({
      name: 'AiTaskDiscardedError',
      reason: 'superseded',
    });
    expect(isAiTaskDiscardedError(error)).toBe(true);
    expect(handler.handle).not.toHaveBeenCalled();
  });

  it('交付上下文只允许一次业务提交，重复提交不会再次执行持久化操作', async () => {
    const lifecycle = {
      ...createLifecycle('delivery-commit'),
      acceptCommit: vi.fn().mockReturnValueOnce(true).mockReturnValue(false),
    };
    const execution = createExecutionPort({ lifecycle });
    const executor = new AiTaskDeliveryExecutor(execution);
    const persist = vi.fn(async () => true);
    const handler: AiTaskBusinessResultHandler<TestResult> = {
      handle: async delivery => {
        const first = await delivery.complete({ persist });
        const second = await delivery.complete({ persist });
        expect(second).toBe(first);
      },
    };

    await executor.executeWaitTask({
      request: createTaskRequest(10),
      handler,
    });

    expect(persist).toHaveBeenCalledOnce();
    expect(lifecycle.acceptCommit).toHaveBeenCalledOnce();
  });

  it('等待型交付只要求统一执行器的等待能力', async () => {
    const execution: AiTaskDeliveryExecutionPort = {
      executeWaitTask: async <TTaskInput, TResult>(
        _request: UnifiedAiTaskRequestInput<TTaskInput, TResult>
      ): Promise<AiTaskExecutionOutcome<TResult>> =>
        createCompleteOutcome() as AiTaskExecutionOutcome<TResult>,
    };
    const executor = new AiTaskDeliveryExecutor(execution);

    await expect(
      executor.executeWaitTask({
        request: createTaskRequest(11),
        handler: {
          handle: delivery => {
            if (delivery.outcome.status === 'failed') {
              throw delivery.outcome.error;
            }
            return delivery.outcome.result.text;
          },
        } satisfies AiTaskBusinessResultHandler<TestResult, string>,
      })
    ).resolves.toBe('已完成');
  });

  it('流式任务透传增量并把 done 终态交给同一个业务 Handler', async () => {
    const lifecycle = createLifecycle('delivery-stream');
    const outcome = createCompleteOutcome();
    const session: AiTaskStreamSession = {
      cancelMode: 'hard',
      cancel: vi.fn(),
      unsubscribe: vi.fn(),
    };
    const execution = {
      executeWaitTask: vi.fn(),
      executeStreamTask: vi.fn(request => {
        request.onLifecycle?.(lifecycle as never);
        request.onStreamEvent?.({ type: 'text-delta', delta: '增量' });
        request.onStreamEvent?.({
          type: 'done',
          result: outcome.result,
          outcome,
        });
        return session;
      }),
    } as unknown as AiTaskDeliveryExecutionPort;
    const executor = new AiTaskDeliveryExecutor(execution);
    const progressEvents: unknown[] = [];
    const handler: AiTaskBusinessResultHandler<TestResult> = {
      handle: vi.fn(),
    };

    const returnedSession = executor.executeStreamTask({
      request: {
        spec: { taskType: 'review-plan-diagnosis' },
        requestId: 12,
        presentationTarget: 'plan',
        onStreamEvent: (event: UnifiedAiTaskStreamEvent<TestResult>) =>
          progressEvents.push(event),
      } as never,
      handler,
    });

    expect(returnedSession.session).toBe(session);
    expect(progressEvents).toEqual([
      { type: 'text-delta', delta: '增量' },
      {
        type: 'done',
        result: outcome.result,
        outcome,
      },
    ]);
    expect(handler.handle).toHaveBeenCalledOnce();
  });

  it('流式终态由业务补齐后只通过 Delivery 发布一次', async () => {
    const lifecycle = createLifecycle('delivery-stream-finalization');
    const outcome = createCompleteOutcome();
    const finalizePresentation = vi.fn<AiTaskPresentationFinalizer>();
    const session = {
      cancelMode: 'hard' as const,
      cancel: vi.fn(),
      unsubscribe: vi.fn(),
      /** 中文：模拟统一流执行器暴露的唯一页面终态发布器。 */
      finalizePresentation,
    } as AiTaskStreamSession & {
      /** 中文：测试用终态发布回调。 */
      finalizePresentation: AiTaskPresentationFinalizer;
    };
    const execution = {
      executeWaitTask: vi.fn(),
      executeStreamTask: vi.fn(request => {
        expect(request.deferPresentationTerminal).toBe(true);
        request.onLifecycle?.(lifecycle as never);
        request.onPresentationFinalizer?.(finalizePresentation);
        request.onStreamEvent?.({
          type: 'done',
          result: outcome.result,
          outcome,
        });
        return session;
      }),
    } as unknown as AiTaskDeliveryExecutionPort;

    const returnedSession = new AiTaskDeliveryExecutor(execution).executeStreamTask({
      request: {
        spec: { taskType: 'review-plan-diagnosis' },
        requestId: 15,
        presentationTarget: 'plan',
      } as never,
      handler: {
        handle: async delivery => {
          await delivery.complete({
            /** 中文：业务层只补齐领域结果，不直接接触 Presentation Store。 */
            presentation: { result: { text: '业务补齐结果' } },
          });
        },
      },
    });

    await returnedSession.completion;

    expect(finalizePresentation).toHaveBeenCalledOnce();
    expect(finalizePresentation).toHaveBeenCalledWith({
      result: { text: '业务补齐结果' },
    });
  });

  it('流式同步启动异常会在业务交付后释放已经创建的公共生命周期', async () => {
    const lifecycle = createLifecycle('delivery-stream-start-error');
    const startError = new Error('Provider 启动失败');
    const execution = {
      executeWaitTask: vi.fn(),
      executeStreamTask: vi.fn(request => {
        request.onLifecycle?.(lifecycle as never);
        throw startError;
      }),
    } as unknown as AiTaskDeliveryExecutionPort;

    const session = new AiTaskDeliveryExecutor(execution).executeStreamTask({
        request: createTaskRequest(1),
        handler: { handle: vi.fn() },
      });
    await session.completion;

    expect(lifecycle.release).toHaveBeenCalledOnce();
  });

  it('流式同步启动异常尚未创建生命周期时也发布失败终态', async () => {
    const registry = createAiTaskUserFacingStateRegistry();
    const startError = new Error('Provider 尚未建立连接');
    const execution = {
      executeWaitTask: vi.fn(),
      executeStreamTask: vi.fn(() => {
        throw startError;
      }),
    } as unknown as AiTaskDeliveryExecutionPort;

    const session = new AiTaskDeliveryExecutor(execution, registry).executeStreamTask({
        request: {
          spec: { taskType: 'interview-context-resume' },
          requestId: 31,
          presentationTarget: 'resume',
        } as never,
        handler: { handle: vi.fn() },
      });
    await session.completion;

    expect(
      registry.get({
        taskType: 'interview-context-resume',
        target: 'resume',
        requestId: '31',
      })
    ).toMatchObject({
      status: 'failed',
      failure: { origin: 'provider' },
    });
  });

  it('流式执行能力缺失时也通过业务 Handler 发布失败终态', async () => {
    const registry = createAiTaskUserFacingStateRegistry();
    const execution = {
      executeWaitTask: vi.fn(),
    } as unknown as AiTaskDeliveryExecutionPort;

    const handle = vi.fn();
    const session = new AiTaskDeliveryExecutor(execution, registry).executeStreamTask({
        request: {
          spec: { taskType: 'interview-context-job' },
          requestId: 32,
          presentationTarget: 'job',
        } as never,
        handler: { handle },
      });
    await session.completion;
    expect(handle).toHaveBeenCalledOnce();
    expect(handle.mock.calls[0]?.[0].outcome).toMatchObject({
      status: 'failed',
      error: { message: 'AI task stream execution is not available' },
    });

    expect(
      registry.get({
        taskType: 'interview-context-job',
        target: 'job',
        requestId: '32',
      })
    ).toMatchObject({
      status: 'failed',
      failure: { origin: 'delivery' },
    });
  });

  it('流式交付暴露 completion，并等待异步业务 Handler 完成', async () => {
    const lifecycle = createLifecycle('delivery-stream-completion');
    const outcome = createCompleteOutcome();
    const session: AiTaskStreamSession = {
      cancelMode: 'hard',
      cancel: vi.fn(),
      unsubscribe: vi.fn(),
    };
    let resolveHandler: (() => void) | undefined;
    const handler = {
      handle: vi.fn(
        () =>
          new Promise<string>(resolve => {
            resolveHandler = () => resolve('业务已保存');
          })
      ),
    };
    const execution = {
      executeWaitTask: vi.fn(),
      executeStreamTask: vi.fn(request => {
        request.onLifecycle?.(lifecycle as never);
        request.onStreamEvent?.({
          type: 'done',
          result: outcome.result,
          outcome,
        });
        return session;
      }),
    } as unknown as AiTaskDeliveryExecutionPort;

    const returnedSession = new AiTaskDeliveryExecutor(
      execution
    ).executeStreamTask({
      request: {
        spec: { taskType: 'review-plan-diagnosis' },
        requestId: 13,
        presentationTarget: 'plan',
      } as never,
      handler: handler as never,
    }) as AiTaskStreamSession & {
      /** 中文：等待终态 Handler 和业务提交全部完成的 Promise。 */
      completion: Promise<string>;
    };

    expect(returnedSession.completion).toBeInstanceOf(Promise);
    resolveHandler?.();
    await expect(returnedSession.completion).resolves.toBe('业务已保存');
  });

  it('流式业务 Handler 异常进入 completion，且不会留下未结束的提交上下文', async () => {
    const lifecycle = createLifecycle('delivery-stream-handler-error');
    const outcome = createCompleteOutcome();
    const handlerError = new Error('业务保存异常');
    const session: AiTaskStreamSession = {
      cancelMode: 'hard',
      cancel: vi.fn(),
      unsubscribe: vi.fn(),
    };
    const execution = {
      executeWaitTask: vi.fn(),
      executeStreamTask: vi.fn(request => {
        request.onLifecycle?.(lifecycle as never);
        request.onStreamEvent?.({
          type: 'done',
          result: outcome.result,
          outcome,
        });
        return session;
      }),
    } as unknown as AiTaskDeliveryExecutionPort;

    const returnedSession = new AiTaskDeliveryExecutor(
      execution
    ).executeStreamTask({
      request: {
        spec: { taskType: 'review-plan-diagnosis' },
        requestId: 14,
        presentationTarget: 'plan',
      } as never,
      handler: {
        handle: vi.fn(async () => {
          throw handlerError;
        }),
      },
    });

    await expect(returnedSession.completion).rejects.toBe(handlerError);
    expect(lifecycle.acceptCommit).not.toHaveBeenCalled();
  });

  it('流式 discarded 终态结束 completion，不透传给业务事件或 Handler', async () => {
    const discarded: AiTaskExecutionOutcome<TestResult> = {
      status: 'discarded',
      reason: 'superseded',
      scopeKey: 'delivery-stream-discarded',
      requestId: 7,
    };
    const session: AiTaskStreamSession = {
      cancelMode: 'hard',
      cancel: vi.fn(),
      unsubscribe: vi.fn(),
    };
    let emitDiscarded: (() => void) | undefined;
    const execution = {
      executeWaitTask: vi.fn(),
      executeStreamTask: vi.fn(request => {
        emitDiscarded = () => request.onDiscarded?.(discarded);
        return session;
      }),
    } as unknown as AiTaskDeliveryExecutionPort;
    const executor = new AiTaskDeliveryExecutor(execution);
    const businessEvents: unknown[] = [];
    const handler = { handle: vi.fn() };
    const onDiscarded = vi.fn();

    const returnedSession = executor.executeStreamTask({
      request: {
        onStreamEvent: (event: unknown) => businessEvents.push(event),
      } as never,
      handler,
      onDiscarded,
    });

    emitDiscarded?.();
    const completionState = await Promise.race([
      returnedSession.completion.then(() => 'settled'),
      new Promise<'pending'>(resolve => {
        setTimeout(() => resolve('pending'), 25);
      }),
    ]);

    expect(completionState).toBe('settled');
    expect(businessEvents).toEqual([]);
    expect(handler.handle).not.toHaveBeenCalled();
    expect(onDiscarded).toHaveBeenCalledWith(discarded);
  });
});
