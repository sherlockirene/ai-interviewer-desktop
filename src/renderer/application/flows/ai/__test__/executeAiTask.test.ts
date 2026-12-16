// Tests for the generic AI task executor orchestration.

import { describe, expect, it, vi } from 'vitest';
import type {
  AiAnswer,
  AiProviderTransportResult,
  AiQuestionInput,
} from 'lib/ai/types';
import type { AiRequestDeps } from '../aiRequestFlowTypes';
import { createAiTimeoutError } from '../aiRequestErrors';
import { createStructuredTaskResultContract } from 'lib/ai/taskSpecs/createStructuredTaskResultContract';
import {
  executeAiTaskWithDepsOutcome,
  executeAiTaskWithOutcome,
  type ExecuteAiTaskInput,
  type ExecuteAiTaskWithDepsInput,
} from '../executeAiTask';
import { streamAiTaskWithDeps } from '../aiTaskStreamExecution';
import { tryRecoverAiTaskOutcome } from '../aiTaskResultResolver';
import { createAiTaskUserFacingStateRegistry } from '../aiTaskUserFacingState';

/** 测试专用的结果解包器；生产代码只保留 Outcome 入口。 */
const executeAiTask = async <TTaskInput, TPreparedInput, TRawResult, TResult>(
  /** 当前测试任务的公共执行参数。 */
  input: ExecuteAiTaskInput<TTaskInput, TPreparedInput, TRawResult, TResult>
): Promise<TResult> => {
  const outcome = await executeAiTaskWithOutcome(input);
  if (outcome.status === 'failed') {
    throw outcome.error;
  }
  if (outcome.status === 'discarded') {
    throw new Error(`测试任务被公共层丢弃：${outcome.reason}`);
  }
  return outcome.result;
};

/** 测试专用的依赖执行结果解包器；验证业务测试不依赖生产兼容出口。 */
const executeAiTaskWithDeps = async <
  TTaskInput,
  TPreparedInput extends AiQuestionInput,
  TResult,
>(
  /** 当前测试任务的共享 facade 执行参数。 */
  input: ExecuteAiTaskWithDepsInput<TTaskInput, TPreparedInput, TResult>
): Promise<TResult> => {
  const outcome = await executeAiTaskWithDepsOutcome(input);
  if (outcome.status === 'failed') {
    throw outcome.error;
  }
  if (outcome.status === 'discarded') {
    throw new Error(`测试任务被公共层丢弃：${outcome.reason}`);
  }
  return outcome.result;
};

describe('executeAiTask', () => {
  it('长度终态使用公共 completion 状态，不依赖服务商原始原因拼写', async () => {
    const outcome = await executeAiTaskWithOutcome({
      input: '问题',
      spec: {
        taskType: 'interview-answer',
        composeRequest: value => value,
        resultContract: {
          resolve: raw => ({ state: 'complete', result: raw.rawText }),
        },
      },
      execute: async () => ({
        rawText: '有效内容',
        completion: { state: 'truncated', finishReason: 'max_tokens' },
      }),
    });
    expect(outcome).toMatchObject({
      status: 'partial',
      terminalReason: 'length',
      result: '有效内容',
    });
  });
  it('流式长度终态缺少最终正文时保留已收到增量并正确标为长度终止', async () => {
    const deps = {
      aiFacade: {
        streamAiTask: (
          _input: unknown,
          onEvent: (event: import('lib/ai/types').AiTaskStreamEvent) => void
        ) => {
          queueMicrotask(() => {
            onEvent({ type: 'text-delta', delta: { text: '已收到内容' } });
            onEvent({
              type: 'done',
              result: {
                rawText: '',
                completion: { state: 'truncated', finishReason: 'length' },
              },
            });
          });
          return {
            cancelMode: 'hard' as const,
            cancel: vi.fn(),
            unsubscribe: vi.fn(),
          };
        },
      },
      logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
      getAiRequestTimeoutMs: () => 1000,
      requestId: 40,
    } as unknown as AiRequestDeps;
    const outcome = await new Promise<unknown>(resolve => {
      streamAiTaskWithDeps({
        deps,
        input: { question: '问题' },
        spec: {
          taskType: 'interview-answer',
          composeRequest: value => value,
          resultContract: {
            resolve: () => {
              throw new Error('截断 JSON');
            },
            recoverPartial: value =>
              value.rawText
                ? { state: 'partial', result: value.rawText }
                : undefined,
          },
        },
        onStreamEvent: event => {
          if (event.type === 'done' || event.type === 'error')
            resolve(event.outcome);
        },
      });
    });
    expect(outcome).toMatchObject({
      status: 'partial',
      result: '已收到内容',
      terminalReason: 'length',
    });
  });
  it.each(['正常解析', '部分恢复', '无有效内容'])(
    '长度终止：%s 沿用唯一结果契约且不是取消',
    async mode => {
      const raw = {
        rawText: mode === '无有效内容' ? '' : '可用内容',
        provider: { id: 'ollama' },
        completion: { finishReason: 'length' },
      };
      const outcome = await executeAiTaskWithOutcome({
        input: '问题',
        spec: {
          taskType: 'interview-answer',
          composeRequest: value => value,
          resultContract: {
            resolve: value => {
              if (mode !== '正常解析') throw new Error('JSON 不完整');
              return { state: 'complete', result: value.rawText };
            },
            recoverPartial: value =>
              value.rawText
                ? { state: 'partial', result: value.rawText }
                : undefined,
          },
        },
        execute: async () => raw,
      });
      if (mode === '无有效内容')
        expect(outcome).toMatchObject({
          status: 'failed',
          error: { code: 'ai_generation_limit_reached' },
        });
      else
        expect(outcome).toMatchObject({
          status: 'partial',
          result: '可用内容',
          terminalReason: 'length',
          cause: { code: 'ai_generation_limit_reached' },
        });
    }
  );
  it('流式准备失败也发布公共失败终态而不是留下空白状态', () => {
    const registry = createAiTaskUserFacingStateRegistry();
    const preparationError = new Error('任务输入组装失败');
    const deps: AiRequestDeps = {
      aiFacade: {} as AiRequestDeps['aiFacade'],
      logger: {
        debug: vi.fn(),
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
      },
      contextAssembler: {} as AiRequestDeps['contextAssembler'],
      memoryProvider: {} as AiRequestDeps['memoryProvider'],
      interviewCardRepository: {} as AiRequestDeps['interviewCardRepository'],
      getMemoryConfig: () => ({
        shortTermEnabled: false,
        longTermEnabled: false,
        shortTermN: 0,
        longTermTopK: 0,
      }),
      getAiRequestTimeoutMs: () => 1000,
      requestId: 31,
      sessionId: 'session-stream-preparation-failure',
      userFacingStateRegistry: registry,
    };

    let caught: unknown;
    try {
      streamAiTaskWithDeps({
        deps,
        spec: {
          taskType: 'interview-answer',
          composeRequest: () => {
            throw preparationError;
          },
          resultContract: {
            resolve: () => ({ result: 'never', state: 'complete' as const }),
          },
        },
        input: { question: '问题' },
      });
    } catch (error) {
      caught = error;
    }

    expect(caught).toBe(preparationError);
    expect(
      registry.get({
        sessionId: 'session-stream-preparation-failure',
        taskType: 'interview-answer',
        requestId: '31',
      })
    ).toMatchObject({
      status: 'failed',
      failure: { origin: 'task_contract' },
    });
  });

  it('Provider 同步启动失败也替换公共运行态为失败终态', () => {
    const registry = createAiTaskUserFacingStateRegistry();
    const providerError = { code: 'provider_not_configured' };
    const deps: AiRequestDeps = {
      aiFacade: {
        streamAiTask: vi.fn(() => {
          throw providerError;
        }),
      } as unknown as AiRequestDeps['aiFacade'],
      logger: {
        debug: vi.fn(),
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
      },
      contextAssembler: {} as AiRequestDeps['contextAssembler'],
      memoryProvider: {} as AiRequestDeps['memoryProvider'],
      interviewCardRepository: {} as AiRequestDeps['interviewCardRepository'],
      getMemoryConfig: () => ({
        shortTermEnabled: false,
        longTermEnabled: false,
        shortTermN: 0,
        longTermTopK: 0,
      }),
      getAiRequestTimeoutMs: () => 1000,
      requestId: 32,
      sessionId: 'session-stream-provider-failure',
      userFacingStateRegistry: registry,
    };

    let caught: unknown;
    try {
      streamAiTaskWithDeps({
        deps,
        spec: {
          taskType: 'interview-answer',
          composeRequest: input => input,
          resultContract: {
            resolve: () => ({ result: 'never', state: 'complete' as const }),
          },
        },
        input: { question: '问题' },
      });
    } catch (error) {
      caught = error;
    }

    expect(caught).toBe(providerError);
    expect(
      registry.get({
        sessionId: 'session-stream-provider-failure',
        taskType: 'interview-answer',
        requestId: '32',
      })
    ).toMatchObject({
      status: 'failed',
      failure: { origin: 'provider', category: 'configuration' },
    });
  });

  it('通过唯一 resultContract 解释 Provider 原始结果', async () => {
    const resolve = vi.fn((rawResult: { rawText: string }) => ({
      /** 当前任务解释后的业务结果。 */
      result: { text: rawResult.rawText },
      /** 当前结果完整，可直接交给现有业务层。 */
      state: 'complete' as const,
    }));

    const result = await executeAiTask({
      spec: {
        taskType: 'review-plan-generation',
        composeRequest: (input: { question: string }) => input,
        resultContract: { resolve },
      },
      input: { question: '生成计划' },
      execute: async () => ({ rawText: '已解析结果' }),
    });

    expect(resolve).toHaveBeenCalledWith({ rawText: '已解析结果' });
    expect(result).toEqual({ text: '已解析结果' });
  });

  it('部分结果恢复只调用 resultContract 的 recoverPartial', () => {
    const resolve = vi.fn(() => ({
      /** 正常完整结果；本测试不应调用该入口。 */
      result: { text: '完整结果' },
      /** 正常完整结果状态。 */
      state: 'complete' as const,
    }));
    const recoverPartial = vi.fn((input: { rawText: string }) => ({
      /** 从中止前累计文本恢复出的领域结果。 */
      result: { text: input.rawText },
      /** 有效但不完整的部分结果。 */
      state: 'partial' as const,
    }));

    const recovered = tryRecoverAiTaskOutcome({
      spec: {
        taskType: 'interview-answer',
        composeRequest: (input: { question: string }) => input,
        resultContract: { resolve, recoverPartial },
      },
      input: { rawText: '已收到的部分内容' },
      terminalReason: 'transport_error',
    });

    expect(recoverPartial).toHaveBeenCalledWith({
      rawText: '已收到的部分内容',
    });
    expect(resolve).not.toHaveBeenCalled();
    expect(recovered?.result).toEqual({ text: '已收到的部分内容' });
  });

  it('runs compose, execute, and interpret through a unified task spec', async () => {
    const composeRequest = vi.fn(() => ({
      question: '介绍一下你自己',
    }));
    const execute = vi.fn(async () => ({
      summary: '候选人具备相关经验',
      keyPoints: ['5年经验'],
      explanation: '说明',
    }));
    const resolve = vi.fn((answer: AiAnswer) => ({
      summary: answer.summary,
      keyPoints: answer.keyPoints,
      explanation: answer.explanation,
    }));

    const result = await executeAiTask({
      spec: {
        taskType: 'interview-answer',
        composeRequest,
        resultContract: {
          resolve: rawResult => ({
            result: resolve(rawResult as AiAnswer),
            state: 'complete' as const,
          }),
        },
      },
      input: {
        question: '介绍一下你自己',
      },
      execute,
    });

    expect(composeRequest).toHaveBeenCalledWith({
      question: '介绍一下你自己',
    });
    expect(execute).toHaveBeenCalledWith({
      question: '介绍一下你自己',
    });
    expect(resolve).toHaveBeenCalledWith({
      summary: '候选人具备相关经验',
      keyPoints: ['5年经验'],
      explanation: '说明',
    });
    expect(result.summary).toBe('候选人具备相关经验');
  });

  it('在任务解释前观察 Provider 原始结果', async () => {
    const sequence: string[] = [];
    const rawResult = { rawText: '{"title":"计划"}' };
    const onRawResult = vi.fn(() => {
      sequence.push('raw');
    });
    const resolve = vi.fn(() => {
      sequence.push('interpret');
      return { title: '计划' };
    });

    const result = await executeAiTask({
      spec: {
        taskType: 'review-plan-generation',
        composeRequest: (input: { question: string }) => input,
        resultContract: {
          resolve: rawResult => ({
            result: resolve(),
            state: 'complete' as const,
          }),
        },
      },
      input: { question: '生成计划' },
      onRawResult,
      execute: async () => rawResult,
    });

    expect(result).toEqual({ title: '计划' });
    expect(onRawResult).toHaveBeenCalledWith(rawResult);
    expect(sequence).toEqual(['raw', 'interpret']);
  });

  it('normalizes structured output before task-specific interpretation', async () => {
    const interpretResult = vi.fn((payload: Record<string, unknown>) => ({
      count: payload.count,
      title: payload.title,
    }));

    const result = await executeAiTask({
      spec: {
        taskType: 'interview-answer',
        composeRequest: (input: { prompt: string }) => input,
        resultContract: createStructuredTaskResultContract({
          structuredOutput: {
            selectInput: (rawResult: { rawText: string }) => rawResult.rawText,
            config: {
              validation: {
                rules: {
                  count: {
                    type: 'number',
                    required: true,
                    default: 0,
                  },
                  title: {
                    type: 'string',
                    required: true,
                    default: '未命名',
                  },
                },
                strictMode: false,
              },
            },
          },
          interpret: interpretResult,
        }),
      },
      input: {
        prompt: '提取结构化数据',
      },
      execute: async () => ({
        rawText: '{"count":"42"}',
      }),
    });

    expect(interpretResult).toHaveBeenCalledWith({
      count: 42,
      title: '未命名',
    });
    expect(result).toEqual({
      count: 42,
      title: '未命名',
    });
  });

  it('marks Provider execution failures as provider_transport without losing diagnostics', async () => {
    const transportError = {
      code: 'provider_empty_response',
      message: 'empty response',
      reason: 'no_content',
      streamDebug: { providerId: 'aliyun' },
      providerUsage: { inputQuantity: 5, outputQuantity: 0 },
    };

    await expect(
      executeAiTask({
        spec: {
          taskType: 'review-plan-generation',
          composeRequest: (input: { prompt: string }) => input,
          resultContract: {
            resolve: result => ({ result, state: 'complete' as const }),
          },
        },
        input: { prompt: '生成计划' },
        execute: async () => Promise.reject(transportError),
      })
    ).rejects.toMatchObject({
      ...transportError,
      aiTaskPhase: 'provider_transport',
    });
  });

  it('保留公共超时错误，不把它改写成 provider_transport', async () => {
    const timeoutError = createAiTimeoutError('total', {
      /** 本次测试模拟的公共请求超时时间。 */
      timeoutMs: 1000,
      /** 本次测试模拟的实际请求耗时。 */
      elapsedMs: 1000,
    });

    await expect(
      executeAiTask({
        spec: {
          taskType: 'review-plan-generation',
          composeRequest: (input: { prompt: string }) => input,
          resultContract: {
            resolve: result => ({ result, state: 'complete' as const }),
          },
        },
        input: { prompt: '生成计划' },
        execute: async () => Promise.reject(timeoutError),
      })
    ).rejects.toMatchObject({
      code: 'timeout',
      cancelReason: 'timeout',
      timeoutPhase: 'total',
      timeoutMs: 1000,
      elapsedMs: 1000,
    });
  });

  it('marks structured output failures as task_schema', async () => {
    await expect(
      executeAiTask({
        spec: {
          taskType: 'review-plan-generation',
          composeRequest: (input: { prompt: string }) => input,
          resultContract: createStructuredTaskResultContract({
            structuredOutput: {
              selectInput: (result: { rawText: string }) => result.rawText,
              errorCode: 'invalid_review_plan',
            },
            interpret: result => result,
          }),
        },
        input: { prompt: '生成计划' },
        execute: async () => ({ rawText: 'not-json' }),
      })
    ).rejects.toMatchObject({
      message: 'invalid_review_plan',
      aiTaskPhase: 'task_schema',
    });
  });

  it('marks domain interpretation failures as task_interpret', async () => {
    await expect(
      executeAiTask({
        spec: {
          taskType: 'review-plan-generation',
          composeRequest: (input: { prompt: string }) => input,
          resultContract: {
            resolve: () => {
              throw new Error('domain conversion failed');
            },
          },
        },
        input: { prompt: '生成计划' },
        execute: async () => ({ rawText: '{"title":"计划"}' }),
      })
    ).rejects.toMatchObject({
      message: 'domain conversion failed',
      aiTaskPhase: 'task_interpret',
    });
  });

  it('lets each task spec choose different context under the same budget', async () => {
    type TaskInput = {
      core: string;
      entries: Array<{ id: string; score: number; content: string }>;
    };
    const input: TaskInput = {
      core: 'Q',
      entries: [
        { id: 'old', score: 1, content: 'aaaa' },
        { id: 'new', score: 2, content: 'bb' },
      ],
    };
    const createSpec = (direction: 'asc' | 'desc') => ({
      taskType: 'replay-card-review' as const,
      contextPolicy: {
        selectInput: (
          taskInput: TaskInput,
          context: {
            inputBudgetTokens: number;
            tools: {
              assertWithinBudget: (content: string, budget: number) => number;
              selectWithinBudget: <T>(
                items: readonly T[],
                options: {
                  budgetTokens: number;
                  compare: (left: T, right: T) => number;
                  serialize: (item: T) => string;
                }
              ) => readonly T[];
            };
          }
        ) => {
          const coreTokens = context.tools.assertWithinBudget(
            taskInput.core,
            context.inputBudgetTokens
          );
          return {
            ...taskInput,
            entries: [
              ...context.tools.selectWithinBudget(taskInput.entries, {
                budgetTokens: context.inputBudgetTokens - coreTokens,
                compare: (left, right) =>
                  direction === 'asc'
                    ? left.score - right.score
                    : right.score - left.score,
                serialize: entry => entry.content,
              }),
            ],
          };
        },
      },
      composeRequest: (taskInput: TaskInput) =>
        taskInput.entries.map(x => x.id),
      resultContract: {
        resolve: (result: string[]) => ({ result, state: 'complete' as const }),
      },
    });

    const execute = async (prepared: string[]) => prepared;
    const lowFirst = await executeAiTask({
      spec: createSpec('asc'),
      input,
      resourcePolicy: { inputBudgetTokens: 2 },
      execute,
    });
    const highFirst = await executeAiTask({
      spec: createSpec('desc'),
      input,
      resourcePolicy: { inputBudgetTokens: 2 },
      execute,
    });

    expect(lowFirst).toEqual(['old']);
    expect(highFirst).toEqual(['new']);
  });

  it('returns a stable budget error before execution when core input is too large', async () => {
    const execute = vi.fn(async () => 'never');

    await expect(
      executeAiTask({
        spec: {
          taskType: 'replay-card-review',
          contextPolicy: {
            selectInput: (
              taskInput: { core: string },
              context: {
                inputBudgetTokens: number;
                tools: {
                  assertWithinBudget: (
                    content: string,
                    budget: number
                  ) => number;
                };
              }
            ) => {
              context.tools.assertWithinBudget(
                taskInput.core,
                context.inputBudgetTokens
              );
              return taskInput;
            },
          },
          composeRequest: taskInput => taskInput,
          resultContract: {
            resolve: result => ({ result, state: 'complete' as const }),
          },
        },
        input: { core: 'too-large' },
        resourcePolicy: { inputBudgetTokens: 1 },
        execute,
      })
    ).rejects.toMatchObject({ code: 'ai_context_budget_exceeded' });
    expect(execute).not.toHaveBeenCalled();
  });

  it('等待型任务不会因为提供展示回调而切换为流式 transport', async () => {
    const onDelta = vi.fn();

    await executeAiTask({
      spec: {
        taskType: 'interview-answer',
        composeRequest: (input: { prompt: string }) => input,
        resultContract: {
          projectStreamDelta: delta => ({ summary: delta.text }),
          resolve: result => ({ result, state: 'complete' as const }),
        },
      },
      input: { prompt: '问题' },
      execute: async _prepared => {
        return { rawText: '{"summary":"完成"}' };
      },
    });

    expect(onDelta).not.toHaveBeenCalled();
  });

  it('等待型任务不调用 resultContract 的流式投影', async () => {
    const onDelta = vi.fn();
    const projectStreamDelta = vi.fn((delta: { text: string }) => ({
      /** 当前任务用于展示的摘要增量。 */
      summary: delta.text,
    }));

    await executeAiTask({
      spec: {
        taskType: 'interview-answer',
        composeRequest: (input: { prompt: string }) => input,
        resultContract: {
          projectStreamDelta,
          resolve: () => ({
            /** 流结束后的最小领域结果。 */
            result: { summary: '完成' },
            /** 流结束结果是完整结果。 */
            state: 'complete' as const,
          }),
        },
      },
      input: { prompt: '问题' },
      execute: async _prepared => {
        return { rawText: '{"summary":"完成"}' };
      },
    });

    expect(projectStreamDelta).not.toHaveBeenCalled();
    expect(onDelta).not.toHaveBeenCalled();
  });

  it('统一流式结果契约接收公共累计的 reasoning', async () => {
    const rawText = '{"summary":"完成"}';
    const streamAiTask = vi.fn(
      (
        _input: import('lib/ai/types').AiTextTaskInput,
        onEvent: (event: import('lib/ai/types').AiTaskStreamEvent) => void
      ) => {
        queueMicrotask(() => {
          onEvent({
            type: 'text-delta',
            delta: { text: rawText, reasoning: '公共思考' },
          });
          onEvent({ type: 'done', result: { rawText } });
        });
        return {
          cancelMode: 'hard' as const,
          cancel: vi.fn(),
          unsubscribe: vi.fn(),
        };
      }
    );
    const deps: AiRequestDeps = {
      aiFacade: { streamAiTask },
      logger: {
        debug: vi.fn(),
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
      },
      contextAssembler: { assembleStructured: vi.fn(), assemble: vi.fn() },
      memoryProvider: { search: vi.fn(), write: vi.fn() },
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
      getAiRequestTimeoutMs: () => 1000,
      requestId: 39,
    };

    const result = await new Promise<{ reasoning?: string }>(
      (resolve, reject) => {
        streamAiTaskWithDeps({
          deps,
          spec: {
            taskType: 'interview-context-resume',
            composeRequest: input => input,
            resultContract: {
              resolve: rawResult => ({
                result: {
                  rawText: rawResult.rawText,
                  reasoning: rawResult.reasoning,
                },
                state: 'complete' as const,
              }),
            },
          },
          input: { question: '提取简历' },
          onStreamEvent: event => {
            if (event.type === 'done') {
              resolve(event.outcome.result);
            } else if (event.type === 'error') {
              reject(event.error);
            }
          },
        });
      }
    );

    expect(result).toEqual({ rawText, reasoning: '公共思考' });
  });

  it('uses the shared facade transport boundary for a task with dependencies', async () => {
    const transportResult: AiProviderTransportResult = {
      rawText: '{"title":"计划"}',
      model: 'mock-model',
    };
    const executeAiTaskOnFacade = vi.fn(async () => transportResult);
    const deps: AiRequestDeps = {
      aiFacade: { executeAiTask: executeAiTaskOnFacade },
      logger: {
        debug: vi.fn(),
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
      },
      contextAssembler: { assembleStructured: vi.fn(), assemble: vi.fn() },
      memoryProvider: { search: vi.fn(), write: vi.fn() },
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
      getAiRequestTimeoutMs: () => 1000,
      requestId: 7,
    };
    const onRawResult = vi.fn();

    const result = await executeAiTaskWithDeps({
      deps,
      spec: {
        taskType: 'review-plan-generation',
        composeRequest: (input: AiQuestionInput) => input,
        resultContract: createStructuredTaskResultContract({
          structuredOutput: {
            selectInput: (raw: AiProviderTransportResult) => raw.rawText,
            config: {
              validation: {
                rules: {
                  title: { type: 'string', required: true, default: '' },
                },
                strictMode: false,
              },
            },
          },
          interpret: (payload: { title: string }) => payload.title,
        }),
      },
      input: { question: '生成计划' },
      onRawResult,
    });

    expect(result).toBe('计划');
    expect(executeAiTaskOnFacade).toHaveBeenCalledWith(
      { question: '生成计划' },
      expect.objectContaining({
        timingPolicy: expect.objectContaining({ mode: 'wait' }),
      })
    );
    expect(onRawResult).toHaveBeenCalledWith(transportResult);
    expect(onRawResult).toHaveBeenCalledTimes(1);
  });

  it('依赖版任务每次请求只观察一次已组装输入', async () => {
    const onPreparedInput = vi.fn();
    const deps: AiRequestDeps = {
      aiFacade: {
        executeAiTask: vi.fn().mockResolvedValue({ rawText: '完成' }),
      },
      logger: {
        debug: vi.fn(),
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
      },
      contextAssembler: { assembleStructured: vi.fn(), assemble: vi.fn() },
      memoryProvider: { search: vi.fn(), write: vi.fn() },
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
      getAiRequestTimeoutMs: () => 1000,
      requestId: 9,
    };

    await executeAiTaskWithDepsOutcome({
      deps,
      spec: {
        taskType: 'review-plan-generation',
        composeRequest: input => input,
        resultContract: {
          resolve: () => ({ result: '完成', state: 'complete' as const }),
        },
      },
      input: { question: '生成计划' },
      resourcePolicy: { inputBudgetTokens: 100 },
      onPreparedInput,
    });

    expect(onPreparedInput).toHaveBeenCalledTimes(1);
    expect(onPreparedInput).toHaveBeenCalledWith(
      expect.objectContaining({ question: '生成计划' })
    );
  });

  it('等待型任务也向业务暴露同一个公共生命周期', async () => {
    const executeAiTaskOnFacade = vi.fn(async () => ({
      rawText: '{"title":"计划"}',
    }));
    const deps: AiRequestDeps = {
      aiFacade: { executeAiTask: executeAiTaskOnFacade },
      logger: {
        debug: vi.fn(),
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
      },
      contextAssembler: { assembleStructured: vi.fn(), assemble: vi.fn() },
      memoryProvider: { search: vi.fn(), write: vi.fn() },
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
      getAiRequestTimeoutMs: () => 1000,
      requestId: 8,
    };
    let lifecycle: import('../aiTaskLifecycle').AiTaskLifecycle | undefined;

    await executeAiTaskWithDepsOutcome({
      deps,
      spec: {
        taskType: 'review-plan-generation',
        composeRequest: (input: AiQuestionInput) => ({
          ...input,
          requestMeta: {
            scopeKey: 'wait-lifecycle-scope',
            cancelPolicy: 'supersede',
          },
        }),
        resultContract: {
          resolve: () => ({
            result: '计划',
            state: 'complete' as const,
          }),
        },
      },
      input: { question: '生成计划' },
      onLifecycle: currentLifecycle => {
        lifecycle = currentLifecycle;
      },
    });

    expect(lifecycle).toBeDefined();
    expect(lifecycle?.canCommit()).toBe(true);
  });
});
