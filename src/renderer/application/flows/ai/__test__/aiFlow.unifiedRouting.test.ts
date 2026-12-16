// UnifiedAiRequestOrchestrator 的唯一任务入口契约测试。
import { describe, expect, it, vi } from 'vitest';
import type { AiProviderTransportResult, AiQuestionInput } from 'lib/ai/types';
import type { AiTaskSpec } from 'lib/ai/taskSpecs/AiTaskSpec';
import { UnifiedAiRequestOrchestrator } from '../aiRequestExecution';

const createLogger = () => ({
  debug: vi.fn(),
  info: vi.fn(),
  warn: vi.fn(),
  error: vi.fn(),
});

const createOrchestrator = () =>
  new UnifiedAiRequestOrchestrator({
    aiFacade: {
      executeAiTask: vi.fn(),
    },
    logger: createLogger(),
    contextAssembler: {
      assembleAsMessages: vi.fn(),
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
      getBefore: vi.fn(() => []),
    } as never,
    getMemoryConfig: () => ({
      shortTermEnabled: false,
      longTermEnabled: false,
      shortTermN: 0,
      longTermTopK: 0,
    }),
    getAiRequestTimeoutMs: () => 10000,
    requestId: 1,
  });

/** 创建一个不依赖问答字段的最小任务规格。 */
const createRawTaskSpec = (): AiTaskSpec<
  { source: string },
  AiQuestionInput,
  AiProviderTransportResult,
  string
> => ({
  taskType: 'review-plan-generation',
  composeRequest: input => ({
    question: input.source,
    requestMeta: { taskType: 'review-plan-generation' },
  }),
  resultContract: {
    resolve: result => ({ result: result.rawText, state: 'complete' as const }),
  },
});

describe('统一 AI 任务入口', () => {
  it('不再暴露按 QA/extraction 分流的 execute 方法', () => {
    const orchestrator = createOrchestrator();

    expect(
      (orchestrator as unknown as { execute?: unknown }).execute
    ).toBeUndefined();
  });

  it('所有任务都通过同一个 executeWaitTask 入口提交 transport 结果', async () => {
    const orchestrator = createOrchestrator();
    const facade = (
      orchestrator as unknown as {
        deps: { aiFacade: { executeAiTask: ReturnType<typeof vi.fn> } };
      }
    ).deps.aiFacade;
      facade.executeAiTask.mockResolvedValue({
      rawText: '{"status":"ready"}',
      provider: { id: 'mock', displayName: 'Mock' },
    } satisfies AiProviderTransportResult);

    const outcome = await orchestrator.executeWaitTask({
      spec: createRawTaskSpec(),
      input: { source: '{"status":"ready"}' },
    });

    expect(outcome).toMatchObject({
      status: 'complete',
      result: '{"status":"ready"}',
    });
    expect(facade.executeAiTask).toHaveBeenCalledWith(
      expect.objectContaining({
        question: '{"status":"ready"}',
        requestMeta: { taskType: 'review-plan-generation' },
      }),
      expect.objectContaining({
        timingPolicy: expect.objectContaining({ mode: 'wait' }),
      })
    );
  });
});
