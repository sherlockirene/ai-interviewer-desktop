import { describe, expect, it, vi } from 'vitest';

import { createAiTaskDeliveryContext } from '../aiTaskOutcome';
import {
  createAiTaskBusinessDelivery,
  isUsableAiTaskBusinessPersistenceFailure,
  isUsableAiTaskPersistenceFailureEvent,
  mapAiTaskBusinessDeliveryResult,
  readAiTaskBusinessResult,
  type AiTaskBusinessDelivery,
} from '../aiTaskBusinessDelivery';
import type { AiTaskUserFacingTerminalEvent } from '../aiTaskUserFacingState';
import { createAiTaskUserFacingStateRegistry } from '../aiTaskUserFacingState';

/** 测试用的领域结果；只用于验证公共交付边界，不代表具体业务字段。 */
type TestResult = {
  /** 测试结果中的可展示文本。 */
  text: string;
};

/** 构造一个已经通过公共终态闸门的测试结果。 */
const createDelivery = (): AiTaskBusinessDelivery<TestResult> =>
  createAiTaskBusinessDelivery({
    outcome: {
      status: 'complete',
      result: { text: '已完成' },
      terminalReason: 'completed',
    },
    context: createAiTaskDeliveryContext(),
    presentationScope: {
      taskType: 'test-task',
      target: 'card',
      requestId: 'request-test',
    },
    userFacing: {
      registry: createAiTaskUserFacingStateRegistry(),
    },
  });

describe('AiTaskBusinessDelivery', () => {
  it('只把带可用结果的未保存终态识别为可继续展示的业务结果', () => {
    /** 中文：测试用的公共请求作用域，验证终态判断不读取任务领域字段。 */
    const scope = {
      taskType: 'test-task' as never,
      target: 'card' as const,
      requestId: 'request-persistence-failed',
    };
    /** 中文：模拟结果已生成但业务写入失败的公共终态。 */
    const event: AiTaskUserFacingTerminalEvent = {
      scope,
      status: 'persistence_failed',
      hasUsableResult: true,
      persistence: 'failed',
      occurredAt: new Date(0).toISOString(),
    };

    expect(isUsableAiTaskPersistenceFailureEvent(event)).toBe(true);
    expect(
      isUsableAiTaskBusinessPersistenceFailure({
        result: { text: '仍可展示' },
        terminalEvent: event,
      })
    ).toBe(true);
    expect(
      isUsableAiTaskBusinessPersistenceFailure({
        result: { text: '不可展示' },
        terminalEvent: { ...event, hasUsableResult: false },
      })
    ).toBe(false);
  });

  it('业务完成最多实际执行一次，并暴露原始任务结果', async () => {
    const delivery = createDelivery();
    const persist = vi.fn(async () => true);

    expect(delivery.outcome).toMatchObject({
      status: 'complete',
      result: { text: '已完成' },
    });
    const first = await delivery.complete({ persist });
    const second = await delivery.complete({ persist });

    expect(first).toMatchObject({ status: 'completed' });
    expect(second).toBe(first);
    expect(persist).toHaveBeenCalledOnce();
  });

  it('业务明确放弃后不再执行提交，并通知 after-commit 回调', async () => {
    const delivery = createDelivery();
    const persist = vi.fn(async () => true);
    const afterCommit = vi.fn();

    delivery.registerAfterCommit(afterCommit);
    const discarded = await delivery.discard();
    const completed = await delivery.complete({ persist });

    expect(discarded).toMatchObject({ status: 'discarded' });
    expect(completed).toBe(discarded);
    expect(persist).not.toHaveBeenCalled();
    expect(afterCommit).toHaveBeenCalledOnce();
    expect(afterCommit).toHaveBeenCalledWith({
      committed: false,
      terminalEvent: expect.objectContaining({
        status: 'discarded',
        persistence: 'skipped',
      }),
    });
  });

  it('业务放弃时也完成公共流终态发布', async () => {
    const presentationFinalizer = vi.fn();
    const delivery = createAiTaskBusinessDelivery({
      outcome: {
        status: 'complete',
        result: { text: '已完成' },
        terminalReason: 'completed',
      },
      context: createAiTaskDeliveryContext(),
      presentationScope: {
        taskType: 'test-task',
        target: 'card',
        requestId: 'request-discard-finalization',
      },
      /** 中文：模拟公共流执行器暂存的唯一终态发布回调。 */
      presentationFinalizer,
      userFacing: {
        registry: createAiTaskUserFacingStateRegistry(),
      },
    });

    await delivery.discard();

    expect(presentationFinalizer).toHaveBeenCalledOnce();
    expect(presentationFinalizer).toHaveBeenCalledWith(undefined);
  });

  it('业务持久化完成后才发布唯一页面终态', async () => {
    /** 中文：记录公共页面终态发布，验证它不会抢在业务持久化前发生。 */
    const presentationFinalizer = vi.fn();
    /** 中文：控制业务持久化完成时机，模拟真实 Repository 的异步写入。 */
    let resolvePersist: ((succeeded: boolean) => void) | undefined;
    const persist = vi.fn(
      () =>
        new Promise<boolean>(resolve => {
          resolvePersist = resolve;
        })
    );
    const delivery = createAiTaskBusinessDelivery({
      outcome: {
        status: 'complete',
        result: { text: '已完成' },
        terminalReason: 'completed',
      },
      context: createAiTaskDeliveryContext(),
      presentationScope: {
        taskType: 'test-task',
        target: 'card',
        requestId: 'request-presentation-order',
      },
      /** 中文：页面终态只能从 Delivery 的唯一完成入口发布。 */
      presentationFinalizer,
      userFacing: {
        registry: createAiTaskUserFacingStateRegistry(),
      },
    });

    const completion = delivery.complete({
      persist,
      presentation: { result: { text: '业务结果' } },
    });

    expect(presentationFinalizer).not.toHaveBeenCalled();
    resolvePersist?.(true);
    await completion;

    expect(presentationFinalizer).toHaveBeenCalledOnce();
    expect(presentationFinalizer).toHaveBeenCalledWith({
      result: { text: '业务结果' },
    });
  });

  it('after-commit 回调看到的终态已经发布到公共注册表', async () => {
    const registry = createAiTaskUserFacingStateRegistry();
    const delivery = createAiTaskBusinessDelivery({
      outcome: {
        status: 'complete',
        result: { text: '已完成' },
        terminalReason: 'completed',
      },
      context: createAiTaskDeliveryContext(),
      presentationScope: {
        taskType: 'test-task',
        target: 'card',
        requestId: 'request-after-commit',
      },
      userFacing: { registry },
    });
    const afterCommit = vi.fn();
    delivery.registerAfterCommit(afterCommit);

    const event = await delivery.complete({ persist: async () => true });

    expect(afterCommit).toHaveBeenCalledOnce();
    expect(afterCommit).toHaveBeenCalledWith({
      committed: true,
      terminalEvent: event,
    });
    expect(registry.get(event.scope)).toBe(event);
  });

  it('并发完成只有第一个操作可以进入业务持久化', async () => {
    const delivery = createDelivery();
    let resolvePersist: (() => void) | undefined;
    const persist = vi.fn(
      () =>
        new Promise<boolean>(resolve => {
          resolvePersist = () => resolve(true);
        })
    );

    const firstComplete = delivery.complete({ persist });
    const secondComplete = delivery.complete({ persist });

    resolvePersist?.();
    const [first, second] = await Promise.all([firstComplete, secondComplete]);
    expect(first).toBe(second);
    expect(first).toMatchObject({ status: 'completed' });
    expect(persist).toHaveBeenCalledOnce();
  });

  it('业务持久化异常后交付已结束，后续不会再次写入', async () => {
    const delivery = createDelivery();
    const failure = new Error('保存失败');
    const persist = vi.fn(async () => {
      throw failure;
    });

    const first = await delivery.complete({ persist });
    const second = await delivery.complete({ persist });
    expect(first).toMatchObject({
      status: 'persistence_failed',
      hasUsableResult: true,
    });
    expect(second).toBe(first);
    expect(persist).toHaveBeenCalledOnce();
  });

  it('读取业务结果时保留 failed 原因，不把失败伪装成空结果', () => {
    const delivery = createAiTaskBusinessDelivery({
      outcome: {
        status: 'failed',
        error: new Error('结果解释失败'),
      },
      context: createAiTaskDeliveryContext(),
    });

    expect(() => readAiTaskBusinessResult(delivery)).toThrow('结果解释失败');
  });

  it('结果投影只改变业务结果视图，仍共享同一个提交门禁', async () => {
    const delivery = createDelivery();
    const mapped = mapAiTaskBusinessDeliveryResult(delivery, result => ({
      ...result,
      source: 'replay',
    }));
    const persist = vi.fn(async () => true);

    expect(mapped.outcome).toMatchObject({
      status: 'complete',
      result: { text: '已完成', source: 'replay' },
    });
    const mappedEvent = await mapped.complete({ persist });
    const originalEvent = await delivery.complete({ persist });
    expect(mappedEvent).toMatchObject({ status: 'completed' });
    expect(originalEvent).toBe(mappedEvent);
    expect(persist).toHaveBeenCalledOnce();
  });

  it('Delivery 自己完成公共终态并让 discard 与完成共享同一终态入口', async () => {
    const registry = createAiTaskUserFacingStateRegistry();
    const scope = {
      taskType: 'test-task' as never,
      target: 'card',
      requestId: 'request-owned-finalization',
    };
    const delivery = createAiTaskBusinessDelivery({
      outcome: {
        status: 'complete',
        result: { text: '已完成' },
        terminalReason: 'completed',
      },
      context: createAiTaskDeliveryContext(),
      presentationScope: scope,
      /** 中文：公共终态依赖由 Delivery 持有，业务层不再注入协调器。 */
      userFacing: {
        registry,
        now: () => new Date(1000),
      },
    } as never);
    const persist = vi.fn(async () => true);

    const completed = await delivery.complete({ persist });
    const discarded = await delivery.discard();

    expect(completed).toMatchObject({
      status: 'completed',
      persistence: 'succeeded',
    });
    expect(discarded).toBe(completed);
    expect(registry.get(scope)).toBe(completed);
    expect(persist).toHaveBeenCalledOnce();
  });
});
