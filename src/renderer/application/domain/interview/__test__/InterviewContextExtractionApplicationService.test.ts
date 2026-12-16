// Tests for the application-layer interview context extraction service.

import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AiTaskStreamEvent } from 'lib/ai/types';
import type { AiTaskOutcome } from '../../../flows/ai/aiTaskOutcome';
import { createAiTaskLifecycle } from '../../../flows/ai/aiTaskLifecycle';
import { createAiTaskDeliveryContext } from '../../../flows/ai/aiTaskOutcome';
import {
  createAiTaskBusinessDelivery,
  type AiTaskBusinessDelivery,
} from '../../../flows/ai/aiTaskBusinessDelivery';
import { getAiTaskUserFacingStateRegistry } from '../../../flows/ai/aiTaskUserFacingState';
import { createAiTaskBusinessAdapter } from '../../../flows/ai/aiTaskBusinessAdapter';
import { AiTaskDeliveryExecutor } from '../../../flows/ai/aiTaskDeliveryExecutor';
import { resolveAiTaskExecutionPolicyFromSettings } from '../../../flows/ai/resolveAiTaskExecutionPolicyFromSettings';

const mockExtractResumeWithActiveProvider = vi.fn();
const mockExtractJobDescriptionWithActiveProvider = vi.fn();
const mockStreamResumeExtractionWithActiveProvider = vi.fn();
const mockStreamJobDescriptionExtractionWithActiveProvider = vi.fn();
const mockCancelExtractionWithActiveProvider = vi.fn();
/** 旧裸结果入口只作为迁移哨兵，不接入测试 Runner。 */
const mockExecuteTask = vi.fn();
const mockExecuteTaskOutcome = vi.fn();
const mockCreateTaskExecution = vi.fn();
const mockCreateExtractionTaskAdapter = vi.fn();
const mockStartTaskStream = vi.fn();
/** 中文：等待型伪 TaskRunner 使用的生命周期编号，保证测试夹具也符合公共作用域契约。 */
let mockLifecycleRequestId = 0;
  const {
    mockBuildAiTaskQualityDebugDiagnostics,
    mockFormatAiTaskDebugData,
    mockWriteAiTaskDebugFile,
  } =
  vi.hoisted(() => ({
    mockBuildAiTaskQualityDebugDiagnostics: vi.fn(),
    mockFormatAiTaskDebugData: vi.fn(),
    mockWriteAiTaskDebugFile: vi.fn(),
  }));

vi.mock(
  'renderer/application/runtime/factories/createInterviewContextTaskRuntime',
  () => ({
    extractResumeWithActiveProvider: (...args: unknown[]) =>
      mockExtractResumeWithActiveProvider(...args),
    extractJobDescriptionWithActiveProvider: (...args: unknown[]) =>
      mockExtractJobDescriptionWithActiveProvider(...args),
    streamResumeExtractionWithActiveProvider: (...args: unknown[]) =>
      mockStreamResumeExtractionWithActiveProvider(...args),
    streamJobDescriptionExtractionWithActiveProvider: (...args: unknown[]) =>
      mockStreamJobDescriptionExtractionWithActiveProvider(...args),
  cancelInterviewContextTask: (...args: unknown[]) =>
      mockCancelExtractionWithActiveProvider(...args),
  createInterviewContextTaskAdapter: (...args: unknown[]) =>
      mockCreateExtractionTaskAdapter(...args),
  })
);
vi.mock('lib/debug/aiTaskDebug', () => ({
  buildAiTaskQualityDebugDiagnostics: (...args: unknown[]) =>
    mockBuildAiTaskQualityDebugDiagnostics(...args),
  formatAiTaskDebugData: (...args: unknown[]) =>
    mockFormatAiTaskDebugData(...args),
  writeAiTaskDebugFile: (...args: unknown[]) =>
    mockWriteAiTaskDebugFile(...args),
}));

/** 构造上下文测试使用的完整任务终态。 */
const completeContextOutcome = <TResult>(
  /** 当前简历或岗位的 TaskSpec 领域结果。 */
  result: TResult
): AiTaskOutcome<TResult> => ({
  status: 'complete',
  result,
  terminalReason: 'completed',
});

/** 构造上下文测试使用的失败任务终态。 */
const failedContextOutcome = <TResult>(
  /** 当前任务没有可交付结果时的公共错误。 */
  error: unknown
): AiTaskOutcome<TResult> => ({
  status: 'failed',
  error,
});

describe('InterviewContextExtractionApplicationService', () => {
  it('流启动失败使用 Outcome 的真实错误，不使用完成占位错误', async () => {
    const { startInterviewContextResumeExtractionStream } = await import('../InterviewContextExtractionApplicationService');
    const error = Object.assign(new Error('输入超过预算'), { code: 'ai_context_budget_exceeded' });
    mockStartTaskStream.mockImplementationOnce(() => { throw error; });
    const onError = vi.fn();
    let completion: Promise<unknown> | undefined;
    expect(() => {
      completion = startInterviewContextResumeExtractionStream({ text: '原始简历', onError }).completion;
    }).not.toThrow();
    await completion;
    expect(onError).toHaveBeenCalledWith(error, undefined, undefined, expect.objectContaining({ outcome: { status: 'failed', error } }));
  });
  beforeEach(() => {
    // 中文：每个用例都重新建立统一 Runner 伪实现，避免等待型用例的返回值泄漏到流式用例。
    vi.resetAllMocks();
    mockLifecycleRequestId = 0;
    mockBuildAiTaskQualityDebugDiagnostics.mockImplementation(
      (input: {
        /** 中文：测试使用的公共质量结果。 */
        quality: {
          contractVersion: string;
          state: 'empty' | 'partial' | 'complete';
          corePercentage: number;
          groups: unknown[];
          acceptedPaths: string[];
          extensionPaths: string[];
        };
        /** 中文：测试使用的任务字段级质量诊断。 */
        diagnostics?: {
          acceptedPaths?: string[];
          rejectedPaths?: unknown[];
          extensionPaths?: string[];
        };
        /** 中文：测试使用的 Prompt 契约版本。 */
        promptContractVersion?: string;
      }) => ({
        promptContractVersion: input.promptContractVersion,
        qualityContractVersion: input.quality.contractVersion,
        state: input.quality.state,
        corePercentage: input.quality.corePercentage,
        groupResults: input.quality.groups,
        acceptedPaths:
          input.diagnostics?.acceptedPaths ?? input.quality.acceptedPaths,
        rejectedPaths: input.diagnostics?.rejectedPaths ?? [],
        extensionPaths:
          input.diagnostics?.extensionPaths ?? input.quality.extensionPaths,
      })
    );
    mockFormatAiTaskDebugData.mockImplementation(
      (
        taskType: string,
        rawInput: string,
        options: Record<string, unknown>
      ) => ({
        requestContext: { taskType },
        rawInput,
        ...options,
      })
    );
    mockWriteAiTaskDebugFile.mockResolvedValue(undefined);
    mockCreateTaskExecution.mockReturnValue({
      executeWaitTask: (request: {
        /** 中文：测试用的稳定 TaskSpec 类型。 */
        spec: { taskType: string };
        /** 中文：测试用的任务输入，可能携带作用域元数据。 */
        input?: unknown;
        /** 中文：统一交付执行器提供的生命周期回调。 */
        onLifecycle?: (
          lifecycle: ReturnType<typeof createAiTaskLifecycle>
        ) => void;
      }) => {
        const requestMeta =
          typeof request.input === 'object' && request.input !== null
            ? (request.input as {
                requestMeta?: { scopeKey?: string };
              }).requestMeta
            : undefined;
        request.onLifecycle?.(
          createAiTaskLifecycle({
            taskType: request.spec.taskType as never,
            requestId: ++mockLifecycleRequestId,
            ...(requestMeta?.scopeKey
              ? { scopeKey: requestMeta.scopeKey }
              : {}),
          })
        );
        return mockExecuteTaskOutcome(request);
      },
      executeStreamTask: (request: {
        /** 测试用的上下文 TaskSpec 和业务输入。 */
        input: unknown;
        spec: {
          taskType: string;
          composeRequest: (input: unknown) => Record<string, unknown>;
          resultContract: {
            projectStreamDelta?: (delta: unknown) => unknown;
            resolve: (result: unknown) => { result: unknown };
          };
        };
        resourcePolicy?: unknown;
        /** 中文：统一 Runner 创建请求生命周期后回调业务适配层。 */
        onLifecycle?: (
          lifecycle: ReturnType<typeof createAiTaskLifecycle>
        ) => void;
        onStreamEvent?: (event: unknown) => void;
        onRawResult?: (result: unknown) => void;
      }) => {
        const requestMeta =
          typeof request.input === 'object' && request.input !== null
            ? (request.input as {
                requestMeta?: { scopeKey?: string };
              }).requestMeta
            : undefined;
        request.onLifecycle?.(
          createAiTaskLifecycle({
            taskType: request.spec.taskType as never,
            requestId: ++mockLifecycleRequestId,
            ...(requestMeta?.scopeKey
              ? { scopeKey: requestMeta.scopeKey }
              : {}),
          })
        );
        const overrideSession = mockStartTaskStream(request);
        if (overrideSession !== undefined) {
          return overrideSession;
        }
        const preparedInput = request.spec.composeRequest(request.input);
        const providerInput = {
          ...preparedInput,
          ...(request.resourcePolicy
            ? { resourcePolicy: request.resourcePolicy }
            : {}),
        };
        const provider =
          request.spec.taskType === 'interview-context-resume'
            ? mockStreamResumeExtractionWithActiveProvider
            : mockStreamJobDescriptionExtractionWithActiveProvider;
        return provider(providerInput, (event: AiTaskStreamEvent) => {
          if (event.type === 'text-delta') {
            const projected = request.spec.resultContract.projectStreamDelta?.(
              event.delta
            );
            if (projected !== undefined && projected !== null) {
              request.onStreamEvent?.({
                type: 'text-delta',
                delta: projected,
              });
            }
            return;
          }
          if (event.type === 'done') {
            request.onRawResult?.(event.result);
            const resolvedResult = request.spec.resultContract.resolve(
              event.result
            ).result;
            request.onStreamEvent?.({
              type: 'done',
              result: resolvedResult,
              outcome: completeContextOutcome(resolvedResult),
            });
            return;
          }
          if (event.type === 'error') {
            request.onStreamEvent?.({
              ...event,
              outcome: failedContextOutcome(event.error),
            });
            return;
          }
          request.onStreamEvent?.(event);
        });
      },
    });
    mockCreateExtractionTaskAdapter.mockImplementation(() =>
      createAiTaskBusinessAdapter({
        prepareTaskInput: async <TTaskInput>() => ({} as TTaskInput),
        createDeliveryExecutor: () =>
          new AiTaskDeliveryExecutor({
            executeWaitTask: async request => {
              const preparedInput = request.spec.composeRequest(
                request.input as never
              );
              await request.onPreparedInput?.(preparedInput);
              const runner = mockCreateTaskExecution();
              return runner.executeWaitTask(request);
            },
            executeStreamTask: request => {
              // 中文：流式测试沿用同一个伪 Runner，验证业务层不再直接装配交付执行器。
              const runner = mockCreateTaskExecution();
              return runner.executeStreamTask(request);
            },
          }),
        /** 中文：测试组合层提供资源策略，适配器不自行访问设置。 */
        resolveTaskExecutionPolicy: resolveAiTaskExecutionPolicyFromSettings,
      })
    );
  });

  it('routes waiting extraction through the unified TaskRunner', async () => {
    const { requestInterviewContextExtraction } = await import(
      '../InterviewContextExtractionApplicationService'
    );

    mockExecuteTaskOutcome.mockImplementation(
      async (request: { spec: { taskType: string } }) =>
        completeContextOutcome(
          request.spec.taskType === 'interview-context-resume'
            ? {
                extractedInfo: { name: '张三' },
                generatedTitle: '候选人简历',
                compactSummary: '张三',
                contextPrompt: '候选人：张三',
              }
            : {
                extractedInfo: { title: '前端工程师' },
                generatedTitle: '前端工程师@某公司',
                compactSummary: '招聘前端工程师',
                contextPrompt: '岗位：前端工程师',
              }
        )
    );

    await requestInterviewContextExtraction({
      resumeText: '简历原文',
      jobText: '岗位原文',
      sessionId: 'session-1',
      requestMeta: {
        groupId: 'interview-context:session-1:1',
        cancelPolicy: 'supersede',
      },
    });

    expect(mockCreateExtractionTaskAdapter).toHaveBeenCalledOnce();
    expect(mockCreateTaskExecution).toHaveBeenCalledTimes(2);
    expect(mockExecuteTaskOutcome).toHaveBeenCalledTimes(2);
    expect(mockExecuteTaskOutcome).toHaveBeenCalledWith(
      expect.objectContaining({
        spec: expect.objectContaining({
          taskType: 'interview-context-resume',
        }),
        input: expect.objectContaining({
          text: '简历原文',
          sessionId: 'session-1',
        }),
        resourcePolicy: expect.objectContaining({ latencyClass: 'background' }),
      })
    );
    expect(mockExecuteTaskOutcome).toHaveBeenCalledWith(
      expect.objectContaining({
        spec: expect.objectContaining({ taskType: 'interview-context-job' }),
        input: expect.objectContaining({
          text: '岗位原文',
          sessionId: 'session-1',
        }),
      })
    );
    expect(mockExtractResumeWithActiveProvider).not.toHaveBeenCalled();
    expect(mockExtractJobDescriptionWithActiveProvider).not.toHaveBeenCalled();
  });

  it('等待型上下文任务消费每个目标的公共 Outcome，而不是裸结果入口', async () => {
    const { requestInterviewContextExtraction } = await import(
      '../InterviewContextExtractionApplicationService'
    );
    const resumeResult = {
      extractedInfo: { name: '张三' },
      generatedTitle: '候选人简历',
      compactSummary: '张三',
      contextPrompt: '候选人：张三',
    };
    const jobResult = {
      extractedInfo: { title: '前端工程师' },
      generatedTitle: '前端工程师@某公司',
      compactSummary: '招聘前端工程师',
      contextPrompt: '岗位：前端工程师',
    };
    /** 两个独立上下文任务的完整结果交付；Provider 原文不进入业务层。 */
    const taskOutcomes = {
      'interview-context-resume': {
        status: 'complete' as const,
        result: resumeResult,
        terminalReason: 'completed' as const,
      },
      'interview-context-job': {
        status: 'complete' as const,
        result: jobResult,
        terminalReason: 'completed' as const,
      },
    };
    mockCreateTaskExecution.mockReturnValue({
      executeWaitTask: (request: {
        spec: { taskType: keyof typeof taskOutcomes };
        onLifecycle?: (
          lifecycle: ReturnType<typeof createAiTaskLifecycle>
        ) => void;
      }) => {
        request.onLifecycle?.(
          createAiTaskLifecycle({
            taskType: request.spec.taskType as never,
            requestId: ++mockLifecycleRequestId,
          })
        );
        return Promise.resolve(taskOutcomes[request.spec.taskType]);
      },
    });

    const outcome = await requestInterviewContextExtraction({
      resumeText: '简历原文',
      jobText: '岗位原文',
      sessionId: 'session-outcome',
    });

    expect(outcome.resumeResult).toEqual(resumeResult);
    expect(outcome.jobResult).toEqual(jobResult);
    expect(mockExecuteTask).not.toHaveBeenCalled();
  });

  it('等待型上下文任务完成后也发布唯一公共用户终态', async () => {
    const { requestInterviewContextExtraction } = await import(
      '../InterviewContextExtractionApplicationService'
    );
    const registry = getAiTaskUserFacingStateRegistry();
    const resumeScope = {
      sessionId: 'session-terminal',
      taskType: 'interview-context-resume' as const,
      target: 'resume',
      requestId: 'resume-terminal-1',
    };
    const jobScope = {
      sessionId: 'session-terminal',
      taskType: 'interview-context-job' as const,
      target: 'job',
      requestId: 'job-terminal-1',
    };
    mockCreateExtractionTaskAdapter.mockImplementation(() => ({
      executeWaitTask: vi.fn(
        async (request: {
          spec: { taskType: string };
          handler: {
            handle: (delivery: AiTaskBusinessDelivery<unknown>) =>
              unknown | Promise<unknown>;
          };
        }) => {
          const isResume = request.spec.taskType === 'interview-context-resume';
          const result = isResume
            ? {
                extractedInfo: { name: '张三' },
                generatedTitle: '候选人简历',
                compactSummary: '张三',
                contextPrompt: '候选人：张三',
              }
            : {
                extractedInfo: { title: '前端工程师' },
                generatedTitle: '前端工程师@某公司',
                compactSummary: '招聘前端工程师',
                contextPrompt: '岗位：前端工程师',
              };
          const delivery = createAiTaskBusinessDelivery({
            outcome: completeContextOutcome(result),
            presentationScope: isResume ? resumeScope : jobScope,
            context: createAiTaskDeliveryContext(),
          });
          const handled = await request.handler.handle(delivery);
          await delivery.complete();
          return handled;
        }
      ),
    }));

    const outcome = await requestInterviewContextExtraction({
      resumeText: '简历原文',
      jobText: '岗位原文',
      sessionId: 'session-terminal',
    });

    expect(outcome.resumeResult).toBeDefined();
    expect(outcome.jobResult).toBeDefined();
    expect(registry.get(resumeScope)).toMatchObject({
      status: 'completed',
      hasUsableResult: true,
    });
    expect(registry.get(jobScope)).toMatchObject({
      status: 'completed',
      hasUsableResult: true,
    });
  });

  it('把传输层生命周期字段带到上下文任务 Debug', async () => {
    const { requestInterviewContextExtraction } = await import(
      '../InterviewContextExtractionApplicationService'
    );

    mockExecuteTaskOutcome.mockImplementation(
      async (request: { spec: { taskType: string }; onRawResult?: (result: unknown) => void }) => {
        const isResume = request.spec.taskType === 'interview-context-resume';
        request.onRawResult?.({
          rawText: isResume
            ? '{"extractedInfo":{"name":"张三"}}'
            : '{"extractedInfo":{"title":"前端工程师"}}',
          _streamDebug: {
            startedAt: '2026-08-25T01:00:00.000Z',
            endedAt: '2026-08-25T01:00:01.250Z',
            lastContentAt: '2026-08-25T01:00:01.200Z',
            rawTextLength: 37,
            completion: { done: true },
            structuredOutputMode: 'json_schema',
          },
        });
        return completeContextOutcome(
          isResume
            ? {
                extractedInfo: { name: '张三' },
                generatedTitle: '张三简历',
                compactSummary: '张三',
                contextPrompt: '候选人：张三',
              }
            : {
                extractedInfo: { title: '前端工程师' },
                generatedTitle: '前端岗位',
                compactSummary: '前端工程师',
                contextPrompt: '岗位：前端工程师',
              }
        );
      }
    );

    await requestInterviewContextExtraction({
      resumeText: '简历原文',
      jobText: '岗位原文',
    });

    expect(mockFormatAiTaskDebugData).toHaveBeenCalledWith(
      'interview-context-resume',
      '简历原文',
      expect.objectContaining({
        rawResult: expect.objectContaining({
          _streamDebug: expect.objectContaining({
            startedAt: '2026-08-25T01:00:00.000Z',
            endedAt: '2026-08-25T01:00:01.250Z',
            lastContentAt: '2026-08-25T01:00:01.200Z',
            rawTextLength: 37,
            completion: { done: true },
            structuredOutputMode: 'json_schema',
          }),
        }),
      })
    );
  });

  it('writes versioned quality diagnostics for a successful partial result', async () => {
    const { requestInterviewContextExtraction } = await import(
      '../InterviewContextExtractionApplicationService'
    );
    const partialQuality = {
      contractVersion: 'resume-context-quality-v1',
      state: 'partial' as const,
      corePercentage: 20,
      groups: [
        {
          id: 'identity',
          label: '基本信息',
          percentage: 100,
          satisfiedRequirementIds: ['name'],
          missingRequirementIds: [],
        },
      ],
      acceptedPaths: ['name'],
      extensionPaths: [],
    };

    mockExecuteTaskOutcome.mockImplementation(
      async (request: { spec: { taskType: string } }) =>
        completeContextOutcome(
          request.spec.taskType === 'interview-context-resume'
            ? {
                extractedInfo: { name: '张三' },
                generatedTitle: '张三简历',
                compactSummary: '候选人张三',
                contextPrompt: '候选人：张三',
                quality: partialQuality,
                qualityDiagnostics: {
                  acceptedPaths: ['name'],
                  rejectedPaths: [{ path: 'email', reason: 'empty_string' }],
                  extensionPaths: [],
                },
              }
            : {
                extractedInfo: { title: '前端工程师' },
                generatedTitle: '前端岗位',
                compactSummary: '招聘前端工程师',
                contextPrompt: '岗位：前端工程师',
              }
        )
    );

    const outcome = await requestInterviewContextExtraction({
      resumeText: '简历原文',
      jobText: '岗位原文',
    });

    expect(mockBuildAiTaskQualityDebugDiagnostics.mock.calls[0]?.[0]).toEqual(
      expect.objectContaining({
        promptContractVersion: 'interview-context-resume-v2',
      })
    );
    expect(mockFormatAiTaskDebugData).toHaveBeenCalledWith(
      'interview-context-resume',
      '简历原文',
      expect.objectContaining({
        qualityDiagnostics: {
          promptContractVersion: 'interview-context-resume-v2',
          qualityContractVersion: 'resume-context-quality-v1',
          state: 'partial',
          corePercentage: 20,
          groupResults: partialQuality.groups,
          acceptedPaths: ['name'],
          rejectedPaths: [{ path: 'email', reason: 'empty_string' }],
          extensionPaths: [],
        },
      })
    );
    expect(outcome.resumeResult).not.toHaveProperty('qualityDiagnostics');
    const resumeDebugCall = mockFormatAiTaskDebugData.mock.calls.find(
      call => call[0] === 'interview-context-resume'
    );
    expect(resumeDebugCall?.[2]).toEqual(
      expect.objectContaining({
        parsedResult: expect.not.objectContaining({
          qualityDiagnostics: expect.anything(),
        }),
      })
    );
  });

  it('业务结果和 Debug parsedResult 不保留模型返回的 contextPrompt', async () => {
    const { requestInterviewContextExtraction } = await import(
      '../InterviewContextExtractionApplicationService'
    );

    mockExecuteTaskOutcome.mockImplementation(
      async (request: {
        spec: {
          taskType: string;
          /** 使用真实结果契约解释器生成等待型任务结果。 */
          resultContract: {
            resolve: (result: unknown) => { result: unknown };
          };
        };
        /** 保存 Provider 原始 transport 结果供 Debug 使用。 */
        onRawResult?: (result: unknown) => void;
      }) => {
        const isResume = request.spec.taskType === 'interview-context-resume';
        const rawResult = {
          rawText: JSON.stringify(
            isResume
              ? {
                  name: '张三',
                  generatedTitle: '张三简历',
                  compactSummary: '候选人张三',
                  contextPrompt: '模型返回的简历内部上下文',
                }
              : {
                  title: '前端工程师',
                  companyName: '示例公司',
                  generatedTitle: '前端工程师@示例公司',
                  compactSummary: '招聘前端工程师',
                  contextPrompt: '模型返回的岗位内部上下文',
                }
          ),
        };
        request.onRawResult?.(rawResult);
        return completeContextOutcome(
          request.spec.resultContract.resolve(rawResult).result
        );
      }
    );

    const outcome = await requestInterviewContextExtraction({
      resumeText: '简历原文',
      jobText: '岗位原文',
    });

    expect(outcome.resumeResult?.contextPrompt).toBe(
      '候选人上下文\n- 姓名: 张三'
    );
    expect(outcome.jobResult?.contextPrompt).toContain(
      '职位名称: 前端工程师'
    );
    expect(outcome.resumeResult?.contextPrompt).not.toContain(
      '模型返回的简历内部上下文'
    );
    expect(outcome.jobResult?.contextPrompt).not.toContain(
      '模型返回的岗位内部上下文'
    );

    const resumeDebugCall = mockFormatAiTaskDebugData.mock.calls.find(
      call => call[0] === 'interview-context-resume'
    );
    const jobDebugCall = mockFormatAiTaskDebugData.mock.calls.find(
      call => call[0] === 'interview-context-job'
    );
    expect(resumeDebugCall?.[2]).toEqual(
      expect.objectContaining({
        parsedResult: expect.objectContaining({
          contextPrompt: '候选人上下文\n- 姓名: 张三',
        }),
      })
    );
    expect(jobDebugCall?.[2]).toEqual(
      expect.objectContaining({
        parsedResult: expect.objectContaining({
          contextPrompt: expect.stringContaining('职位名称: 前端工程师'),
        }),
      })
    );
    expect(
      JSON.stringify(resumeDebugCall?.[2]?.parsedResult)
    ).not.toContain(
      '模型返回的简历内部上下文'
    );
    expect(JSON.stringify(jobDebugCall?.[2]?.parsedResult)).not.toContain(
      '模型返回的岗位内部上下文'
    );
  });

  it('writes empty-result quality diagnostics from an interpretation error', async () => {
    const { requestInterviewContextExtraction } = await import(
      '../InterviewContextExtractionApplicationService'
    );
    const emptyError = Object.assign(new Error('empty_extraction_result'), {
      code: 'invalid_ai_result',
      reason: 'empty_extraction_result',
      aiTaskPhase: 'task_interpret',
      quality: {
        contractVersion: 'resume-context-quality-v1',
        state: 'empty' as const,
        corePercentage: 0,
        groups: [],
        acceptedPaths: [],
        extensionPaths: [],
      },
      qualityDiagnostics: {
        acceptedPaths: [],
        rejectedPaths: [{ path: 'name', reason: 'empty_string' }],
        extensionPaths: [],
      },
    });

    mockExecuteTaskOutcome.mockImplementation(
      async (request: { spec: { taskType: string } }) => {
        if (request.spec.taskType === 'interview-context-resume') {
          return failedContextOutcome(emptyError);
        }
        return completeContextOutcome({
          extractedInfo: { title: '前端工程师' },
          generatedTitle: '前端岗位',
          compactSummary: '招聘前端工程师',
          contextPrompt: '岗位：前端工程师',
        });
      }
    );

    await requestInterviewContextExtraction({
      resumeText: '简历原文',
      jobText: '岗位原文',
    });

    expect(mockFormatAiTaskDebugData).toHaveBeenCalledWith(
      'interview-context-resume',
      '简历原文',
      expect.objectContaining({
        qualityDiagnostics: expect.objectContaining({
          promptContractVersion: 'interview-context-resume-v2',
          qualityContractVersion: 'resume-context-quality-v1',
          state: 'empty',
          corePercentage: 0,
          rejectedPaths: [{ path: 'name', reason: 'empty_string' }],
        }),
      })
    );
  });

  it('等待型任务解析失败时仍把原始输出写入 extraction debug', async () => {
    const { requestInterviewContextExtraction } = await import(
      '../InterviewContextExtractionApplicationService'
    );
    const resumeRawText = '{"extractedInfo":{"name":"张三"}';
    const jobRawText = '{"extractedInfo":{"title":"前端工程师"}}';

    mockExecuteTaskOutcome.mockImplementation(
      async (input: {
        spec: { taskType: string };
        onRawResult?: (result: unknown) => void;
      }) => {
        const isResume = input.spec.taskType === 'interview-context-resume';
        const rawResult = {
          rawText: isResume ? resumeRawText : jobRawText,
          reasoning: isResume ? '简历思考' : '岗位思考',
          usage: { inputQuantity: 11, outputQuantity: 7 },
          // 关键调试元数据：当前最终用量来自本地 telemetry fallback。
          usageSource: 'telemetry_fallback' as const,
        };
        input.onRawResult?.(rawResult);
        if (isResume) {
          return failedContextOutcome(new Error('resume schema failed'));
        }
        return completeContextOutcome({
          extractedInfo: { title: '前端工程师' },
          generatedTitle: '前端岗位',
          compactSummary: '岗位摘要',
          contextPrompt: '岗位上下文',
        });
      }
    );

    const outcome = await requestInterviewContextExtraction({
      resumeText: '简历原文',
      jobText: '岗位原文',
      sessionId: 'session-debug',
    });

    expect(outcome.resumeResult).toBeUndefined();
    expect(outcome.jobResult).toEqual(
      expect.objectContaining({ generatedTitle: '前端岗位' })
    );
    expect(mockExecuteTaskOutcome).toHaveBeenCalledTimes(2);
    expect(mockExecuteTaskOutcome).toHaveBeenCalledWith(
      expect.objectContaining({ onRawResult: expect.any(Function) })
    );
    expect(mockFormatAiTaskDebugData).toHaveBeenCalledWith(
      'interview-context-resume',
      '简历原文',
      expect.objectContaining({
        rawResult: expect.objectContaining({
          rawText: resumeRawText,
          reasoning: '简历思考',
          usage: { inputQuantity: 11, outputQuantity: 7 },
        }),
        error: expect.objectContaining({
          message: 'resume schema failed',
        }),
      })
    );
    expect(mockFormatAiTaskDebugData).toHaveBeenCalledWith(
      'interview-context-job',
      '岗位原文',
      expect.objectContaining({
        rawResult: expect.objectContaining({
          rawText: jobRawText,
          reasoning: '岗位思考',
          usage: { inputQuantity: 11, outputQuantity: 7 },
        }),
        parsedResult: expect.objectContaining({ generatedTitle: '前端岗位' }),
      })
    );
    expect(mockWriteAiTaskDebugFile).toHaveBeenCalledTimes(2);
  });

  it('等待型 transport 失败时写入原始错误且不伪造 raw 输出', async () => {
    const { requestInterviewContextExtraction } = await import(
      '../InterviewContextExtractionApplicationService'
    );
    const transportError = Object.assign(new Error('network failed'), {
      code: 'provider_transport',
    });
    mockExecuteTaskOutcome.mockResolvedValue(
      failedContextOutcome(transportError)
    );

    const outcome = await requestInterviewContextExtraction({
      resumeText: '简历原文',
      jobText: '岗位原文',
      sessionId: 'session-transport-error',
    });

    expect(outcome.resumeFailure).toBe(transportError);
    expect(outcome.jobFailure).toBe(transportError);
    expect(mockFormatAiTaskDebugData).toHaveBeenCalledWith(
      'interview-context-resume',
      '简历原文',
      expect.objectContaining({
        rawResult: undefined,
        error: expect.objectContaining({
          message: 'network failed',
          code: 'provider_transport',
        }),
      })
    );
    expect(mockFormatAiTaskDebugData).toHaveBeenCalledWith(
      'interview-context-job',
      '岗位原文',
      expect.objectContaining({
        rawResult: undefined,
        error: expect.objectContaining({
          message: 'network failed',
          code: 'provider_transport',
        }),
      })
    );
  });

  it('等待型上下文任务将 QA 包装归类为语义为空', async () => {
    const { requestInterviewContextExtraction } = await import(
      '../InterviewContextExtractionApplicationService'
    );
    const qaWrappedRawText = JSON.stringify({
      summary: '错误包装',
      keyPoints: [],
      explanation: JSON.stringify({
        extractedInfo: { name: '张三' },
        generatedTitle: '候选人简历',
        compactSummary: '张三',
        contextPrompt: '候选人：张三',
      }),
    });

    mockExecuteTaskOutcome.mockImplementation(
      async (input: {
        spec: {
          resultContract: { resolve: (result: unknown) => { result: unknown } };
        };
        onRawResult?: (result: unknown) => void;
      }) => {
        const rawResult = { rawText: qaWrappedRawText };
        input.onRawResult?.(rawResult);
        try {
          return completeContextOutcome(
            input.spec.resultContract.resolve(rawResult).result
          );
        } catch (error) {
          return failedContextOutcome(error);
        }
      }
    );

    const outcome = await requestInterviewContextExtraction({
      resumeText: '简历原文',
      jobText: '岗位原文',
      sessionId: 'session-schema-error',
    });

    expect(outcome.resumeResult).toBeUndefined();
    expect(outcome.jobResult).toBeUndefined();
    expect(outcome.resumeFailure).toMatchObject({
      code: 'invalid_ai_result',
      reason: 'empty_extraction_result',
      aiTaskPhase: 'task_interpret',
    });
    expect(outcome.jobFailure).toMatchObject({
      code: 'invalid_ai_result',
      reason: 'empty_extraction_result',
      aiTaskPhase: 'task_interpret',
    });
  });

  it('等待型上下文任务把语义为空的结果归类为 task_interpret', async () => {
    const { requestInterviewContextExtraction } = await import(
      '../InterviewContextExtractionApplicationService'
    );
    const emptyRawText = JSON.stringify({
      extractedInfo: {},
      generatedTitle: '',
      compactSummary: '',
      contextPrompt: '',
    });

    mockExecuteTaskOutcome.mockImplementation(
      async (input: {
        spec: {
          resultContract: { resolve: (result: unknown) => { result: unknown } };
        };
        onRawResult?: (result: unknown) => void;
      }) => {
        const rawResult = { rawText: emptyRawText };
        input.onRawResult?.(rawResult);
        try {
          return completeContextOutcome(
            input.spec.resultContract.resolve(rawResult).result
          );
        } catch (error) {
          return failedContextOutcome(error);
        }
      }
    );

    const outcome = await requestInterviewContextExtraction({
      resumeText: '简历原文',
      jobText: '岗位原文',
      sessionId: 'session-empty-result',
    });

    expect(outcome.resumeFailure).toMatchObject({
      code: 'invalid_ai_result',
      reason: 'empty_extraction_result',
      aiTaskPhase: 'task_interpret',
    });
    expect(outcome.jobFailure).toMatchObject({
      code: 'invalid_ai_result',
      reason: 'empty_extraction_result',
      aiTaskPhase: 'task_interpret',
    });
  });

  it('streams resume extraction partial text and final interpreted result', async () => {
    const { startInterviewContextResumeExtractionStream } = await import(
      '../InterviewContextExtractionApplicationService'
    );

    mockStreamResumeExtractionWithActiveProvider.mockImplementation(
      (
        _text: string,
        onEvent: (event: AiTaskStreamEvent) => void
      ) => {
        onEvent({
          type: 'text-delta',
          delta: {
            text:
              '{"extractedInfo":{"name":"张三"},"generatedTitle":"候选人简历"',
          },
        });
        onEvent({
          type: 'done',
          result: {
            rawText:
              '{"extractedInfo":{"name":"张三"},"generatedTitle":"候选人简历","compactSummary":"张三","contextPrompt":"候选人：张三"}',
          },
        });
        return {
          cancelMode: 'hard',
          cancel: vi.fn(),
          unsubscribe: vi.fn(),
        };
      }
    );

    const onPartial = vi.fn();
    const onDone = vi.fn();

    startInterviewContextResumeExtractionStream({
      text: '简历原文',
      sessionId: 'session-1',
      requestMeta: {
        groupId: 'interview-context:session-1:1',
      },
      onPartial,
      onDone,
      onError: vi.fn(),
    });

    expect(
      mockStreamResumeExtractionWithActiveProvider
    ).toHaveBeenCalledWith(
      expect.objectContaining({
        question: expect.stringContaining('简历原文'),
        requestMeta: expect.objectContaining({
          taskType: 'interview-context-resume',
          scopeKey: 'interview-context-resume:session-1',
        }),
        resourcePolicy: expect.objectContaining({ latencyClass: 'background' }),
        outputJsonSchema: expect.objectContaining({ type: 'object' }),
      }),
      expect.any(Function)
    );
    expect(onPartial).toHaveBeenCalledWith(
      expect.objectContaining({
        rawText: expect.stringContaining('"name":"张三"'),
      })
    );
    expect(onDone).toHaveBeenCalledWith(
      expect.objectContaining({
        extractedInfo: { name: '张三' },
        generatedTitle: '候选人简历',
      }),
      expect.objectContaining({
        outcome: expect.any(Object),
        complete: expect.any(Function),
        discard: expect.any(Function),
      })
    );
  });

  it('submits resume streaming to the unified TaskRunner instead of a direct Provider facade', async () => {
    const { startInterviewContextResumeExtractionStream } = await import(
      '../InterviewContextExtractionApplicationService'
    );
    const onDone = vi.fn();

    mockStartTaskStream.mockImplementationOnce(
      (request: {
        onStreamEvent?: (event: unknown) => void;
      }) => {
        queueMicrotask(() => {
          request.onStreamEvent?.({
            type: 'text-delta',
            delta: { text: '{"extractedInfo":{"name":"张三"}' },
          });
          request.onStreamEvent?.({
            type: 'done',
            result: {
              extractedInfo: { name: '张三' },
              generatedTitle: '候选人简历',
              compactSummary: '张三',
              contextPrompt: '候选人：张三',
            },
            outcome: completeContextOutcome({
              extractedInfo: { name: '张三' },
              generatedTitle: '候选人简历',
              compactSummary: '张三',
              contextPrompt: '候选人：张三',
            }),
          });
        });
        return {
          cancelMode: 'hard',
          cancel: vi.fn(),
          unsubscribe: vi.fn(),
        };
      }
    );

    startInterviewContextResumeExtractionStream({
      text: '简历原文',
      sessionId: 'session-1',
      requestMeta: { groupId: 'interview-context:session-1:1' },
      onDone,
    });

    await new Promise<void>(resolve => queueMicrotask(() => resolve()));

    expect(mockCreateTaskExecution).toHaveBeenCalledOnce();
    expect(mockStartTaskStream).toHaveBeenCalledWith(
      expect.objectContaining({
        input: {
          text: '简历原文',
          sessionId: 'session-1',
          requestMeta: { groupId: 'interview-context:session-1:1' },
        },
        spec: expect.objectContaining({
          taskType: 'interview-context-resume',
        }),
      })
    );
    expect(mockStreamResumeExtractionWithActiveProvider).not.toHaveBeenCalled();
    expect(onDone).toHaveBeenCalledWith(
      expect.objectContaining({
        extractedInfo: { name: '张三' },
        generatedTitle: '候选人简历',
      }),
      expect.objectContaining({
        outcome: expect.any(Object),
        complete: expect.any(Function),
        discard: expect.any(Function),
      })
    );
  });

  it('流式上下文必须等待业务持久化完成后再写 extraction debug', async () => {
    const { startInterviewContextResumeExtractionStream } = await import(
      '../InterviewContextExtractionApplicationService'
    );
    /** 模拟上下文业务 Handler 尚未完成的异步持久化。 */
    let resolvePersist: (() => void) | undefined;
    const persistFinished = new Promise<void>(resolve => {
      resolvePersist = resolve;
    });
    const onDone = vi.fn(() => persistFinished);
    const result = {
      extractedInfo: { name: '张三' },
      generatedTitle: '候选人简历',
      compactSummary: '张三',
      contextPrompt: '候选人：张三',
    };

    mockStartTaskStream.mockImplementationOnce(
      (request: { onStreamEvent?: (event: unknown) => void }) => {
        queueMicrotask(() =>
          request.onStreamEvent?.({
            type: 'done',
            result,
            outcome: completeContextOutcome(result),
          })
        );
        return {
          cancelMode: 'hard',
          cancel: vi.fn(),
          unsubscribe: vi.fn(),
        };
      }
    );

    startInterviewContextResumeExtractionStream({
      text: '简历原文',
      onDone,
    });
    await new Promise<void>(resolve => queueMicrotask(resolve));

    expect(onDone).toHaveBeenCalledOnce();
    expect(mockWriteAiTaskDebugFile).not.toHaveBeenCalled();

    resolvePersist?.();
    await vi.waitFor(() =>
      expect(mockWriteAiTaskDebugFile).toHaveBeenCalledOnce()
    );
  });

  it('流式 superseded 终态不进入业务但仍保留 debug', async () => {
    const { startInterviewContextResumeExtractionStream } = await import(
      '../InterviewContextExtractionApplicationService'
    );
    const onDone = vi.fn();
    const onError = vi.fn();
    const discardedOutcome = {
      /** 公共生命周期已经确认这是被替代的旧请求。 */
      status: 'discarded' as const,
      reason: 'superseded' as const,
      scopeKey: 'interview-context-resume:session-1',
      requestId: 1,
    };

    mockStartTaskStream.mockImplementationOnce(
      (request: {
        /** 接收统一流终态；测试只模拟公共层已过滤后的边界输入。 */
        onStreamEvent?: (event: unknown) => void;
      }) => {
        queueMicrotask(() =>
          request.onStreamEvent?.({
            type: 'error',
            error: new Error('superseded'),
            outcome: discardedOutcome,
          })
        );
        return {
          cancelMode: 'hard',
          cancel: vi.fn(),
          unsubscribe: vi.fn(),
        };
      }
    );

    startInterviewContextResumeExtractionStream({
      text: '简历原文',
      onDone,
      onError,
    });

    await vi.waitFor(() => expect(mockWriteAiTaskDebugFile).toHaveBeenCalledOnce());
    expect(onDone).not.toHaveBeenCalled();
    expect(onError).not.toHaveBeenCalled();
  });

  it('流式上下文直接消费公共 partial Outcome 后再报告网络错误', async () => {
    const { startInterviewContextResumeExtractionStream } = await import(
      '../InterviewContextExtractionApplicationService'
    );
    const onError = vi.fn();
    const networkError = {
      code: 'retryable',
      reason: 'network_error',
      message: 'network failed',
    };
    const rawText = '正在输出简历内容';
    const recoveredResult = {
      extractedInfo: { name: '张三' },
      generatedTitle: '候选人简历',
      compactSummary: '候选人张三',
      contextPrompt: '',
      quality: {
        contractVersion: 'resume-context-quality-v1',
        state: 'partial' as const,
        corePercentage: 40,
        groups: [],
        acceptedPaths: ['name'],
        extensionPaths: [],
      },
    };

    mockStartTaskStream.mockImplementationOnce(
      (request: {
        /** 测试注入的统一任务流事件观察器。 */
        onStreamEvent?: (event: unknown) => void;
      }) => {
        queueMicrotask(() => {
          request.onStreamEvent?.({
            type: 'text-delta',
            delta: { text: rawText },
          });
          request.onStreamEvent?.({
            type: 'error',
            error: networkError,
            outcome: {
              status: 'partial',
              result: recoveredResult,
              terminalReason: 'transport_error',
              cause: networkError,
            },
          });
        });
        return {
          cancelMode: 'hard',
          cancel: vi.fn(),
          unsubscribe: vi.fn(),
        };
      }
    );

    startInterviewContextResumeExtractionStream({
      text: '简历原文',
      onError,
    });
    await new Promise<void>(resolve => queueMicrotask(resolve));

    expect(onError).toHaveBeenCalledWith(
      networkError,
      expect.objectContaining({ rawText }),
      expect.objectContaining({
        extractedInfo: { name: '张三' },
        compactSummary: '候选人张三',
        quality: expect.objectContaining({ state: 'partial' }),
      }),
      expect.objectContaining({
        outcome: expect.any(Object),
        complete: expect.any(Function),
        discard: expect.any(Function),
      })
    );
    await vi.waitFor(() => expect(mockWriteAiTaskDebugFile).toHaveBeenCalledOnce());
    expect(mockFormatAiTaskDebugData).toHaveBeenCalledWith(
      'interview-context-resume',
      expect.any(String),
      expect.objectContaining({
        parsedResult: expect.objectContaining({
          extractedInfo: { name: '张三' },
          compactSummary: '候选人张三',
        }),
      })
    );
  });

  it('流式 Schema 失败使用最终 raw 结果和统一错误写入 debug', async () => {
    const { startInterviewContextResumeExtractionStream } = await import(
      '../InterviewContextExtractionApplicationService'
    );
    const schemaError = {
      code: 'invalid_ai_result',
      reason: 'invalid_extraction_payload',
      message: 'invalid_extraction_payload',
      aiTaskPhase: 'task_schema',
    };
    const onError = vi.fn();

    mockStartTaskStream.mockImplementationOnce(
      (request: {
        onRawResult?: (result: unknown) => void;
        onStreamEvent?: (event: unknown) => void;
      }) => {
        queueMicrotask(() => {
          request.onRawResult?.({
            rawText: '{invalid-final',
            reasoning: '最终思考',
            usage: { inputQuantity: 13, outputQuantity: 5 },
          });
          request.onStreamEvent?.({
            type: 'error',
            error: schemaError,
            outcome: failedContextOutcome(schemaError),
          });
        });
        return {
          cancelMode: 'hard',
          cancel: vi.fn(),
          unsubscribe: vi.fn(),
        };
      }
    );

    startInterviewContextResumeExtractionStream({
      text: '简历原文',
      sessionId: 'session-stream-schema-error',
      onError,
    });
    await new Promise<void>(resolve => queueMicrotask(() => resolve()));
    await vi.waitFor(() => expect(mockWriteAiTaskDebugFile).toHaveBeenCalledOnce());

    expect(mockFormatAiTaskDebugData).toHaveBeenCalledWith(
      'interview-context-resume',
      expect.any(String),
      expect.objectContaining({
        rawResult: expect.objectContaining({
          rawText: '{invalid-final',
          reasoning: '最终思考',
          usage: { inputQuantity: 13, outputQuantity: 5 },
        }),
        error: expect.objectContaining({
          code: 'invalid_ai_result',
          reason: 'invalid_extraction_payload',
          aiTaskPhase: 'task_schema',
        }),
      })
    );
    expect(onError).toHaveBeenCalledWith(
      schemaError,
      undefined,
      undefined,
      expect.objectContaining({
        outcome: expect.any(Object),
        complete: expect.any(Function),
        discard: expect.any(Function),
      })
    );
  });

  // TDD Red Phase: stream without preview parsing - only rawText and reasoning
  it('should stream rawText without preview during streaming, parse only on done', async () => {
    const { startInterviewContextResumeExtractionStream } = await import(
      '../InterviewContextExtractionApplicationService'
    );

    mockStreamResumeExtractionWithActiveProvider.mockImplementation(
      (
        _text: string,
        onEvent: (event: AiTaskStreamEvent) => void
      ) => {
        // Simulate streaming partial text (incomplete JSON)
        onEvent({
          type: 'text-delta',
          delta: {
            text: '{"extractedInfo":{"name":"张三"},"generatedTitle":"候选人简历"',
          },
        });
        onEvent({
          type: 'text-delta',
          delta: {
            text: ',"compactSummary":"张三"',
          },
        });
        // Final done event with complete result
        onEvent({
          type: 'done',
          result: {
            rawText:
              '{"extractedInfo":{"name":"张三"},"generatedTitle":"候选人简历","compactSummary":"张三","contextPrompt":"候选人：张三"}',
          },
        });
        return {
          cancelMode: 'hard',
          cancel: vi.fn(),
          unsubscribe: vi.fn(),
        };
      }
    );

    const onPartial = vi.fn();
    const onDone = vi.fn();

    startInterviewContextResumeExtractionStream({
      text: '简历原文',
      sessionId: 'session-1',
      onPartial,
      onDone,
      onError: vi.fn(),
    });

    // Red test: onPartial should NOT have preview (undefined)
    const partialCalls = onPartial.mock.calls;
    expect(partialCalls.length).toBeGreaterThan(0);

    // All partial calls should have rawText but NO preview
    for (const call of partialCalls) {
      expect(call[0]).toHaveProperty('rawText');
      expect(call[0]).not.toHaveProperty('preview');
    }

    // First partial should have rawText
    expect(partialCalls[0][0]).toMatchObject({
      rawText: '{"extractedInfo":{"name":"张三"},"generatedTitle":"候选人简历"',
    });

    // Second partial should have accumulated rawText
    expect(partialCalls[1][0]).toMatchObject({
      rawText: '{"extractedInfo":{"name":"张三"},"generatedTitle":"候选人简历","compactSummary":"张三"',
    });

    // Red test: onDone should have fully parsed result
    expect(onDone).toHaveBeenCalledWith(
      expect.objectContaining({
        extractedInfo: { name: '张三' },
        generatedTitle: '候选人简历',
        compactSummary: '张三',
        contextPrompt: '候选人上下文\n- 姓名: 张三',
      }),
      expect.objectContaining({
        outcome: expect.any(Object),
        complete: expect.any(Function),
        discard: expect.any(Function),
      })
    );
  });

  // TDD Red Phase: job extraction should also not parse preview during streaming
  it('should stream job extraction rawText without preview, parse only on done', async () => {
    const { startInterviewContextJobExtractionStream } = await import(
      '../InterviewContextExtractionApplicationService'
    );

    mockStreamJobDescriptionExtractionWithActiveProvider.mockImplementation(
      (
        _text: string,
        onEvent: (event: AiTaskStreamEvent) => void
      ) => {
        onEvent({
          type: 'text-delta',
          delta: {
            text: '{"extractedInfo":{"title":"前端工程师"},"generatedTitle":"前端工程师@某公司"',
          },
        });
        onEvent({
          type: 'done',
          result: {
            rawText:
              '{"extractedInfo":{"title":"前端工程师"},"generatedTitle":"前端工程师@某公司","compactSummary":"招聘前端","contextPrompt":"岗位：前端工程师"}',
          },
        });
        return {
          cancelMode: 'hard',
          cancel: vi.fn(),
          unsubscribe: vi.fn(),
        };
      }
    );

    const onPartial = vi.fn();
    const onDone = vi.fn();

    startInterviewContextJobExtractionStream({
      text: '岗位原文',
      sessionId: 'session-1',
      onPartial,
      onDone,
      onError: vi.fn(),
    });

    // Red test: onPartial should have rawText but NO preview
    const partialCalls = onPartial.mock.calls;
    expect(partialCalls.length).toBeGreaterThan(0);

    for (const call of partialCalls) {
      expect(call[0]).toHaveProperty('rawText');
      expect(call[0]).not.toHaveProperty('preview');
    }

    // Red test: onDone should have parsed result
    expect(onDone).toHaveBeenCalledWith(
      expect.objectContaining({
        extractedInfo: { position: '前端工程师' },
        generatedTitle: '前端工程师@某公司',
      }),
      expect.objectContaining({
        outcome: expect.any(Object),
        complete: expect.any(Function),
        discard: expect.any(Function),
      })
    );
  });

  // TDD Red Phase: reasoning field support tests
  it('should pass reasoning through createProviderResult for stream extraction', async () => {
    const { startInterviewContextResumeExtractionStream } = await import(
      '../InterviewContextExtractionApplicationService'
    );

    mockStreamResumeExtractionWithActiveProvider.mockImplementation(
      (
        _text: string,
        onEvent: (event: AiTaskStreamEvent) => void
      ) => {
        onEvent({
          type: 'done',
          result: {
            rawText:
              '{"extractedInfo":{"name":"张三"},"generatedTitle":"候选人简历"}',
            reasoning: '让我分析这份简历：候选人主要使用 React 技术栈...',
          },
        });
        return {
          cancelMode: 'hard',
          cancel: vi.fn(),
          unsubscribe: vi.fn(),
        };
      }
    );

    const onDone = vi.fn();

    startInterviewContextResumeExtractionStream({
      text: '简历原文',
      sessionId: 'session-1',
      onDone,
      onError: vi.fn(),
    });

    // Red test: reasoning should be passed through to the result
    expect(onDone).toHaveBeenCalledWith(
      expect.objectContaining({
        reasoning: '让我分析这份简历：候选人主要使用 React 技术栈...',
      }),
      expect.objectContaining({
        outcome: expect.any(Object),
        complete: expect.any(Function),
        discard: expect.any(Function),
      })
    );
  });

  // TDD Red Phase: stream reasoning support tests
  it('should stream reasoning via delta events during extraction', async () => {
    const { startInterviewContextResumeExtractionStream } = await import(
      '../InterviewContextExtractionApplicationService'
    );

    mockStreamResumeExtractionWithActiveProvider.mockImplementation(
      (
        _text: string,
        onEvent: (event: AiTaskStreamEvent) => void
      ) => {
        // 通用 transport 通过 text-delta 携带原始 reasoning。
        onEvent({
          type: 'text-delta',
          delta: {
            text: '',
            reasoning: '让我分析这份简历...',
          },
        } as unknown as AiTaskStreamEvent);
        onEvent({
          type: 'text-delta',
          delta: {
            text: '{"extractedInfo":{"name":"张三"}}',
          },
        });
        onEvent({
          type: 'done',
          result: {
            rawText:
              '{"extractedInfo":{"name":"张三"},"generatedTitle":"候选人简历"}',
            reasoning: '让我分析这份简历：完成',
          },
        } as unknown as AiTaskStreamEvent);
        return {
          cancelMode: 'hard',
          cancel: vi.fn(),
          unsubscribe: vi.fn(),
        };
      }
    );

    const onPartial = vi.fn();
    const onDone = vi.fn();

    startInterviewContextResumeExtractionStream({
      text: '简历原文',
      sessionId: 'session-1',
      onPartial,
      onDone,
      onError: vi.fn(),
    });

    // Red test: delta event with reasoning should be passed through
    expect(onPartial).toHaveBeenCalledWith(
      expect.objectContaining({
        reasoning: '让我分析这份简历...',
      })
    );
  });

  it('should accumulate reasoning from multiple delta events', async () => {
    const { startInterviewContextResumeExtractionStream } = await import(
      '../InterviewContextExtractionApplicationService'
    );

    mockStreamResumeExtractionWithActiveProvider.mockImplementation(
      (
        _text: string,
        onEvent: (event: AiTaskStreamEvent) => void
      ) => {
        onEvent({
          type: 'text-delta',
          delta: {
            text: '',
            reasoning: '第一步分析...',
          },
        } as unknown as AiTaskStreamEvent);
        onEvent({
          type: 'text-delta',
          delta: {
            text: '',
            reasoning: '第二步分析...',
          },
        } as AiTaskStreamEvent);
        onEvent({
          type: 'done',
          result: {
            rawText: '{"extractedInfo":{"name":"张三"}}',
            reasoning: '完整分析',
          },
        } as unknown as AiTaskStreamEvent);
        return {
          cancelMode: 'hard',
          cancel: vi.fn(),
          unsubscribe: vi.fn(),
        };
      }
    );

    const onPartial = vi.fn();

    startInterviewContextResumeExtractionStream({
      text: '简历原文',
      sessionId: 'session-1',
      onPartial,
      onError: vi.fn(),
    });

    // Red test: accumulated reasoning should be in partial
    const lastCall = onPartial.mock.calls[onPartial.mock.calls.length - 1];
    expect(lastCall[0]).toMatchObject({
      reasoning: expect.stringContaining('第一步分析...'),
    });
  });

  // TDD Red Phase: Verify text accumulation behavior from delta events
  // This test proves that InterviewContextExtractionApplicationService accumulates text deltas
  it('should accumulate text from multiple text-delta events (proving accumulation behavior)', async () => {
    const { startInterviewContextResumeExtractionStream } = await import(
      '../InterviewContextExtractionApplicationService'
    );

    mockStreamResumeExtractionWithActiveProvider.mockImplementation(
      (
        _text: string,
        onEvent: (event: AiTaskStreamEvent) => void
      ) => {
        // Simulate AI provider sending incremental deltas (as captured in network tools)
        // Each delta contains only the NEW text, not the full text
        onEvent({
          type: 'text-delta',
          delta: { text: '{"extractedInfo":' },
        });
        onEvent({
          type: 'text-delta',
          delta: { text: '{"name":"张三"}' },
        });
        onEvent({
          type: 'text-delta',
          delta: { text: '}' },
        });
        onEvent({
          type: 'done',
          result: {
            rawText: '{"extractedInfo":{"name":"张三"}}',
          },
        });
        return {
          cancelMode: 'hard',
          cancel: vi.fn(),
          unsubscribe: vi.fn(),
        };
      }
    );

    const onPartial = vi.fn();

    startInterviewContextResumeExtractionStream({
      text: '简历原文',
      sessionId: 'session-1',
      onPartial,
      onError: vi.fn(),
    });

    // Verify accumulation behavior:
    // Service layer accumulates deltas: partialRawText += event.delta.text
    const partialCalls = onPartial.mock.calls;
    expect(partialCalls.length).toBe(3);

    // First delta: '{"extractedInfo":'
    expect(partialCalls[0][0]).toMatchObject({
      rawText: '{"extractedInfo":',
    });

    // Second delta: accumulated = '{"extractedInfo":' + '{"name":"张三"}'
    expect(partialCalls[1][0]).toMatchObject({
      rawText: '{"extractedInfo":{"name":"张三"}',
    });

    // Third delta: accumulated = previous + '}'
    expect(partialCalls[2][0]).toMatchObject({
      rawText: '{"extractedInfo":{"name":"张三"}}',
    });
  });

  // TDD Red Phase: Prove that accumulation is required (not a bug)
  // If service didn't accumulate, each onPartial would only receive the delta
  it('would receive only delta text if accumulation was removed', async () => {
    const { startInterviewContextResumeExtractionStream } = await import(
      '../InterviewContextExtractionApplicationService'
    );

    mockStreamResumeExtractionWithActiveProvider.mockImplementation(
      (
        _text: string,
        onEvent: (event: AiTaskStreamEvent) => void
      ) => {
        // Provider sends incremental deltas
        onEvent({
          type: 'text-delta',
          delta: { text: 'Hello ' },
        });
        onEvent({
          type: 'text-delta',
          delta: { text: 'World' },
        });
        onEvent({
          type: 'done',
          result: {
            rawText: JSON.stringify({
              extractedInfo: { name: '张三' },
              generatedTitle: '候选人简历',
              compactSummary: '张三',
              contextPrompt: '候选人：张三',
            }),
          },
        });
        return {
          cancelMode: 'hard',
          cancel: vi.fn(),
          unsubscribe: vi.fn(),
        };
      }
    );

    const onPartial = vi.fn();

    startInterviewContextResumeExtractionStream({
      text: '简历原文',
      sessionId: 'session-1',
      onPartial,
      onError: vi.fn(),
    });

    // Current behavior: accumulation happens (rawText is accumulated)
    // This test documents that the service IS accumulating text
    const partialCalls = onPartial.mock.calls;

    // If there was NO accumulation, second call would be just 'World'
    // With accumulation, second call is 'Hello World'
    expect(partialCalls[1][0].rawText).toBe('Hello World');

    // This proves accumulation is happening at InterviewContextExtractionApplicationService line 268:
    // partialRawText += event.delta.text;
  });

  it('does not emit renderer-side telemetry lifecycle on stream error', async () => {
    const { startInterviewContextResumeExtractionStream } = await import(
      '../InterviewContextExtractionApplicationService'
    );

    mockStreamResumeExtractionWithActiveProvider.mockImplementation(
      (
        _text: string,
        onEvent: (event: AiTaskStreamEvent) => void
      ) => {
        onEvent({
          type: 'text-delta',
          delta: {
            text: '{"extractedInfo":{"name":"张三"}}',
            reasoning: '解析中',
          },
        });
        onEvent({
          type: 'error',
          error: {
            code: 'retryable',
            reason: 'network_error',
            message: 'network failed',
          },
        } as AiTaskStreamEvent);
        return {
          cancelMode: 'hard',
          cancel: vi.fn(),
          unsubscribe: vi.fn(),
        };
      }
    );

    const onTokenTelemetryChange = vi.fn();

    startInterviewContextResumeExtractionStream({
      text: '简历原文',
      sessionId: 'session-1',
      onTokenTelemetryChange,
      onError: vi.fn(),
    });

    expect(onTokenTelemetryChange).not.toHaveBeenCalled();
  });

  it('records empty quality diagnostics observed by the unified interpreter', async () => {
    const { startInterviewContextResumeExtractionStream } = await import(
      '../InterviewContextExtractionApplicationService'
    );
    const onError = vi.fn();

    mockStartTaskStream.mockImplementationOnce(
      (request: {
        /** 测试注入的任务解释错误观察器。 */
        onInterpretError?: (error: unknown) => void;
        /** 测试注入的统一任务流事件观察器。 */
        onStreamEvent?: (event: unknown) => void;
      }) => {
        queueMicrotask(() => {
          request.onInterpretError?.({
            quality: {
              contractVersion: 'resume-context-quality-v1',
              state: 'empty',
              corePercentage: 0,
              groups: [],
              acceptedPaths: [],
              extensionPaths: [],
            },
            qualityDiagnostics: {
              acceptedPaths: [],
              rejectedPaths: [],
              extensionPaths: [],
            },
          });
          request.onStreamEvent?.({
            type: 'error',
            error: {
              code: 'invalid_ai_result',
              reason: 'empty_extraction_result',
              aiTaskPhase: 'task_interpret',
              message: 'empty_extraction_result',
            },
            outcome: failedContextOutcome({
              code: 'invalid_ai_result',
              reason: 'empty_extraction_result',
              aiTaskPhase: 'task_interpret',
              message: 'empty_extraction_result',
            }),
          });
        });
        return {
          cancelMode: 'hard',
          cancel: vi.fn(),
          unsubscribe: vi.fn(),
        };
      }
    );

    startInterviewContextResumeExtractionStream({
      text: '简历原文',
      onError,
    });
    await new Promise<void>(resolve => queueMicrotask(resolve));
    await vi.waitFor(() => expect(mockWriteAiTaskDebugFile).toHaveBeenCalledOnce());

    expect(onError).toHaveBeenCalledOnce();
    expect(mockFormatAiTaskDebugData).toHaveBeenCalledWith(
      'interview-context-resume',
      expect.any(String),
      expect.objectContaining({
        qualityDiagnostics: expect.objectContaining({
          promptContractVersion: 'interview-context-resume-v2',
          qualityContractVersion: 'resume-context-quality-v1',
          state: 'empty',
          corePercentage: 0,
        }),
      })
    );
  });

  it('removes internal quality diagnostics from stream business results', async () => {
    const { startInterviewContextResumeExtractionStream } = await import(
      '../InterviewContextExtractionApplicationService'
    );
    const onDone = vi.fn();
    const quality = {
      contractVersion: 'resume-context-quality-v1',
      state: 'partial' as const,
      corePercentage: 20,
      groups: [],
      acceptedPaths: ['name'],
      extensionPaths: [],
    };

    mockStartTaskStream.mockImplementationOnce(
      (request: { onStreamEvent?: (event: unknown) => void }) => {
        queueMicrotask(() => {
          request.onStreamEvent?.({
            type: 'done',
            result: {
              extractedInfo: { name: '张三' },
              generatedTitle: '张三简历',
              compactSummary: '候选人张三',
              contextPrompt: '候选人：张三',
              quality,
              qualityDiagnostics: {
                acceptedPaths: ['name', 'compactSummary'],
                rejectedPaths: [],
                extensionPaths: [],
              },
            },
            outcome: completeContextOutcome({
              extractedInfo: { name: '张三' },
              generatedTitle: '张三简历',
              compactSummary: '候选人张三',
              contextPrompt: '候选人上下文',
              quality,
              qualityDiagnostics: {
                acceptedPaths: ['name', 'compactSummary'],
                rejectedPaths: [],
                extensionPaths: [],
              },
            }),
          });
        });
        return {
          cancelMode: 'hard',
          cancel: vi.fn(),
          unsubscribe: vi.fn(),
        };
      }
    );

    startInterviewContextResumeExtractionStream({
      text: '简历原文',
      onDone,
    });
    await new Promise<void>(resolve => queueMicrotask(resolve));
    await vi.waitFor(() => expect(mockWriteAiTaskDebugFile).toHaveBeenCalledOnce());

    expect(onDone).toHaveBeenCalledWith(
      expect.not.objectContaining({ qualityDiagnostics: expect.anything() }),
      expect.objectContaining({
        outcome: expect.any(Object),
        complete: expect.any(Function),
        discard: expect.any(Function),
      })
    );
    expect(mockFormatAiTaskDebugData).toHaveBeenCalledWith(
      'interview-context-resume',
      expect.any(String),
      expect.objectContaining({
        parsedResult: expect.not.objectContaining({
          qualityDiagnostics: expect.anything(),
        }),
        qualityDiagnostics: expect.objectContaining({
          state: 'partial',
          acceptedPaths: ['name', 'compactSummary'],
        }),
      })
    );
  });
});
