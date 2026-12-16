import { describe, expect, it, vi } from 'vitest';
import { DefaultContextAssembler } from 'lib/memory/context/DefaultContextAssembler';
import type { AiTaskPreparationDeps } from '../aiRequestFlowTypes';
import { buildInterviewAnswerTaskInput } from '../buildInterviewAnswerTaskInput';

describe('并发问答短期上下文', () => {
  it('长期检索卡住时按面试等待上限继续发送并保留短期历史', async () => {
    vi.useFakeTimers();
    try {
      const notify = vi.fn();
      const deps = {
        sessionId: 's', cardId: 'b', requestId: 2,
        logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
        contextAssembler: new DefaultContextAssembler(),
        memoryProvider: { search: () => new Promise(() => {}) },
        interviewCardRepository: { getBeforeForContext: vi.fn().mockResolvedValue([{ cardId: 'a', questionText: '前题', summary: '摘要', createdAt: 1 }]) },
        getMemoryConfig: () => ({ shortTermEnabled: true, shortTermN: 2, longTermEnabled: true, longTermTopK: 2 }),
        getAiRequestTimeoutMs: () => 10000, onMemorySearchDegraded: notify,
      } as unknown as AiTaskPreparationDeps;
      const pending = buildInterviewAnswerTaskInput(deps, '当前问题');
      await vi.advanceTimersByTimeAsync(1500);
      expect((await pending).structuredInput.messages).toEqual([
        { role: 'user', content: '前题' }, { role: 'assistant', content: '摘要' }, { role: 'user', content: '当前问题' },
      ]);
      expect(notify).toHaveBeenCalledWith({ reason: 'timeout' });
    } finally { vi.useRealTimers(); }
  }, 1000);
  it('长期检索超时后的迟到结果不会改变已准备的回答上下文', async () => {
    vi.useFakeTimers();
    try {
      let complete: (value: unknown) => void = () => {};
      const search = new Promise(resolve => { complete = resolve; });
      const deps = {
        sessionId: 's', cardId: 'b', requestId: 2,
        logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
        contextAssembler: new DefaultContextAssembler(), memoryProvider: { search: () => search },
        interviewCardRepository: { getBeforeForContext: vi.fn().mockResolvedValue([]) },
        getMemoryConfig: () => ({ shortTermEnabled: true, shortTermN: 2, longTermEnabled: true, longTermTopK: 2 }),
        getAiRequestTimeoutMs: () => 10000, onMemorySearchDegraded: vi.fn(),
      } as unknown as AiTaskPreparationDeps;
      const pending = buildInterviewAnswerTaskInput(deps, '当前问题');
      await vi.advanceTimersByTimeAsync(1500);
      const result = await pending;
      complete([{ id: 'late', content: '迟到资料' }]);
      await Promise.resolve();
      expect(result.structuredInput.messages).toEqual([{ role: 'user', content: '当前问题' }]);
      expect(result.structuredInput.longTermMemory).toBeUndefined();
    } finally { vi.useRealTimers(); }
  });
  it('长期检索服务未配置时仍保留短期问答并提示降级', async () => {
    const notify = vi.fn();
    const deps = {
      sessionId: 's', cardId: 'b', requestId: 2,
      logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
      contextAssembler: new DefaultContextAssembler(),
      memoryProvider: { search: vi.fn().mockRejectedValue({ code: 'provider_not_configured' }) },
      interviewCardRepository: { getBeforeForContext: vi.fn().mockResolvedValue([{ cardId: 'a', questionText: '前题', summary: '摘要', createdAt: 1 }]) },
      getMemoryConfig: () => ({ shortTermEnabled: true, shortTermN: 2, longTermEnabled: true, longTermTopK: 2 }),
      getAiRequestTimeoutMs: () => 10000, onMemorySearchDegraded: notify,
    } as unknown as AiTaskPreparationDeps;
    const result = await buildInterviewAnswerTaskInput(deps, '当前问题');
    expect(result.structuredInput.messages).toEqual([{ role: 'user', content: '前题' }, { role: 'assistant', content: '摘要' }, { role: 'user', content: '当前问题' }]);
    expect(notify).toHaveBeenCalledOnce();
  });
  it('消息中心发生异常时也不阻断当前问题', async () => {
    const deps = {
      sessionId: 's', cardId: 'b', requestId: 2,
      logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
      contextAssembler: new DefaultContextAssembler(), memoryProvider: { search: vi.fn().mockRejectedValue(new Error('不可用')) },
      interviewCardRepository: { getBeforeForContext: vi.fn().mockResolvedValue([]) },
      getMemoryConfig: () => ({ shortTermEnabled: true, shortTermN: 2, longTermEnabled: true, longTermTopK: 2 }),
      getAiRequestTimeoutMs: () => 10000, onMemorySearchDegraded: () => { throw new Error('通知失败'); },
    } as unknown as AiTaskPreparationDeps;
    expect((await buildInterviewAnswerTaskInput(deps, '当前问题')).structuredInput.question).toBe('当前问题');
  });
  it('实际检索结果以完整条目及准确消息位置交给预算策略', async () => {
    const deps = {
      sessionId: 's', cardId: 'b', requestId: 2,
      logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
      contextAssembler: new DefaultContextAssembler(),
      memoryProvider: { search: vi.fn().mockResolvedValue([{ id: '1', content: '资料甲' }, { id: '2', content: '资料乙' }]) },
      interviewCardRepository: { getBeforeForContext: vi.fn().mockResolvedValue([{ cardId: 'a', questionText: '前题', summary: '摘要', createdAt: 1 }]) },
      getMemoryConfig: () => ({ shortTermEnabled: true, shortTermN: 2, longTermEnabled: true, longTermTopK: 2 }),
      getAiRequestTimeoutMs: () => 10000,
    } as unknown as AiTaskPreparationDeps;
    const result = await buildInterviewAnswerTaskInput(deps, '当前');
    expect(result.structuredInput.longTermMemory).toEqual({ messageIndex: 2, chunks: ['资料甲', '资料乙'], details: [{}, {}] });
    expect(result.structuredInput.messages?.[2].content).toBe('Memory context:\n资料甲\n\n资料乙');
  });
  it('历史读取失败时继续发送当前问题并提示短期记忆降级', async () => {
    const onShortTermMemoryDegraded = vi.fn();
    const deps = {
      sessionId: 'session-1', cardId: 'b', requestId: 2,
      logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
      contextAssembler: new DefaultContextAssembler(), memoryProvider: {},
      interviewCardRepository: { getBeforeForContext: vi.fn().mockRejectedValue(new Error('数据库不可用')) },
      getMemoryConfig: () => ({ shortTermEnabled: true, shortTermN: 2, longTermEnabled: false, longTermTopK: 0 }),
      getAiRequestTimeoutMs: () => 10000, onShortTermMemoryDegraded,
    } as unknown as AiTaskPreparationDeps;
    const result = await buildInterviewAnswerTaskInput(deps, '补充问题');
    expect(result.structuredInput.messages).toEqual([{ role: 'user', content: '补充问题' }]);
    expect(onShortTermMemoryDegraded).toHaveBeenCalledOnce();
  });
  it('历史读取失败时采用已验证的同会话安全快照', async () => {
    const onShortTermMemoryDegraded = vi.fn();
    const deps = {
      sessionId: 's', cardId: 'b', requestId: 2,
      logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
      contextAssembler: new DefaultContextAssembler(), memoryProvider: {},
      interviewCardRepository: {
        getBeforeForContext: vi.fn().mockRejectedValue(new Error('读取失败')),
        getSafeBeforeForFallback: vi.fn().mockReturnValue([{ cardId: 'a', interviewId: 's', questionText: '前题', createdAt: 1 }]),
      },
      getMemoryConfig: () => ({ shortTermEnabled: true, shortTermN: 2, longTermEnabled: false, longTermTopK: 0 }),
      getAiRequestTimeoutMs: () => 10000, onShortTermMemoryDegraded,
    } as unknown as AiTaskPreparationDeps;
    const result = await buildInterviewAnswerTaskInput(deps, '当前问题');
    expect(result.structuredInput.messages).toEqual([{ role: 'user', content: '前题' }, { role: 'user', content: '当前问题' }]);
    expect(onShortTermMemoryDegraded).toHaveBeenCalledOnce();
  });
  it('历史读取长时间无响应时及时降级并继续当前问题', async () => {
    vi.useFakeTimers();
    try {
      const notify = vi.fn();
      const deps = {
        sessionId: 's', cardId: 'b', requestId: 2,
        logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
        contextAssembler: new DefaultContextAssembler(), memoryProvider: {},
        interviewCardRepository: { getBeforeForContext: () => new Promise(() => {}) },
        getMemoryConfig: () => ({ shortTermEnabled: true, shortTermN: 2, longTermEnabled: false, longTermTopK: 0 }),
        getAiRequestTimeoutMs: () => 10000, onShortTermMemoryDegraded: notify,
      } as unknown as AiTaskPreparationDeps;
      const pending = buildInterviewAnswerTaskInput(deps, '当前问题');
      await vi.advanceTimersByTimeAsync(500);
      expect((await pending).structuredInput.question).toBe('当前问题');
      expect(notify).toHaveBeenCalledOnce();
    } finally { vi.useRealTimers(); }
  });
  it('历史读取恢复后下一题自动恢复使用完整摘要', async () => {
    const notify = vi.fn();
    const deps = {
      sessionId: 's', cardId: 'b', requestId: 2,
      logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
      contextAssembler: new DefaultContextAssembler(), memoryProvider: {},
      interviewCardRepository: { getBeforeForContext: vi.fn().mockRejectedValueOnce(new Error('失败')).mockResolvedValueOnce([{ cardId: 'a', questionText: '前题', summary: '摘要', createdAt: 1 }]) },
      getMemoryConfig: () => ({ shortTermEnabled: true, shortTermN: 2, longTermEnabled: false, longTermTopK: 0 }),
      getAiRequestTimeoutMs: () => 10000, onShortTermMemoryDegraded: notify,
    } as unknown as AiTaskPreparationDeps;
    await buildInterviewAnswerTaskInput(deps, '当前问题');
    const recovered = await buildInterviewAnswerTaskInput(deps, '当前问题');
    expect(recovered.structuredInput.messages).toEqual([{ role: 'user', content: '前题' }, { role: 'assistant', content: '摘要' }, { role: 'user', content: '当前问题' }]);
    expect(notify).toHaveBeenCalledOnce();
  });
  it('读取会话的完整历史摘要并发送给模型', async () => {
    const getBeforeForContext = vi.fn(async () => [
      {
        cardId: 'a',
        questionText: '先前问题',
        summary: '已完成摘要',
        createdAt: 1,
      },
    ]);
    const deps: AiTaskPreparationDeps = {
      /** 中文：测试请求所属的会话与当前卡片。 */
      sessionId: 'session-1',
      cardId: 'b',
      requestId: 2,
      logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
      contextAssembler: new DefaultContextAssembler(),
      memoryProvider: { search: vi.fn(), write: vi.fn() } as never,
      interviewCardRepository: {
        getBeforeForContext,
        getAll: () => [],
        getById: () => undefined,
        getBefore: () => [],
        getActiveCardId: () => null,
        setActiveCardId: () => {},
        removeCard: () => {},
      },
      getMemoryConfig: () => ({
        shortTermEnabled: true,
        shortTermN: 2,
        longTermEnabled: false,
        longTermTopK: 0,
      }),
      getAiRequestTimeoutMs: () => 10000,
    };
    const result = await buildInterviewAnswerTaskInput(deps, '补充问题');
    expect(getBeforeForContext).toHaveBeenCalledWith('session-1', 'b', 2);
    expect(result.structuredInput.messages).toEqual([
      { role: 'user', content: '先前问题' },
      { role: 'assistant', content: '已完成摘要' },
      { role: 'user', content: '补充问题' },
    ]);
  });
});
