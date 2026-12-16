import { formatCurrentInterviewQuestion } from 'lib/ai/taskSpecs/formatInterviewKnowledge';
// End-to-end integration tests for aiRequestExecution with assembleAsMessages.
import { describe, expect, it, vi } from 'vitest';
import { UnifiedAiRequestOrchestrator } from '../aiRequestExecution';
import { buildInterviewAnswerTaskInput } from '../buildInterviewAnswerTaskInput';
import { createInterviewAnswerTaskSpec } from 'lib/ai/taskSpecs/interviewAnswerTaskSpec';
import { buildQaTelemetryGroupId } from 'renderer/domain/ai/qaTelemetryGroup';
import type {
  AiAnswer,
  AiMessage,
  AiTaskStreamEvent,
  AiTaskStreamSession,
} from 'lib/ai/types';
import type { AssembledContextMessages, ContextAssembler } from 'lib/memory/contracts/ContextAssembler';
import type { MemoryProvider } from 'lib/memory/contracts/MemoryProvider';
import type { InterviewCardSnapshot } from '../../../cards/InterviewCardSnapshot';
import type { AiServiceFacade } from 'renderer/facade/domain/InterviewFacade';
import { SessionInterviewCardRepository } from '../../../cards/SessionInterviewCardRepository';
import { SessionInterviewCardSource } from '../../../cards/SessionInterviewCardSource';
import { DefaultContextAssembler } from 'lib/memory/context/DefaultContextAssembler';
import { MemorySearchDegradedError } from 'lib/memory/contracts/MemoryProvider';
const createLogger = () => ({
  debug: vi.fn(),
  info: vi.fn(),
  warn: vi.fn(),
  error: vi.fn(),
});

/**
 * Creates mock dependencies for aiRequestExecution testing.
 */
const createExecutionDeps = (overrides: {
  contextAssembler?: ContextAssembler;
  memoryProvider?: MemoryProvider;
  logger?: ReturnType<typeof createLogger>;
  } = {}) => {
  const aiFacade: AiServiceFacade = {
    executeAiTask: vi.fn(async () => ({
      rawText: JSON.stringify({
        summary: 'Test summary',
        keyPoints: ['Point 1'],
        explanation: 'Test explanation',
      }),
    })),
    streamAiTask: vi.fn((
      _input: unknown,
      onEvent: (event: AiTaskStreamEvent) => void
    ): AiTaskStreamSession => {
      setTimeout(() => {
        onEvent({
          type: 'done',
          result: {
            rawText: JSON.stringify({
            summary: 'Test summary',
            keyPoints: ['Point 1'],
            explanation: 'Test explanation',
            }),
          },
        });
      }, 0);
      return {
        cancelMode: 'hard' as const,
        cancel: vi.fn(),
        unsubscribe: vi.fn(),
      };
    }),
    cancelAiTask: vi.fn(),
  };
  const logger = overrides.logger ?? createLogger();
  const memoryProvider: MemoryProvider = overrides.memoryProvider ?? {
    search: vi.fn(async () => []),
    write: vi.fn(async () => undefined),
  };
  const contextAssembler = overrides.contextAssembler ?? createMessagesAssembler([]);

  return {
    aiFacade,
    logger,
    contextAssembler,
    memoryProvider,
    getMemoryConfig: () => ({
      shortTermEnabled: true,
      longTermEnabled: false,
      shortTermN: 2,
      longTermTopK: 0,
    }),
    interviewCardRepository: new SessionInterviewCardRepository(
      new SessionInterviewCardSource([])
    ),
    getAiRequestTimeoutMs: () => 10000,
    requestId: 1,
    cardId: 'test-card',
    sessionId: 'test-session',
    isRequestActive: () => true,
    onMemorySearchDegraded: vi.fn(),
  };
};

/**
 * Creates a mock ContextAssembler that implements assembleAsMessages.
 */
const createMessagesAssembler = (messages: AiMessage[]): ContextAssembler => ({
  assembleAsMessages: vi.fn(async (): Promise<AssembledContextMessages> => ({
    question: 'Current question?',
    messages,
  })),
  assembleStructured: vi.fn(async () => ({
    question: 'Current question?',
    prompt: 'test prompt',
  })),
  assemble: vi.fn(async () => 'test prompt'),
});

const executeQaRequest = async (
  deps: ReturnType<typeof createExecutionDeps>,
  question: string
) => {
  const orchestrator = new UnifiedAiRequestOrchestrator(deps);
  const groupId = buildQaTelemetryGroupId({
    cardId: deps.cardId,
    sessionId: deps.sessionId,
    requestId: deps.requestId,
  });
  const taskInput = (
    await buildInterviewAnswerTaskInput(
      {
        ...deps,
        groupId,
      },
      question
    )
  ).structuredInput;
  return new Promise((resolve, reject) => {
    orchestrator.executeStreamTask({
      spec: createInterviewAnswerTaskSpec(),
      input: taskInput,
      groupId,
      onStreamEvent: event => {
        if (event.type === 'done') {
          resolve(event.outcome.result);
          return;
        }
        if (event.type === 'error') {
          reject(
            event.outcome.status === 'failed' ? event.outcome.error : event.error
          );
        }
      },
    });
  });
};

/**
 * Creates interview card snapshots.
 */
const createSnapshot = (
  overrides: Partial<InterviewCardSnapshot>
): InterviewCardSnapshot => ({
  cardId: 'card-1',
  questionText: 'Question',
  summary: overrides.summary ?? overrides.answerText,
  createdAt: 1,
  ...overrides,
});

describe('aiRequestExecution - assembleAsMessages integration', () => {
  it('输入准备失败也向业务交付边界报告统一生命周期', async () => {
    const deps = createExecutionDeps();
    const taskInput = (
      await buildInterviewAnswerTaskInput(deps, '准备失败')
    ).structuredInput;
    const preparationError = new Error('上下文准备失败');
    const onLifecycle = vi.fn();

    const outcome = await new UnifiedAiRequestOrchestrator(deps).executeWaitTask({
      spec: createInterviewAnswerTaskSpec(),
      input: taskInput,
      requestId: 42,
      sessionId: 'session-preparation-failure',
      prepareInput: async () => {
        throw preparationError;
      },
      onLifecycle,
    });

    expect(outcome).toMatchObject({ status: 'failed', error: preparationError });
    expect(onLifecycle).toHaveBeenCalledWith(
      expect.objectContaining({ requestId: 42 })
    );
  });

  it('最终结果交付模式不会把 transport 增量投递给业务层', async () => {
    const deps = createExecutionDeps();
    const orchestrator = new UnifiedAiRequestOrchestrator(deps);
    const taskInput = (
      await buildInterviewAnswerTaskInput(deps, '最终结果任务')
    ).structuredInput;
    const outcome = await orchestrator.executeWaitTask({
      spec: createInterviewAnswerTaskSpec(),
      input: taskInput,
    });

    expect(outcome.status).toBe('complete');
    expect(deps.aiFacade.executeAiTask).toHaveBeenCalledOnce();
    expect(deps.aiFacade.streamAiTask).not.toHaveBeenCalled();
  });

  it('等待型请求只向业务观察器交付一次实际发送的请求输入', async () => {
    const deps = createExecutionDeps();
    const taskInput = (
      await buildInterviewAnswerTaskInput(deps, '只观察一次')
    ).structuredInput;
    const onPreparedInput = vi.fn();

    const outcome = await new UnifiedAiRequestOrchestrator(deps).executeWaitTask({
      spec: createInterviewAnswerTaskSpec(),
      input: taskInput,
      onPreparedInput,
    });

    expect(outcome.status).toBe('complete');
    expect(onPreparedInput).toHaveBeenCalledOnce();
  });

  it('uses assembleAsMessages when available to pass messages to AI provider', async () => {
    const messages: AiMessage[] = [
      { role: 'system', content: 'System instruction' },
      { role: 'user', content: 'Previous question' },
      { role: 'assistant', content: 'Previous answer' },
      { role: 'user', content: 'Current question?' },
    ];
    const contextAssembler = createMessagesAssembler(messages);
    const deps = createExecutionDeps({ contextAssembler });

    await executeQaRequest(deps, 'Current question?');

    // Should call assembleAsMessages
    expect(contextAssembler.assembleAsMessages).toHaveBeenCalledWith(
      expect.objectContaining({
        question: 'Current question?',
        shortTermEnabled: true,
        shortTermN: 2,
      })
    );

    // Should pass messages to AI provider
    expect(deps.aiFacade.streamAiTask).toHaveBeenCalledWith(
      expect.objectContaining({
        question: 'Current question?',
        messages: [
          { role: 'system', content: 'System instruction' },
          { role: 'user', content: 'Previous question' },
          { role: 'assistant', content: 'Previous answer' },
          { role: 'user', content: formatCurrentInterviewQuestion('Current question?') },
        ],
      }),
      expect.any(Function),
      expect.objectContaining({
        timingPolicy: expect.objectContaining({ mode: 'stream' }),
      })
    );
  });

  it('converts short-term entries to message pairs in assembleAsMessages', async () => {
    const contextAssembler = createMessagesAssembler([]);
    const deps = createExecutionDeps({ contextAssembler });
    deps.interviewCardRepository = new SessionInterviewCardRepository(
      new SessionInterviewCardSource([
        createSnapshot({
          cardId: 'card-1',
          questionText: 'Q1',
          answerText: 'A1',
          createdAt: 1,
        }),
        createSnapshot({
          cardId: 'card-2',
          questionText: 'Q2',
          answerText: 'A2',
          createdAt: 2,
        }),
      ])
    );

    await executeQaRequest({ ...deps, cardId: 'card-2' }, 'Current question?');

    // Verify assembleAsMessages was called with short term entries
    const assembleCall = (contextAssembler.assembleAsMessages as ReturnType<typeof vi.fn>).mock.calls[0];
    // Repository returns cards before card-2 (just card-1), so 1 entry
    expect(assembleCall[0].shortTermEntries.length).toBeGreaterThanOrEqual(1);
    expect(assembleCall[0].shortTermEntries[0]).toEqual({
      question: 'Q1',
      answer: 'A1',
    });
  });

  it('works with streaming when assembleAsMessages is used', async () => {
    const messages: AiMessage[] = [
      { role: 'user', content: 'Current question?' },
    ];
    const contextAssembler = createMessagesAssembler(messages);
    const deps = createExecutionDeps({ contextAssembler });

    // Setup streaming facade
    deps.aiFacade.streamAiTask = vi.fn((
      _input: unknown,
      onEvent: (event: AiTaskStreamEvent) => void
    ): AiTaskStreamSession => {
      // Verify messages are passed to stream
      expect(_input).toEqual(
        expect.objectContaining({
          messages: [
            { role: 'user', content: formatCurrentInterviewQuestion('Current question?') },
          ],
        })
      );

      // Simulate stream events
      setTimeout(() => {
        onEvent({
          type: 'text-delta',
          delta: { text: '{"summary":"Stream summary",' },
        });
        onEvent({
          type: 'done',
          result: {
            rawText: JSON.stringify({
              summary: 'Stream summary',
              keyPoints: ['k1'],
              explanation: 'Stream explanation',
            }),
          },
        });
      }, 0);

      return {
        cancelMode: 'hard' as const,
        cancel: vi.fn(),
        unsubscribe: vi.fn(),
      };
    });

    const result = (await executeQaRequest(deps, 'Current question?')) as AiAnswer;

    expect(result.summary).toBe('Stream summary');
    expect(deps.aiFacade.streamAiTask).toHaveBeenCalled();
  });

  it('injects qa telemetry groupId into requestMeta based on cardId', async () => {
    const deps = createExecutionDeps();
    await executeQaRequest({ ...deps, cardId: 'card-telemetry' }, 'Q');

    expect(deps.aiFacade.streamAiTask).toHaveBeenCalledWith(
      expect.objectContaining({
        requestMeta: expect.objectContaining({
          groupId:
            'qa:session:test-session:card:card-telemetry:request:1',
        }),
      }),
      expect.any(Function),
      expect.objectContaining({
        timingPolicy: expect.objectContaining({ mode: 'stream' }),
      })
    );
  });

  it('falls back to assembleStructured when assembleAsMessages is not available', async () => {
    const contextAssembler: ContextAssembler = {
      assembleStructured: vi.fn(async () => ({
        question: 'Current question?',
        context: 'Test context',
        prompt: 'Test prompt',
      })),
      assemble: vi.fn(async () => 'Test prompt'),
    };
    const deps = createExecutionDeps({ contextAssembler });

    await executeQaRequest(deps, 'Current question?');

    // Should use assembleStructured
    expect(contextAssembler.assembleStructured).toHaveBeenCalled();

    // Should pass context in traditional format
    expect(deps.aiFacade.streamAiTask).toHaveBeenCalledWith(
      expect.objectContaining({
        question: 'Current question?',
        context: 'Test context',
      }),
      expect.any(Function),
      expect.objectContaining({
        timingPolicy: expect.objectContaining({ mode: 'stream' }),
      })
    );
  });

  it('includes long-term memory in messages when enabled', async () => {
    const memoryProvider: MemoryProvider = {
      search: vi.fn(async () => [
        { id: 'm1', content: 'Memory block 1' },
        { id: 'm2', content: 'Memory block 2' },
      ]),
      write: vi.fn(),
    };
    // Use real DefaultContextAssembler for integration testing
    const contextAssembler = new DefaultContextAssembler({ logger: createLogger() });
    const deps = createExecutionDeps({
      contextAssembler,
      memoryProvider,
    });
    deps.getMemoryConfig = () => ({
      shortTermEnabled: false,
      longTermEnabled: true,
      shortTermN: 0,
      longTermTopK: 2,
    });

    await executeQaRequest(deps, 'Current question?');

    // Should call memory search
    expect(memoryProvider.search).toHaveBeenCalledWith({
      question: 'Current question?',
      topK: 2,
      knowledgeBaseIds: undefined,
      onTiming: expect.any(Function),
    });

    // Should include memory results in messages passed to AI
    const requestMock = deps.aiFacade.streamAiTask as ReturnType<typeof vi.fn>;
    const aiCall = requestMock.mock.calls[0];
    expect(aiCall[0].messages).toBeDefined();
    expect(aiCall[0].messages.length).toBeGreaterThanOrEqual(1);
  });

  it('handles degraded memory search gracefully', async () => {
    const memoryProvider: MemoryProvider = {
      search: vi.fn(async () => {
        throw new MemorySearchDegradedError('test_degraded');
      }),
      write: vi.fn(),
    };
    // Use real DefaultContextAssembler for integration testing
    const logger = createLogger();
    const contextAssembler = new DefaultContextAssembler({ logger });
    const deps = createExecutionDeps({
      contextAssembler,
      memoryProvider,
    });
    deps.getMemoryConfig = () => ({
      shortTermEnabled: false,
      longTermEnabled: true,
      shortTermN: 0,
      longTermTopK: 2,
    });
    deps.onMemorySearchDegraded = vi.fn();
    deps.logger = logger;

    await executeQaRequest(deps, 'Current question?');

    // Should still complete successfully
    expect(deps.aiFacade.streamAiTask).toHaveBeenCalled();

    // Should log degraded event
    expect(logger.warn).toHaveBeenCalledWith(
      'memory_search_degraded',
      expect.any(Object)
    );
  });

  it('logs ai request lifecycle with messages format', async () => {
    const messages: AiMessage[] = [
      { role: 'system', content: 'System' },
      { role: 'user', content: 'Question' },
    ];
    const contextAssembler = createMessagesAssembler(messages);
    const deps = createExecutionDeps({ contextAssembler });

    await executeQaRequest(deps, 'Question');

    // 上下文装配仍然记录统一的准备阶段生命周期。
    expect(deps.logger.info).toHaveBeenCalledWith(
      'context.assemble.start',
      expect.objectContaining({
        requestId: 1,
        cardId: 'test-card',
        status: 'start',
      })
    );
    expect(deps.logger.info).toHaveBeenCalledWith(
      'context.assemble.end',
      expect.objectContaining({
        requestId: 1,
        cardId: 'test-card',
        status: 'success',
      })
    );
  });

  it('attaches task-scoped request metadata for card answers', async () => {
    const deps = createExecutionDeps();

    await executeQaRequest(deps, 'Current question?');

    expect(deps.aiFacade.streamAiTask).toHaveBeenCalledWith(
      expect.objectContaining({
        question: 'Current question?',
        requestMeta: {
          taskType: 'interview-answer',
          scopeKey: 'interview-answer:session:test-session:card:test-card',
          groupId: 'qa:session:test-session:card:test-card:request:1',
          cancelPolicy: 'supersede',
        },
      }),
      expect.any(Function),
      expect.objectContaining({
        timingPolicy: expect.objectContaining({ mode: 'stream' }),
      })
    );
  });

  it('exposes the complete task Outcome without changing the transport input', async () => {
    const deps = createExecutionDeps();
    const orchestrator = new UnifiedAiRequestOrchestrator(deps);

    const outcome = await orchestrator.executeWaitTask({
      spec: createInterviewAnswerTaskSpec(),
      input: { question: 'Current question?' },
    });

    expect(outcome.status).toBe('complete');
    if (outcome.status === 'failed') {
      throw outcome.error;
    }
    expect(outcome.status).not.toBe('discarded');
    if (outcome.status === 'discarded') {
      throw new Error(`QA 测试请求被公共层丢弃：${outcome.reason}`);
    }
    expect(outcome.result.summary).toBe('Test summary');
    expect(outcome.quality).toEqual(
      expect.objectContaining({
        state: 'complete',
        contractVersion: 'interview-answer-v1',
      })
    );
    expect(deps.aiFacade.executeAiTask).toHaveBeenCalledWith(
      expect.objectContaining({
        question: 'Current question?',
      }),
      expect.objectContaining({
        timingPolicy: expect.objectContaining({ mode: 'wait' }),
      })
    );
    expect(deps.aiFacade.streamAiTask).not.toHaveBeenCalled();
  });
});
