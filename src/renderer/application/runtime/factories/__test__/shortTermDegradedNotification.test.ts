// 验证面试问答运行时把短期记忆降级接入消息中心。
import { describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ notify: vi.fn(), recordHistory: vi.fn(), createRuntime: vi.fn() }));
vi.mock('../../bootstrap/notificationRuntime', () => ({ getNotificationRuntime: () => ({ center: { notify: mocks.notify, recordHistory: mocks.recordHistory } }) }));
vi.mock('../createAiTaskRuntime', () => ({ createAiTaskRuntimeFactory: mocks.createRuntime }));

import { createInterviewAnswerApplicationService } from '../createInterviewAnswerApplicationService';

describe('短期记忆降级通知', () => {
  it('通过应用运行时传递警告，不把当前问题暴露在通知中', () => {
    mocks.createRuntime.mockImplementation(() => ({ createBusinessAdapter: () => ({}), updateMemoryDeps: vi.fn() }));
    createInterviewAnswerApplicationService({
      aiFacade: {}, logger: {}, contextAssembler: {}, memoryProvider: {}, interviewCardRepository: {},
      getMemoryConfig: () => ({}), getAiRequestTimeoutMs: () => 1000, persistencePort: {},
    } as never);
    mocks.createRuntime.mock.calls[0][0].onShortTermMemoryDegraded();
    expect(mocks.notify).toHaveBeenCalledWith(expect.objectContaining({
      code: 'short_term_context_degraded', level: 'warning',
      messageTranslation: { key: 'aiNotifications.shortTermContextDegraded' },
    }));
    mocks.createRuntime.mock.calls[0][0].onContextBudgetTrimmed({ removedShortTermTurns: 1, removedLongTermBlocks: 2 });
    expect(mocks.notify).toHaveBeenCalledWith(expect.objectContaining({
      code: 'ai_context_budget_trimmed',
      messageTranslation: { key: 'aiNotifications.contextBudgetTrimmed' },
    }));
    mocks.createRuntime.mock.calls[0][0].onMemorySearchDegraded({ reason: 'timeout' });
    expect(mocks.recordHistory).toHaveBeenCalledWith(expect.objectContaining({
      code: 'memory_search_degraded',
      messageTranslation: { key: 'aiNotifications.memorySearchDegraded' },
    }));
    expect(mocks.notify).not.toHaveBeenCalledWith(expect.objectContaining({
      code: 'memory_search_degraded',
    }));
  });
});
