import { describe, expect, it, vi } from 'vitest';

import type {
  AiProviderTransportResult,
  AiTaskStreamEvent,
  AiTaskStreamSession,
} from 'lib/ai/types';
import type { AiTaskSpec } from 'lib/ai/taskSpecs/AiTaskSpec';
import {
  createAiTaskPresentationRegistry,
  type AiTaskPresentationFinalizer,
  type AiTaskPresentationRegistry,
} from '../aiTaskPresentationStore';
import type { AiRequestDeps } from '../aiRequestFlowTypes';
import { UnifiedAiRequestOrchestrator } from '../aiRequestExecution';
import { cancelUnifiedAiRequest } from '../cancelUnifiedAiRequest';

type PresentationDeps = AiRequestDeps & {
  /** 中文：测试注入的公共页面快照注册表。 */
  presentationRegistry: AiTaskPresentationRegistry;
  /** 中文：测试请求所属的会话编号。 */
  sessionId: string;
};

const createDeps = (
  /** 中文：测试用的页面快照注册表。 */
  presentationRegistry: AiTaskPresentationRegistry,
  /** 中文：向测试持有者暴露原始流事件入口。 */
  onStreamReady: (emit: (event: AiTaskStreamEvent) => void) => void,
  /** 中文：测试请求的稳定编号，用于验证同一作用域内的新旧请求隔离。 */
  requestId = 19
): PresentationDeps => {
  const streamSession: AiTaskStreamSession = {
    cancelMode: 'hard',
    cancel: vi.fn(),
    unsubscribe: vi.fn(),
  };

  return {
    aiFacade: {
      streamAiTask: vi.fn((_input, onEvent) => {
        onStreamReady(onEvent);
        return streamSession;
      }),
      cancelAiTask: vi.fn(),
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
    getAiStreamPresentationPolicy: () => ({
      enabled: false,
      contentBaseIntervalMs: 0,
      reasoningBaseIntervalMs: 0,
    }),
    requestId,
    cardId: 'card-1',
    sessionId: 'session-1',
    presentationRegistry,
  };
};

const createSpec = (
  /** 中文：同一业务作用域内用于触发旧请求替代的新旧稳定键。 */
  scopeKey = 'presentation-scope'
): AiTaskSpec<
  { question: string },
  { question: string; requestMeta: { scopeKey: string } },
  AiProviderTransportResult,
  { text: string }
> => ({
  taskType: 'review-plan-generation',
  composeRequest: input => ({
    question: input.question,
    requestMeta: { scopeKey },
  }),
  resultContract: {
    projectStreamDelta: delta => ({ text: delta.text }),
    resolve: rawResult => ({
      result: { text: rawResult.rawText },
      state: 'complete',
    }),
  },
});

describe('统一 TaskRunner 页面快照发布', () => {
  it('在公共调度节奏发布流式快照，并交付终态结果', () => {
    const presentationRegistry = createAiTaskPresentationRegistry();
    let emit: ((event: AiTaskStreamEvent) => void) | undefined;
    const deps = createDeps(presentationRegistry, onEvent => {
      emit = onEvent;
    });
    const orchestrator = new UnifiedAiRequestOrchestrator(deps);
    const scope = {
      sessionId: 'session-1',
      taskType: 'review-plan-generation' as const,
      cardId: 'card-1',
      requestId: '19',
    };
    const store = presentationRegistry.getOrCreate(scope);
    const listener = vi.fn();
    store.subscribe(listener);

    orchestrator.executeStreamTask({
      input: { question: '生成计划' },
      spec: createSpec(),
    });

    expect(store.getSnapshot()).toMatchObject({
      phase: 'requesting',
      rawText: '',
    });

    emit?.({ type: 'text-delta', delta: { text: '计划片段' } });
    expect(store.getSnapshot()).toMatchObject({
      phase: 'streaming',
      rawText: '计划片段',
      result: { text: '计划片段' },
    });

    emit?.({
      type: 'done',
      result: { rawText: '{"text":"完整计划"}' },
    });
    expect(store.getSnapshot()).toMatchObject({
      phase: 'completed',
      rawText: '{"text":"完整计划"}',
      result: { text: '{"text":"完整计划"}' },
    });
    expect(listener).toHaveBeenCalled();
  });

  it('延迟终态只在业务交付补齐结果后发布一次', () => {
    const presentationRegistry = createAiTaskPresentationRegistry();
    let emit: ((event: AiTaskStreamEvent) => void) | undefined;
    const deps = createDeps(presentationRegistry, onEvent => {
      emit = onEvent;
    });
    const orchestrator = new UnifiedAiRequestOrchestrator(deps);
    const scope = {
      sessionId: 'session-1',
      taskType: 'review-plan-generation' as const,
      cardId: 'card-1',
      requestId: '19',
    };
    const store = presentationRegistry.getOrCreate(scope);
    // 中文：保留叶子订阅，避免终态发布后注册表按无人使用规则释放 Store。
    const unsubscribe = store.subscribe(vi.fn());
    let finalizePresentation: AiTaskPresentationFinalizer | undefined;

    const session = orchestrator.executeStreamTask({
      input: { question: '生成计划' },
      spec: createSpec(),
      /** 中文：模拟公共 Delivery 入口要求流执行器暂存终态。 */
      deferPresentationTerminal: true,
      /** 中文：接收业务补齐结果后才调用的唯一终态发布器。 */
      onPresentationFinalizer: finalizer => {
        finalizePresentation = finalizer;
      },
    });

    emit?.({ type: 'done', result: { rawText: '原始计划' } });
    expect(store.getSnapshot()).toMatchObject({
      phase: 'requesting',
      rawText: '',
    });

    finalizePresentation?.({ result: { text: '业务补齐计划' } });
    expect(store.getSnapshot()).toMatchObject({
      phase: 'completed',
      rawText: '原始计划',
      result: { text: '业务补齐计划' },
    });
    session.finalizePresentation({ result: { text: '迟到结果' } });
    expect(store.getSnapshot()).toMatchObject({
      result: { text: '业务补齐计划' },
    });
    unsubscribe();
  });

  it('公共作用域取消即使底层没有回调错误事件也会发布 stopped 终态', () => {
    const presentationRegistry = createAiTaskPresentationRegistry();
    let emit: ((event: AiTaskStreamEvent) => void) | undefined;
    const deps = createDeps(presentationRegistry, onEvent => {
      emit = onEvent;
    });
    const orchestrator = new UnifiedAiRequestOrchestrator(deps);
    const scope = {
      sessionId: 'session-1',
      taskType: 'review-plan-generation' as const,
      cardId: 'card-1',
      requestId: '19',
    };
    const store = presentationRegistry.getOrCreate(scope);
    // 中文：保留页面订阅，验证取消后的终态快照而不是终态后的空闲新 Store。
    const unsubscribe = store.subscribe(vi.fn());

    orchestrator.executeStreamTask({
      input: { question: '生成计划' },
      spec: createSpec(),
    });
    emit?.({ type: 'text-delta', delta: { text: '已有内容' } });

    const cancelled = cancelUnifiedAiRequest({
      aiFacade: deps.aiFacade,
      reason: 'user_interrupt',
      scopeKey: 'presentation-scope',
    });

    expect(cancelled).toBe(true);
    expect(store.getSnapshot()).toMatchObject({
      phase: 'stopped',
      rawText: '已有内容',
    });
    unsubscribe();
  });

  it('旧请求被替代后发布 stopped 终态并允许旧页面快照释放', () => {
    const presentationRegistry = createAiTaskPresentationRegistry();
    let firstEmit: ((event: AiTaskStreamEvent) => void) | undefined;
    let secondEmit: ((event: AiTaskStreamEvent) => void) | undefined;
    const firstDeps = createDeps(presentationRegistry, onEvent => {
      firstEmit = onEvent;
    }, 19);
    const secondDeps = createDeps(presentationRegistry, onEvent => {
      secondEmit = onEvent;
    }, 20);
    const firstOrchestrator = new UnifiedAiRequestOrchestrator(firstDeps);
    const secondOrchestrator = new UnifiedAiRequestOrchestrator(secondDeps);
    const scope = {
      sessionId: 'session-1',
      taskType: 'review-plan-generation' as const,
      cardId: 'card-1',
      requestId: '19',
    };
    const oldStore = presentationRegistry.getOrCreate(scope);
    const listener = vi.fn();
    const unsubscribe = oldStore.subscribe(listener);
    const onDiscarded = vi.fn();

    firstOrchestrator.executeStreamTask({
      input: { question: '第一次生成计划' },
      spec: createSpec(),
      onDiscarded,
    });
    secondOrchestrator.executeStreamTask({
      input: { question: '第二次生成计划' },
      spec: createSpec(),
    });

    firstEmit?.({
      type: 'done',
      result: { rawText: '{"text":"旧请求结果"}' },
    });

    expect(oldStore.getSnapshot()).toMatchObject({
      phase: 'stopped',
      rawText: '',
    });
    expect(onDiscarded).toHaveBeenCalledTimes(1);
    expect(secondEmit).toBeDefined();
    expect(listener).toHaveBeenCalled();

    unsubscribe();
    const releasedStore = presentationRegistry.getOrCreate(scope);
    expect(releasedStore).not.toBe(oldStore);
    expect(releasedStore.getSnapshot().phase).toBe('idle');
  });
});
