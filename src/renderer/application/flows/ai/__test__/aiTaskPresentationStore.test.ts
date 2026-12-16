import { describe, expect, it, vi } from 'vitest';

import {
  createAiTaskPresentationRegistry,
  type AiTaskPresentationScope,
} from '../aiTaskPresentationStore';

/** 中文：构造测试用的独立请求作用域，验证并行任务不会互相广播。 */
const createScope = (
  /** 中文：任务类型，用于区分 QA、上下文提取和复盘等任务。 */
  taskType: string,
  /** 中文：一次具体请求的稳定编号。 */
  requestId: string,
  /** 中文：可选的会话编号，用于验证跨会话隔离。 */
  sessionId = 'session-a'
): AiTaskPresentationScope => ({
  sessionId,
  taskType,
  requestId,
});

describe('AiTaskPresentationStore', () => {
  it('只通知相同请求作用域的订阅者', () => {
    const registry = createAiTaskPresentationRegistry();
    const qaStore = registry.getOrCreate(createScope('interview-answer', 'qa-1'));
    const resumeStore = registry.getOrCreate(
      createScope('interview-context-resume', 'resume-1')
    );
    const qaListener = vi.fn();
    const resumeListener = vi.fn();

    qaStore.subscribe(qaListener);
    resumeStore.subscribe(resumeListener);

    qaStore.publish({
      scope: createScope('interview-answer', 'qa-1'),
      phase: 'streaming',
      rawText: 'QA 增量',
    });

    expect(qaListener).toHaveBeenCalledTimes(1);
    expect(resumeListener).not.toHaveBeenCalled();
    expect(qaStore.getSnapshot().rawText).toBe('QA 增量');
    expect(resumeStore.getSnapshot().rawText).toBe('');
  });

  it('同一会话的 resume/job 并行请求保持独立', () => {
    const registry = createAiTaskPresentationRegistry();
    const resumeScope = createScope(
      'interview-context-resume',
      'resume-1'
    );
    const jobScope = createScope('interview-context-job', 'job-1');
    const resumeStore = registry.getOrCreate(resumeScope);
    const jobStore = registry.getOrCreate(jobScope);
    const unsubscribeResume = resumeStore.subscribe(vi.fn());

    resumeStore.publish({
      scope: resumeScope,
      phase: 'completed',
      rawText: '简历结果',
      result: { kind: 'resume' },
    });
    jobStore.publish({
      scope: jobScope,
      phase: 'streaming',
      rawText: '岗位增量',
    });

    expect(resumeStore.getSnapshot()).toMatchObject({
      phase: 'completed',
      rawText: '简历结果',
    });
    expect(jobStore.getSnapshot()).toMatchObject({
      phase: 'streaming',
      rawText: '岗位增量',
    });
    unsubscribeResume();
  });

  it('不同会话的同类请求不会复用快照或订阅', () => {
    const registry = createAiTaskPresentationRegistry();
    const firstScope = createScope(
      'interview-context-resume',
      'resume-1',
      'session-a'
    );
    const secondScope = createScope(
      'interview-context-resume',
      'resume-1',
      'session-b'
    );
    const firstStore = registry.getOrCreate(firstScope);
    const secondStore = registry.getOrCreate(secondScope);
    const listener = vi.fn();

    secondStore.subscribe(listener);
    firstStore.publish({
      scope: firstScope,
      phase: 'completed',
      rawText: '会话 A',
    });

    expect(firstStore).not.toBe(secondStore);
    expect(secondStore.getSnapshot().rawText).toBe('');
    expect(listener).not.toHaveBeenCalled();
  });

  it('解除订阅只停止通知，不会取消或删除请求快照', () => {
    const registry = createAiTaskPresentationRegistry();
    const scope = createScope('interview-answer', 'qa-1');
    const store = registry.getOrCreate(scope);
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);

    unsubscribe();
    store.publish({
      scope,
      phase: 'streaming',
      rawText: '已收到的内容',
    });

    expect(listener).not.toHaveBeenCalled();
    expect(store.getSnapshot().rawText).toBe('已收到的内容');
    expect(registry.getOrCreate(scope)).toBe(store);
  });

  it('终态快照在最后一个订阅解除后自动释放，避免历史请求残留', () => {
    const registry = createAiTaskPresentationRegistry();
    const scope = createScope('interview-answer', 'qa-terminal');
    const store = registry.getOrCreate(scope);
    const unsubscribe = store.subscribe(vi.fn());

    store.publish({
      scope,
      phase: 'completed',
      rawText: '已完成的回答',
    });
    unsubscribe();

    const replacement = registry.getOrCreate(scope);
    expect(replacement).not.toBe(store);
    expect(replacement.getSnapshot()).toMatchObject({
      phase: 'idle',
      rawText: '',
    });
  });

  it('释放请求作用域后不会保留旧快照，且重复释放安全', () => {
    const registry = createAiTaskPresentationRegistry();
    const scope = createScope('interview-answer', 'qa-1');
    const store = registry.getOrCreate(scope);
    store.publish({
      scope,
      phase: 'failed',
      rawText: '失败前内容',
    });

    registry.release(scope);
    registry.release(scope);

    const replacement = registry.getOrCreate(scope);
    expect(replacement).not.toBe(store);
    expect(replacement.getSnapshot()).toMatchObject({
      phase: 'idle',
      rawText: '',
    });
  });

  it('拒绝把其他请求作用域的快照写入当前 Store', () => {
    const registry = createAiTaskPresentationRegistry();
    const scope = createScope('interview-answer', 'qa-1');
    const store = registry.getOrCreate(scope);

    expect(() =>
      store.publish({
        scope: createScope('interview-answer', 'qa-2'),
        phase: 'streaming',
        rawText: '错误归属',
      })
    ).toThrow(/scope/i);
    expect(store.getSnapshot().rawText).toBe('');
  });
});
