import { formatCurrentInterviewQuestion } from 'lib/ai/taskSpecs/formatInterviewKnowledge';
// TDD Tests for interview context integration in aiRequestExecution
import { describe, expect, it, vi } from 'vitest';
import { UnifiedAiRequestOrchestrator } from '../aiRequestExecution';
import { buildInterviewAnswerTaskInput } from '../buildInterviewAnswerTaskInput';
import { createInterviewAnswerTaskSpec } from 'lib/ai/taskSpecs/interviewAnswerTaskSpec';
import { createInterviewContextResumeTaskSpec } from 'lib/ai/taskSpecs/interviewContextTaskSpecs';
import { createStructuredTaskResultContract } from 'lib/ai/taskSpecs/createStructuredTaskResultContract';
import type {
  AiAnswer,
  AiMessage,
  AiTaskStreamEvent,
  AiTaskStreamSession,
} from 'lib/ai/types';
import type { AssembledContextMessages, ContextAssembler } from 'lib/memory/contracts/ContextAssembler';
import type { MemoryProvider } from 'lib/memory/contracts/MemoryProvider';
import type { AiServiceFacade } from 'renderer/facade/domain/InterviewFacade';
import { SessionInterviewCardRepository } from '../../../cards/SessionInterviewCardRepository';
import { SessionInterviewCardSource } from '../../../cards/SessionInterviewCardSource';

const createLogger = () => ({
  debug: vi.fn(),
  info: vi.fn(),
  warn: vi.fn(),
  error: vi.fn(),
});

/**
 * Creates mock dependencies for aiRequestExecution testing with interview context support.
 */
const createExecutionDeps = (overrides: {
  contextAssembler?: ContextAssembler;
  memoryProvider?: MemoryProvider;
  logger?: ReturnType<typeof createLogger>;
  getInterviewContext?: () => {
    enabled: boolean;
    compactSummary?: string;
    promptContext?: string;
  };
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
    getInterviewContext: overrides.getInterviewContext ?? (() => ({ enabled: false })),
    requestId: 1,
    cardId: 'test-card',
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
  const taskInput = (
    await buildInterviewAnswerTaskInput(
      {
        ...deps,
        groupId: `qa-card:${deps.cardId}`,
      },
      question
    )
  ).structuredInput;
  return new Promise((resolve, reject) => {
    orchestrator.executeStreamTask({
      spec: createInterviewAnswerTaskSpec(),
      input: taskInput,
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

describe('aiRequestExecution with Interview Context', () => {
  it('streams an interview-context TaskSpec through the unified TaskRunner', async () => {
    const deps = createExecutionDeps();
    const rawText = JSON.stringify({
      extractedInfo: { name: '张三' },
      generatedTitle: '候选人简历',
      compactSummary: '张三',
      contextPrompt: '候选人：张三',
    });
    const streamEvents: unknown[] = [];

    deps.aiFacade.streamAiTask = vi.fn((
      request: unknown,
      onEvent: (event: AiTaskStreamEvent) => void
    ): AiTaskStreamSession => {
      expect(request).toEqual(
        expect.objectContaining({
          question: expect.stringContaining('简历原文'),
          requestMeta: expect.objectContaining({
            taskType: 'interview-context-resume',
            scopeKey: 'interview-context-resume:session-1',
          }),
          outputJsonSchema: expect.objectContaining({ type: 'object' }),
        })
      );
      queueMicrotask(() => {
        onEvent({
          type: 'text-delta',
          delta: { text: '{"extractedInfo":{"name":"张三"}' },
        });
        onEvent({
          type: 'done',
          result: { rawText },
        });
      });
      return {
        cancelMode: 'hard',
        cancel: vi.fn(),
        unsubscribe: vi.fn(),
      };
    });

    const done = new Promise<void>((resolve, reject) => {
      const session = new UnifiedAiRequestOrchestrator(deps).executeStreamTask({
        input: { text: '简历原文', sessionId: 'session-1' },
        spec: createInterviewContextResumeTaskSpec(),
        resourcePolicy: { latencyClass: 'background' },
        onStreamEvent: event => {
          streamEvents.push(event);
          if (event.type === 'done') {
            try {
              expect(event.result).toEqual(
                expect.objectContaining({
                  extractedInfo: { name: '张三' },
                  generatedTitle: '候选人简历',
                })
              );
              resolve();
            } catch (error) {
              reject(error);
            }
          }
        },
      });

      expect(session).toEqual(
        expect.objectContaining({
          cancelMode: 'hard',
          cancel: expect.any(Function),
          unsubscribe: expect.any(Function),
        })
      );
    });

    await done;
    expect(streamEvents).toEqual([
      {
        type: 'text-delta',
        delta: { text: '{"extractedInfo":{"name":"张三"}' },
      },
      expect.objectContaining({ type: 'done' }),
    ]);
  });

  it('流式上下文 transport 失败时由公共流入口交付可恢复的 partial Outcome', async () => {
    const deps = createExecutionDeps();
    const rawText =
      '{"extractedInfo":{"name":"张三"},"generatedTitle":"候选人简历","compactSummary":"张三"';
    const streamEvents: unknown[] = [];
    deps.aiFacade.streamAiTask = vi.fn(
      (_request: unknown, onEvent: (event: AiTaskStreamEvent) => void) => {
        queueMicrotask(() => {
          onEvent({ type: 'text-delta', delta: { text: rawText } });
          onEvent({
            type: 'error',
            error: {
              code: 'retryable',
              reason: 'cancelled',
              cancelReason: 'user_interrupt',
              streamDebug: {
                accumulatedContent: rawText,
                completion: { done: false },
              },
            },
          });
        });
        return {
          cancelMode: 'hard' as const,
          cancel: vi.fn(),
          unsubscribe: vi.fn(),
        };
      }
    );

    await new Promise<void>((resolve, reject) => {
      new UnifiedAiRequestOrchestrator(deps).executeStreamTask({
        input: { text: '简历原文', sessionId: 'session-partial-outcome' },
        spec: createInterviewContextResumeTaskSpec(),
        onStreamEvent: event => {
          streamEvents.push(event);
          if (event.type !== 'error') {
            return;
          }
          try {
            expect(event.outcome.status).toBe('partial');
            if (event.outcome.status === 'failed') {
              throw event.outcome.error;
            }
            expect(event.outcome.terminalReason).toBe('cancelled');
            expect(event.outcome.result).toEqual(
              expect.objectContaining({
                extractedInfo: { name: '张三' },
                compactSummary: '张三',
              })
            );
            resolve();
          } catch (error) {
            reject(error);
          }
        },
      });
    });

    expect(streamEvents).toEqual([
      expect.objectContaining({ type: 'text-delta' }),
      expect.objectContaining({ type: 'error' }),
    ]);
  });

  it('emits a task_schema error when streamed completion cannot be parsed', async () => {
    const deps = createExecutionDeps();
    deps.aiFacade.streamAiTask = vi.fn((
      _request: unknown,
      onEvent: (event: AiTaskStreamEvent) => void
    ): AiTaskStreamSession => {
      queueMicrotask(() => {
        onEvent({ type: 'done', result: { rawText: 'not-json' } });
      });
      return {
        cancelMode: 'hard',
        cancel: vi.fn(),
        unsubscribe: vi.fn(),
      };
    });

    await new Promise<void>((resolve, reject) => {
      new UnifiedAiRequestOrchestrator(deps).executeStreamTask({
        input: { question: '生成计划' },
        spec: {
          taskType: 'review-plan-generation',
          composeRequest: input => input,
          resultContract: createStructuredTaskResultContract({
            structuredOutput: {
              selectInput: result => result.rawText,
              errorCode: 'invalid_review_plan',
            },
            interpret: result => result,
          }),
        },
        onStreamEvent: event => {
          if (event.type === 'error') {
            try {
              expect(event.error).toMatchObject({
                code: 'task_schema',
                message: 'invalid_review_plan',
                aiTaskPhase: 'task_schema',
              });
              resolve();
            } catch (error) {
              reject(error);
            }
          }
          if (event.type === 'done') {
            reject(new Error('invalid result must not emit done'));
          }
        },
      });
    });
  });

  it('流式上下文任务把语义为空的结果归类为 task_interpret', async () => {
    const deps = createExecutionDeps();
    const onInterpretError = vi.fn();
    deps.aiFacade.streamAiTask = vi.fn((
      _request: unknown,
      onEvent: (event: AiTaskStreamEvent) => void
    ): AiTaskStreamSession => {
      queueMicrotask(() => {
        onEvent({
          type: 'done',
          result: {
            rawText: JSON.stringify({
              extractedInfo: {},
              generatedTitle: '',
              compactSummary: '',
              contextPrompt: '',
            }),
          },
        });
      });
      return {
        cancelMode: 'hard',
        cancel: vi.fn(),
        unsubscribe: vi.fn(),
      };
    });

    await new Promise<void>((resolve, reject) => {
      new UnifiedAiRequestOrchestrator(deps).executeStreamTask({
        input: { text: '简历原文', sessionId: 'session-empty-stream' },
        spec: createInterviewContextResumeTaskSpec(),
        onInterpretError,
        onStreamEvent: event => {
          if (event.type === 'error') {
            try {
              expect(event.error).toMatchObject({
                code: 'invalid_ai_result',
                reason: 'empty_extraction_result',
                aiTaskPhase: 'task_interpret',
              });
              expect(event.error).not.toHaveProperty('qualityDiagnostics');
              expect(onInterpretError).toHaveBeenCalledWith(
                expect.objectContaining({
                  quality: expect.objectContaining({
                    state: 'empty',
                    corePercentage: 0,
                  }),
                  qualityDiagnostics: expect.any(Object),
                })
              );
              resolve();
            } catch (error) {
              reject(error);
            }
          }
          if (event.type === 'done') {
            reject(new Error('empty extraction must not emit done'));
          }
        },
      });
    });
  });

  it('服务端请求完成一次计费生命周期后由 Renderer 归类 QA 包装为空结果', async () => {
    const deps = createExecutionDeps();
    let completedServerLifecycleCount = 0;
    deps.aiFacade.executeAiTask = vi.fn(async () => {
      completedServerLifecycleCount += 1;
      return {
        rawText: JSON.stringify({
          summary: '错误包装',
          keyPoints: [],
          explanation: '{}',
        }),
      };
    });

    const outcome = await new UnifiedAiRequestOrchestrator(deps).executeWaitTask({
        input: { text: '简历原文', sessionId: 'session-server-schema' },
        spec: createInterviewContextResumeTaskSpec(),
      });

    expect(outcome).toMatchObject({
      status: 'failed',
      error: {
        code: 'invalid_ai_result',
        reason: 'empty_extraction_result',
        aiTaskPhase: 'task_interpret',
      },
    });

    expect(deps.aiFacade.executeAiTask).toHaveBeenCalledOnce();
    expect(deps.aiFacade.streamAiTask).not.toHaveBeenCalled();
    expect(completedServerLifecycleCount).toBe(1);
  });

  describe('interview context integration', () => {
    it('includes interview context in AI request when enabled', async () => {
      const getInterviewContext = vi.fn(() => ({
        enabled: true,
        compactSummary: '详情页展示摘要',
        promptContext: '5年经验前端工程师申请Tech Corp',
      }));
      const deps = createExecutionDeps({ getInterviewContext });

      await executeQaRequest(deps, 'Current question?');

      // Should call getInterviewContext to check if context is enabled
      expect(getInterviewContext).toHaveBeenCalled();

      // Should pass interview context to AI facade
      expect(deps.aiFacade.streamAiTask).toHaveBeenCalledWith(
        expect.objectContaining({
          question: 'Current question?',
          interviewContext: '5年经验前端工程师申请Tech Corp',
        }),
        expect.any(Function),
        expect.objectContaining({
          timingPolicy: expect.objectContaining({ mode: 'stream' }),
        })
      );
    });

    it('does not include interview context when disabled', async () => {
      const getInterviewContext = vi.fn(() => ({
        enabled: false,
      }));
      const deps = createExecutionDeps({ getInterviewContext });

      await executeQaRequest(deps, 'Current question?');

      // Should call getInterviewContext to check if context is enabled
      expect(getInterviewContext).toHaveBeenCalled();

      // Should NOT pass interview context to AI facade
      expect(deps.aiFacade.streamAiTask).toHaveBeenCalledWith(
        expect.objectContaining({
          question: 'Current question?',
        }),
        expect.any(Function),
        expect.objectContaining({
          timingPolicy: expect.objectContaining({ mode: 'stream' }),
        })
      );
      const call = (
        deps.aiFacade.streamAiTask as ReturnType<typeof vi.fn>
      ).mock.calls[0][0];
      expect(call.interviewContext).toBeUndefined();
    });

    it('does not include interview context when promptContext is empty', async () => {
      const getInterviewContext = vi.fn(() => ({
        enabled: true,
        compactSummary: '',
        promptContext: '',
      }));
      const deps = createExecutionDeps({ getInterviewContext });

      await executeQaRequest(deps, 'Current question?');

      // Should NOT pass interview context to AI facade when summary is empty
      const call = (
        deps.aiFacade.streamAiTask as ReturnType<typeof vi.fn>
      ).mock.calls[0][0];
      expect(call.interviewContext).toBeUndefined();
    });

    it('works with streaming when interview context is enabled', async () => {
      const getInterviewContext = vi.fn(() => ({
        enabled: true,
        compactSummary: '后端摘要',
        promptContext: '3年经验后端工程师',
      }));
      const deps = createExecutionDeps({ getInterviewContext });

      // Setup streaming facade
    deps.aiFacade.streamAiTask = vi.fn((
        input: unknown,
        onEvent: (event: AiTaskStreamEvent) => void
      ): AiTaskStreamSession => {
        // Verify interview context is passed to stream
        expect(input).toEqual(
          expect.objectContaining({
            question: 'Current question?',
            interviewContext: '3年经验后端工程师',
          })
        );

        // Simulate stream events
        setTimeout(() => {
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

    it('gracefully handles missing getInterviewContext hook', async () => {
      const deps = createExecutionDeps();
      // Simulate a caller that does not provide interview-context callback.
      (deps as unknown as Record<string, unknown>).getInterviewContext = undefined;

      await executeQaRequest(deps, 'Current question?');

      // Should still work without interview context
    expect(deps.aiFacade.streamAiTask).toHaveBeenCalledWith(
        expect.objectContaining({
          question: 'Current question?',
        }),
        expect.any(Function),
        expect.objectContaining({
          timingPolicy: expect.objectContaining({ mode: 'stream' }),
        })
      );
      const call = (
      deps.aiFacade.streamAiTask as ReturnType<typeof vi.fn>
      ).mock.calls[0][0];
      expect(call.interviewContext).toBeUndefined();
    });

    it('preserves existing behavior when interview context is disabled', async () => {
      const getInterviewContext = vi.fn(() => ({
        enabled: false,
      }));
      const messages: AiMessage[] = [
        { role: 'system', content: 'System instruction' },
        { role: 'user', content: 'Current question?' },
      ];
      const contextAssembler = createMessagesAssembler(messages);
      const deps = createExecutionDeps({ getInterviewContext, contextAssembler });

      await executeQaRequest(deps, 'Current question?');

      // Should still call assembleAsMessages normally
      expect(contextAssembler.assembleAsMessages).toHaveBeenCalled();

      // Should pass messages to AI provider
    expect(deps.aiFacade.streamAiTask).toHaveBeenCalledWith(
        expect.objectContaining({
          question: 'Current question?',
          messages: [
            { role: 'system', content: 'System instruction' },
            { role: 'user', content: formatCurrentInterviewQuestion('Current question?') },
          ],
        }),
        expect.any(Function),
        expect.objectContaining({
          timingPolicy: expect.objectContaining({ mode: 'stream' }),
        })
      );
    });
  });
});
