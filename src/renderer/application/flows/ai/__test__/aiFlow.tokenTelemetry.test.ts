// Renderer TaskRunner 不直接生成 token telemetry 的契约测试。
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  AiProviderTransportResult,
  AiQuestionInput,
} from 'lib/ai/types';
import type { AiTaskSpec } from 'lib/ai/taskSpecs/AiTaskSpec';
import type { AiTokenTelemetryUpdate } from 'preload/ai/request/aiTokenTelemetryStore';
import { UnifiedAiRequestOrchestrator } from '../aiRequestExecution';
import type { AiRequestDeps } from '../aiRequestFlowTypes';

const createLogger = () => ({
  debug: vi.fn(),
  info: vi.fn(),
  warn: vi.fn(),
  error: vi.fn(),
});

/** 创建不依赖问答字段的最小任务规格。 */
const createRawTaskSpec = (): AiTaskSpec<
  { question: string },
  AiQuestionInput,
  AiProviderTransportResult,
  string
> => ({
  taskType: 'review-plan-generation',
  composeRequest: input => ({
    question: input.question,
    requestMeta: { taskType: 'review-plan-generation' },
  }),
  resultContract: {
    resolve: result => ({ result: result.rawText, state: 'complete' as const }),
  },
});

const createMockFacade = (options: { error?: boolean } = {}) => ({
  executeAiTask: options.error
    ? vi.fn().mockRejectedValue(new Error('Test error'))
    : vi.fn().mockResolvedValue({
        rawText: '{"status":"ready"}',
        usage: {
          unit: 'token' as const,
          inputQuantity: 50,
          outputQuantity: 50,
        },
      } satisfies AiProviderTransportResult),
});

const createBaseDeps = (
  overrides: Partial<AiRequestDeps> = {}
): AiRequestDeps => ({
  aiFacade: createMockFacade(),
  logger: createLogger(),
  contextAssembler: {
    assembleAsMessages: vi.fn().mockResolvedValue({ messages: [], context: '' }),
    assembleStructured: vi.fn().mockResolvedValue({ prompt: '' }),
    assemble: vi.fn().mockResolvedValue({ prompt: '' }),
  },
  memoryProvider: {
    search: vi.fn().mockResolvedValue([]),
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
  ...overrides,
});

describe('aiFlow token telemetry', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('accepts telemetry callback in deps but does not emit from renderer flow', async () => {
    const onTokenTelemetryChange = vi.fn();
    const deps = createBaseDeps({ onTokenTelemetryChange });
    const orchestrator = new UnifiedAiRequestOrchestrator(deps);

    const outcome = await orchestrator.executeWaitTask({
      spec: createRawTaskSpec(),
      input: { question: '测试问题' },
    });

    expect(outcome).toMatchObject({
      status: 'complete',
      result: '{"status":"ready"}',
    });

    expect(onTokenTelemetryChange).not.toHaveBeenCalled();
  });

  it('keeps callback untouched when concurrent cards execute in parallel', async () => {
    const onTokenTelemetryChange = vi.fn();
    const depsA = createBaseDeps({
      onTokenTelemetryChange,
      cardId: 'card-A',
      requestId: 11,
    });
    const depsB = createBaseDeps({
      onTokenTelemetryChange,
      cardId: 'card-B',
      requestId: 22,
    });
    const orchestratorA = new UnifiedAiRequestOrchestrator(depsA);
    const orchestratorB = new UnifiedAiRequestOrchestrator(depsB);

    await Promise.all([
      orchestratorA.executeWaitTask({
        spec: createRawTaskSpec(),
        input: { question: 'Q-A' },
        cardId: 'card-A',
      }),
      orchestratorB.executeWaitTask({
        spec: createRawTaskSpec(),
        input: { question: 'Q-B' },
        cardId: 'card-B',
      }),
    ]);

    expect(onTokenTelemetryChange).not.toHaveBeenCalled();
  });

  it('keeps callback untouched when request fails', async () => {
    const onTokenTelemetryChange = vi.fn();
    const deps = createBaseDeps({
      aiFacade: createMockFacade({ error: true }),
      onTokenTelemetryChange,
    });
    const orchestrator = new UnifiedAiRequestOrchestrator(deps);

    const outcome = await orchestrator.executeWaitTask({
      spec: createRawTaskSpec(),
      input: { question: '测试问题' },
    });

    expect(outcome).toMatchObject({
      status: 'failed',
      error: { message: 'Test error' },
    });

    expect(onTokenTelemetryChange).not.toHaveBeenCalled();
  });

  it('把请求级 Token 观察器传给统一 Facade，并保留共享观察器', async () => {
    const sharedObserver = vi.fn();
    const requestObserver = vi.fn();
    const deps = createBaseDeps({ onTokenTelemetryChange: sharedObserver });
    const executeAiTask = deps.aiFacade
      .executeAiTask as ReturnType<typeof vi.fn>;
    const update: AiTokenTelemetryUpdate = {
      requestKey: 'request-1',
      lifecycle: 'completed',
      snapshot: {
        estimatedInputTokens: 4,
        estimatedOutputTokens: 5,
        source: 'estimated',
      },
    };
    executeAiTask.mockImplementation(
      async (
        _input: unknown,
        options?: {
          /** 中文：当前请求的 Token 更新观察器。 */
          onTokenTelemetryChange?: (value: AiTokenTelemetryUpdate) => void;
        }
      ) => {
        options?.onTokenTelemetryChange?.(update);
        return { rawText: '完成' } satisfies AiProviderTransportResult;
      }
    );

    const outcome = await new UnifiedAiRequestOrchestrator(deps).executeWaitTask({
      spec: createRawTaskSpec(),
      input: { question: '测试问题' },
      onTokenTelemetryChange: requestObserver,
    });

    expect(outcome.status).toBe('complete');
    expect(executeAiTask).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ onTokenTelemetryChange: expect.any(Function) })
    );
    expect(sharedObserver).toHaveBeenCalledWith(update);
    expect(requestObserver).toHaveBeenCalledWith(update);
  });
});
