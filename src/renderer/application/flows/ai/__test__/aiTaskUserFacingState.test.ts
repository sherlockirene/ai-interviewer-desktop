import { describe, expect, it, vi } from 'vitest';

describe('AiTaskUserFacingStateRegistry', () => {
  it('运行时入口始终返回同一个公共终态注册表', async () => {
    const stateModule = (await import('../aiTaskUserFacingState')) as Record<
      string,
      unknown
    >;
    const getRegistry = stateModule.getAiTaskUserFacingStateRegistry;

    expect(getRegistry).toBeTypeOf('function');
    if (typeof getRegistry !== 'function') return;
    expect(getRegistry()).toBe(getRegistry());
  });

  it('按请求作用域隔离终态，并拒绝同一请求重复发布', async () => {
    const stateModule = (await import('../aiTaskUserFacingState')) as Record<
      string,
      unknown
    >;
    const createRegistry = stateModule.createAiTaskUserFacingStateRegistry;

    expect(createRegistry).toBeTypeOf('function');
    if (typeof createRegistry !== 'function') return;

    const registry = createRegistry() as {
      publish: (event: unknown) => boolean;
      get: (scope: unknown) => unknown;
      getAll: () => unknown[];
      subscribe: (listener: () => void) => () => void;
    };
    const listener = vi.fn();
    registry.subscribe(listener);
    const scopeA = {
      sessionId: 'session-a',
      taskType: 'interview-answer',
      cardId: 'card-1',
      requestId: 'request-a',
    };
    const scopeB = {
      sessionId: 'session-b',
      taskType: 'interview-answer',
      cardId: 'card-1',
      requestId: 'request-b',
    };
    const eventA = {
      scope: scopeA,
      status: 'completed',
      hasUsableResult: true,
      persistence: 'succeeded',
      occurredAt: '2026-08-30T00:00:00.000Z',
    };

    expect(registry.publish(eventA)).toBe(true);
    expect(registry.publish(eventA)).toBe(false);
    expect(
      registry.publish({
        ...eventA,
        scope: scopeB,
        occurredAt: '2026-08-30T00:00:01.000Z',
      })
    ).toBe(true);
    expect(registry.get(scopeA)).toEqual(eventA);
    expect(registry.getAll()).toHaveLength(2);
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('运行态可以被同一请求的唯一终态替换', async () => {
    const { createAiTaskUserFacingStateRegistry } = await import(
      '../aiTaskUserFacingState'
    );
    const registry = createAiTaskUserFacingStateRegistry();
    const scope = {
      sessionId: 'session-running',
      taskType: 'review-plan-generation',
      target: 'plan',
      requestId: 'request-running',
    };

    expect(registry.start(scope, '2026-08-30T00:00:00.000Z')).toBe(true);
    expect(registry.get(scope)).toMatchObject({ status: 'running' });
    expect(
      registry.publish({
        scope,
        status: 'completed',
        hasUsableResult: true,
        persistence: 'succeeded',
        occurredAt: '2026-08-30T00:00:01.000Z',
      })
    ).toBe(true);
    expect(registry.get(scope)).toMatchObject({ status: 'completed' });
  });

  it('只保留有界历史终态且不会淘汰仍在运行的请求', async () => {
    const {
      AI_TASK_USER_FACING_HISTORY_LIMIT,
      createAiTaskUserFacingStateRegistry,
    } = await import('../aiTaskUserFacingState');
    const registry = createAiTaskUserFacingStateRegistry();
    const runningScope = {
      taskType: 'interview-answer',
      requestId: 'running',
    };
    registry.start(runningScope);

    for (let index = 0; index <= AI_TASK_USER_FACING_HISTORY_LIMIT; index += 1) {
      registry.publish({
        scope: {
          taskType: 'review-plan-generation',
          requestId: `terminal-${index}`,
        },
        status: 'completed',
        hasUsableResult: true,
        persistence: 'succeeded',
        occurredAt: new Date(index).toISOString(),
      });
    }

    expect(registry.get(runningScope)).toMatchObject({ status: 'running' });
    expect(
      registry.getAll().filter(snapshot => snapshot.status !== 'running')
    ).toHaveLength(AI_TASK_USER_FACING_HISTORY_LIMIT);
  });
});
