import { describe, expect, it, vi } from 'vitest';

import type {
  JobDescriptionExtractionResult,
  ResumeExtractionResult,
} from 'lib/ai/extraction';
import type { AiProviderTransportResult, AiQuestionInput } from 'lib/ai/types';
import {
  INTERVIEW_CONTEXT_JOB_OUTPUT_JSON_SCHEMA,
  INTERVIEW_CONTEXT_RESUME_OUTPUT_JSON_SCHEMA,
} from 'lib/ai/taskSpecs/interviewContextTaskSpecs';
import { createAiTaskLifecycle } from 'renderer/application/flows/ai/aiTaskLifecycle';
import type { UnifiedAiTaskRequestInput } from 'renderer/application/flows/ai/aiRequestExecution';
import { createAiTaskBusinessAdapter } from 'renderer/application/flows/ai/aiTaskBusinessAdapter';
import { AiTaskDeliveryExecutor } from 'renderer/application/flows/ai/aiTaskDeliveryExecutor';
import { resolveAiTaskExecutionPolicyFromSettings } from 'renderer/application/flows/ai/resolveAiTaskExecutionPolicyFromSettings';
import type { AiTaskOutcome } from 'renderer/application/flows/ai/aiTaskOutcome';
import {
  extractAiTaskPartialRecoveryInput,
  resolveAiTaskResolution,
  resolveAiTaskTerminalReason,
  tryRecoverAiTaskOutcome,
} from 'renderer/application/flows/ai/aiTaskResultResolver';

import { executeInterviewContextExtraction } from '../interviewContextSessionExtraction';

const createResumeResult = (): ResumeExtractionResult => ({
  extractedInfo: { name: '张三' },
  generatedTitle: '张三简历',
  compactSummary: '张三，5年前端经验',
  contextPrompt: '候选人：张三',
});

const createJobResult = (): JobDescriptionExtractionResult => ({
  extractedInfo: { title: '高级前端' },
  generatedTitle: '高级前端@某公司',
  compactSummary: '招聘高级前端',
  contextPrompt: '岗位：高级前端',
});

let testLifecycleRequestId = 0;

/** 将业务样例编码为统一 Provider transport 原始结果。 */
const toTransportResult = (
  result: ResumeExtractionResult | JobDescriptionExtractionResult
): AiProviderTransportResult => ({
  rawText: JSON.stringify(result),
});

const expectPreparedExtractionInput = (
  /** 真实业务适配器交付给测试传输层的请求。 */
  input: unknown,
  /** 本次提取所属的任务，不能混用简历与岗位作用域。 */
  taskType: 'interview-context-resume' | 'interview-context-job',
  /** 必须完整保留的原始业务文本。 */
  sourceText: string,
  /** 任务声明的结构化输出契约。 */
  outputJsonSchema: object,
  /** 并发请求独立的作用域和分组信息。 */
  requestMeta: object
): void => {
  expect(input as AiQuestionInput).toEqual(
    expect.objectContaining({
      question: expect.stringContaining(sourceText),
      requestMeta: expect.objectContaining({ taskType, ...requestMeta }),
      resourcePolicy: {
        latencyClass: 'background',
        maxOutputTokens: 8192,
        generationLimitScope: 'total',
      },
      outputJsonSchema,
    })
  );
};

/** 创建执行真实 TaskSpec、仅替换外部 transport 的测试 TaskRunner。 */
const createTestTaskRunner = (input: {
  /** 简历任务使用的可观察 transport。 */
  extractResume: (request: AiQuestionInput) => Promise<AiProviderTransportResult>;
  /** 岗位任务使用的可观察 transport。 */
  extractJob: (request: AiQuestionInput) => Promise<AiProviderTransportResult>;
}) => ({
  async executeWaitTask<
    TTaskInput,
    TResult,
  >(
    /** TaskRunner 收到的真实 TaskSpec 与业务输入。 */
    request: UnifiedAiTaskRequestInput<TTaskInput, TResult>
  ): Promise<AiTaskOutcome<TResult>> {
    const preparedInput = request.spec.composeRequest(
      request.input as TTaskInput
    );
    const providerInput: AiQuestionInput = {
      ...preparedInput,
      ...(request.resourcePolicy
        ? { resourcePolicy: request.resourcePolicy }
        : {}),
    };
    try {
      // 中文：真实 Runner 会先发布生命周期，Delivery 才能绑定不可伪造的请求作用域。
      request.onLifecycle?.(
        createAiTaskLifecycle({
          taskType: request.spec.taskType,
          requestId: ++testLifecycleRequestId,
        })
      );
      const rawResult = await (request.spec.taskType === 'interview-context-resume'
        ? input.extractResume(providerInput)
        : input.extractJob(providerInput));
      request.onRawResult?.(rawResult);
      const resolution = resolveAiTaskResolution(request.spec, rawResult);
      return {
        status: resolution.state,
        result: resolution.result,
        ...(resolution.quality ? { quality: resolution.quality } : {}),
        ...(resolution.diagnostics !== undefined
          ? { diagnostics: resolution.diagnostics }
          : {}),
        terminalReason: 'completed',
      };
    } catch (error) {
      const recovered = tryRecoverAiTaskOutcome({
        spec: request.spec,
        input: extractAiTaskPartialRecoveryInput(error),
        terminalReason: resolveAiTaskTerminalReason(error),
        cause: error,
      });
      return recovered ?? { status: 'failed', error };
    }
  },
});

/** 创建使用真实业务适配器、仅替换外部 transport 的测试适配器。 */
const createTestTaskAdapter = (input: {
  /** 简历任务使用的可观察 transport。 */
  extractResume: (request: AiQuestionInput) => Promise<AiProviderTransportResult>;
  /** 岗位任务使用的可观察 transport。 */
  extractJob: (request: AiQuestionInput) => Promise<AiProviderTransportResult>;
}) =>
  createAiTaskBusinessAdapter({
    prepareTaskInput: async <TTaskInput>() => ({} as TTaskInput),
  createDeliveryExecutor: () =>
      new AiTaskDeliveryExecutor(createTestTaskRunner(input)),
    /** 中文：测试组合层提供资源策略，保持与生产运行时相同的边界。 */
    resolveTaskExecutionPolicy: resolveAiTaskExecutionPolicyFromSettings,
  });

describe('interviewContextSessionExtraction', () => {
  it('runs resume and job extraction concurrently with task-scoped request metadata', async () => {
    const extractResume = vi
      .fn()
      .mockResolvedValue(toTransportResult(createResumeResult()));
    const extractJob = vi
      .fn()
      .mockResolvedValue(toTransportResult(createJobResult()));

    const result = await executeInterviewContextExtraction(
      {
        resumeText: '简历原文',
        jobText: '岗位原文',
        sessionId: 'session-1',
        requestMeta: {
          scopeKey: 'interview-context:session-1:ignored',
          groupId: 'interview-context:session-1:1',
          cancelPolicy: 'supersede',
        },
      },
      {
        createTaskAdapter: () =>
          createTestTaskAdapter({ extractResume, extractJob }),
      }
    );

    expectPreparedExtractionInput(
      extractResume.mock.calls[0]?.[0],
      'interview-context-resume',
      '简历原文',
      INTERVIEW_CONTEXT_RESUME_OUTPUT_JSON_SCHEMA,
      {
        scopeKey: 'interview-context-resume:session-1',
        groupId: 'interview-context:session-1:1',
        cancelPolicy: 'supersede',
      }
    );
    expectPreparedExtractionInput(
      extractJob.mock.calls[0]?.[0],
      'interview-context-job',
      '岗位原文',
      INTERVIEW_CONTEXT_JOB_OUTPUT_JSON_SCHEMA,
      {
        scopeKey: 'interview-context-job:session-1',
        groupId: 'interview-context:session-1:1',
        cancelPolicy: 'supersede',
      }
    );
    expect(result.resumeResult?.generatedTitle).toBe('张三简历');
    expect(result.jobResult?.generatedTitle).toBe('高级前端@某公司');
    expect(result.resumeFailure).toBeUndefined();
    expect(result.jobFailure).toBeUndefined();
  });

  it('returns original failures when both extraction tasks fail', async () => {
    const extractResume = vi.fn().mockRejectedValue(new Error('resume failed'));
    const extractJob = vi.fn().mockRejectedValue(new Error('job failed'));

    const result = await executeInterviewContextExtraction(
      {
        resumeText: '简历原文',
        jobText: '岗位原文',
      },
      {
        createTaskAdapter: () =>
          createTestTaskAdapter({ extractResume, extractJob }),
      }
    );

    expect(extractResume).toHaveBeenCalledTimes(1);
    expect(extractJob).toHaveBeenCalledTimes(1);
    expect(result.resumeResult).toBeUndefined();
    expect(result.jobResult).toBeUndefined();
    expect(result.resumeFailure).toEqual(new Error('resume failed'));
    expect(result.jobFailure).toEqual(new Error('job failed'));
  });

  it('等待型任务从错误中的累计 Provider 文本恢复 partial 结果', async () => {
    const truncatedRawText =
      '{"extractedInfo":{"name":"张三","projectExperience":[{"projectName":"项目A"},{"projectName":"中断';
    const timeoutFailure = {
      code: 'timeout',
      reason: 'timeout',
      cancelReason: 'timeout' as const,
      timeoutPhase: 'total' as const,
      streamDebug: { accumulatedContent: truncatedRawText },
    };
    const extractResume = vi.fn().mockRejectedValue(timeoutFailure);
    const extractJob = vi
      .fn()
      .mockResolvedValue(toTransportResult(createJobResult()));

    const result = await executeInterviewContextExtraction(
      {
        resumeText: '简历原文',
        jobText: '岗位原文',
      },
      {
        createTaskAdapter: () =>
          createTestTaskAdapter({ extractResume, extractJob }),
      }
    );

    expect(result.resumeResult?.extractedInfo).toEqual({
      name: '张三',
      projectExperience: [{ projectName: '项目A' }],
    });
    expect(result.resumeResult?.quality).toMatchObject({ state: 'partial' });
    expect(result.resumeFailure).toEqual(timeoutFailure);
    expect(result.jobResult?.generatedTitle).toBe('高级前端@某公司');
  });

  it('marks the side as failed when extraction resolves to empty defaults', async () => {
    const extractResume = vi.fn().mockResolvedValue(
      toTransportResult({
        extractedInfo: {},
        generatedTitle: '未命名面试',
        compactSummary: '简历解析失败',
        contextPrompt: '',
      })
    );
    const extractJob = vi
      .fn()
      .mockResolvedValue(toTransportResult(createJobResult()));

    const result = await executeInterviewContextExtraction(
      {
        resumeText: '简历原文',
        jobText: '岗位原文',
      },
      {
        createTaskAdapter: () =>
          createTestTaskAdapter({ extractResume, extractJob }),
      }
    );

    expect(result.resumeResult).toBeUndefined();
    expect(result.jobResult?.generatedTitle).toBe('高级前端@某公司');
    expect(result.resumeFailure).toMatchObject({
      code: 'invalid_ai_result',
      reason: 'empty_extraction_result',
      aiTaskPhase: 'task_interpret',
    });
    expect(result.jobFailure).toBeUndefined();
  });

  it('preserves provider configuration failures without converting them to UI copy', async () => {
    const extractResume = vi.fn().mockRejectedValue(
      new Error('provider_not_configured')
    );
    const extractJob = vi.fn().mockRejectedValue(
      new Error('provider_not_configured')
    );

    const result = await executeInterviewContextExtraction(
      {
        resumeText: '简历原文',
        jobText: '岗位原文',
      },
      {
        createTaskAdapter: () =>
          createTestTaskAdapter({ extractResume, extractJob }),
      }
    );

    expect(result.resumeFailure).toEqual(new Error('provider_not_configured'));
    expect(result.jobFailure).toEqual(new Error('provider_not_configured'));
  });
});
