import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';

import type {
  JobDescriptionExtractionResult,
  ResumeExtractionResult,
} from 'lib/ai/extraction';
import type { AiRequestMeta } from 'lib/ai/types';
import type { InterviewContext } from 'shared/interview-context/types';
import type {
  AiTaskBusinessDelivery,
  AiTaskBusinessTelemetry,
} from 'renderer/application/flows/ai/aiTaskBusinessDelivery';
import { createAiTaskBusinessDelivery } from 'renderer/application/flows/ai/aiTaskBusinessDelivery';
import { createAiTaskDeliveryContext } from 'renderer/application/flows/ai/aiTaskOutcome';
import { createAiTaskLifecycle } from 'renderer/application/flows/ai/aiTaskLifecycle';
import type { AiTaskLifecycle } from 'renderer/application/flows/ai/aiTaskLifecycle';
import { createAiTaskUserFacingStateRegistry } from 'renderer/application/flows/ai/aiTaskUserFacingState';
import { bindAiTaskTerminalNotifications } from 'renderer/application/flows/ai/aiTaskTerminalNotification';
import { NotificationCenter } from 'renderer/application/domain/notification/core/NotificationCenter';
import type { StartInterviewContextResumeExtractionStreamInput } from 'renderer/application/domain/interview/InterviewContextExtractionApplicationService';
import { createSessionUiState } from '../interviewContextSessionState';
import { startInterviewContextSideExtraction } from '../interviewContextExtractionSideStream';

const resumeResult: ResumeExtractionResult = {
  extractedInfo: { name: '张三' },
  generatedTitle: '张三简历',
  compactSummary: '张三',
  contextPrompt: '候选人：张三',
};

const jobResult: JobDescriptionExtractionResult = {
  extractedInfo: { position: '软件工程师' },
  generatedTitle: '软件工程师@示例公司',
  compactSummary: '招聘软件工程师',
  contextPrompt: '岗位：软件工程师',
};

/** 质量契约明确判定为空的简历结果；用于验证无效结果终态收口。 */
const emptyResumeResult: ResumeExtractionResult = {
  extractedInfo: {},
  generatedTitle: '',
  compactSummary: '',
  contextPrompt: '',
  quality: {
    contractVersion: 'test-v1',
    state: 'empty',
    corePercentage: 0,
    groups: [],
    acceptedPaths: [],
    extensionPaths: [],
  },
};

const currentContext: InterviewContext = {
  resume: { rawText: '旧简历' },
  jobDescription: { rawText: '旧岗位' },
};

/** 构造已通过公共终态闸门的简历业务交付对象。 */
const createResumeDelivery = (
  /** 中文：测试用的公共 Token 终态快照；缺省表示 Provider 未提供可用遥测。 */
  telemetry?: AiTaskBusinessTelemetry,
  /** 中文：已经由 TaskSpec 解释的简历结果；缺省使用有效样例。 */
  result: ResumeExtractionResult = resumeResult,
  /** 中文：绑定测试请求的页面作用域和低频终态注册表。 */
  options: {
    sessionId?: string;
    requestId?: string;
    registry?: ReturnType<typeof createAiTaskUserFacingStateRegistry>;
  } = {}
): AiTaskBusinessDelivery<ResumeExtractionResult> =>
  createAiTaskBusinessDelivery({
    outcome: {
      status: 'complete',
      result,
      terminalReason: 'completed',
    },
    presentationScope: {
      ...(options.sessionId ? { sessionId: options.sessionId } : {}),
      taskType: 'interview-context-resume',
      target: 'resume',
      requestId: options.requestId ?? 'test-request',
    },
    context: createAiTaskDeliveryContext(),
    ...(options.registry
      ? { userFacing: { registry: options.registry } }
      : {}),
    ...(telemetry ? { telemetry } : {}),
  });

const createCommittedDelivery = <TResult>(input: {
  /** 测试用的任务类型，用于创建真实公共生命周期。 */
  taskType: 'interview-context-resume' | 'interview-context-job';
  /** 测试用的已解释领域结果。 */
  result: TResult;
  /** 测试用的生命周期作用域。 */
  scopeKey: string;
}): {
  /** 测试用的真实公共生命周期。 */
  lifecycle: AiTaskLifecycle;
  /** 测试用的真实业务交付对象。 */
  delivery: AiTaskBusinessDelivery<TResult>;
} => {
  const lifecycle = createAiTaskLifecycle({
    taskType: input.taskType,
    requestId: 1,
    scopeKey: input.scopeKey,
    cancelPolicy: 'supersede',
  });
  return {
    lifecycle,
    delivery: createAiTaskBusinessDelivery({
      outcome: {
        status: 'complete',
        result: input.result,
        terminalReason: 'completed',
      },
      context: createAiTaskDeliveryContext(lifecycle),
      presentationScope: {
        sessionId: 'session-commit-success',
        taskType: input.taskType,
        target: input.taskType.endsWith('resume') ? 'resume' : 'job',
        requestId: '1',
      },
    }),
  };
};

describe('interviewContextExtractionSideStream', () => {
  it('主动停止后迟到的失败和恢复结果不能覆盖后续状态', async () => {
    let stopped = false;
    let handler: StartInterviewContextResumeExtractionStreamInput | undefined;
    let uiState = createSessionUiState();
    const persist = vi.fn().mockResolvedValue(true);
    await startInterviewContextSideExtraction({
      target: 'resume', sessionId: 'stopped', currentContext, currentTargetRequestId: null, draftText: '简历', nextRequestId: () => 42,
      isCurrentRequest: () => true, isStopped: () => stopped,
      updateSessionUiState: (_id, update) => { uiState = update(uiState); }, applyContextOverride: vi.fn(), persistContext: persist,
      getSessionSnapshot: () => undefined, startResumeStream: input => { handler = input; }, normalizeResumeInfo: vi.fn(), normalizeJobDescriptionInfo: vi.fn(),
    });
    stopped = true;
    uiState = { ...uiState, resumeStatus: 'idle', activeResumeRequestId: null };
    await handler?.onError?.(new Error('timeout'), undefined, resumeResult, createResumeDelivery());
    expect(uiState.resumeStatus).toBe('idle');
    expect(persist).toHaveBeenCalledTimes(1);
  });
  it('重试未修改的原文时保留之前有效提取结果', async () => {
    const persist = vi.fn().mockResolvedValue(true);
    await startInterviewContextSideExtraction({
      target: 'resume', sessionId: 'keep', currentContext: { resume: { rawText: '简历', extractedInfo: { name: '候选人' } }, compactSummary: '已有摘要', promptContext: '已有面试上下文' },
      currentTargetRequestId: null, draftText: '简历', nextRequestId: () => 1, isCurrentRequest: () => true,
      updateSessionUiState: vi.fn(), applyContextOverride: vi.fn(), persistContext: persist, getSessionSnapshot: () => undefined,
      startResumeStream: vi.fn(), normalizeResumeInfo: vi.fn(), normalizeJobDescriptionInfo: vi.fn(),
    });
    expect(persist.mock.calls[0]?.[1].resume.extractedInfo).toEqual({ name: '候选人' });
    expect(persist.mock.calls[0]?.[1].compactSummary).toBe('已有摘要');
    expect(persist.mock.calls[0]?.[1].promptContext).toBe('已有面试上下文');
  });
  it('流式空结果通过公共契约失败终态结束并只发送统一通知', async () => {
    let uiState = createSessionUiState();
    const registry = createAiTaskUserFacingStateRegistry();
    const notificationCenter = new NotificationCenter();
    const disposeNotifications = bindAiTaskTerminalNotifications({
      registry,
      notificationCenter,
    });
    const delivery = createResumeDelivery(undefined, emptyResumeResult, {
      sessionId: 'session-empty-result',
      requestId: '11',
      registry,
    });
    const complete = vi.spyOn(delivery, 'complete');
    const startResumeStream = vi.fn(
      (input: StartInterviewContextResumeExtractionStreamInput) => {
        void input.onDone?.(emptyResumeResult, delivery);
      }
    );

    await startInterviewContextSideExtraction({
      target: 'resume',
      sessionId: 'session-empty-result',
      currentContext,
      currentTargetRequestId: null,
      draftText: '新简历',
      nextRequestId: () => 11,
      isCurrentRequest: () => true,
      updateSessionUiState: (_sessionId, updater) => {
        uiState = updater(uiState);
      },
      applyContextOverride: vi.fn(),
      persistContext: vi.fn(async () => true),
      getSessionSnapshot: () => undefined,
      startResumeStream,
      normalizeResumeInfo: (rawText, result) => ({
        rawText,
        extractedInfo: result.extractedInfo,
        generatedTitle: result.generatedTitle,
        compactSummary: result.compactSummary,
        contextPrompt: result.contextPrompt,
      }),
      normalizeJobDescriptionInfo: vi.fn(),
    });

    await vi.waitFor(() => {
      expect(
        registry.get({
          sessionId: 'session-empty-result',
          taskType: 'interview-context-resume',
          target: 'resume',
          requestId: '11',
        })
      ).toMatchObject({
        status: 'failed',
        hasUsableResult: false,
        failure: {
          origin: 'task_contract',
          category: 'invalid_result',
        },
      });
    });
    expect(uiState.resumeStatus).toBe('error');
    expect(notificationCenter.getState().messages).toHaveLength(1);
    expect(notificationCenter.getState().messages[0]?.code).toBe(
      'ai_invalid_result_error'
    );
    expect(notificationCenter.getState().messages[0]?.code).not.toBe(
      'extraction_empty_result'
    );
    // 空结果通过统一 complete 入口发布契约失败，不写入业务快照。
    expect(complete).toHaveBeenCalledOnce();
    disposeNotifications();
    notificationCenter.dispose();
  });

  it('失败流中已恢复的有效提取结果仍通过统一 partial 终态保存', async () => {
    let uiState = createSessionUiState();
    const registry = createAiTaskUserFacingStateRegistry();
    const persistContext = vi.fn(async () => true);
    const delivery = createAiTaskBusinessDelivery<ResumeExtractionResult>({
      outcome: {
        status: 'failed',
        error: { code: 'timeout', message: '请求超时' },
      },
      context: createAiTaskDeliveryContext(),
      presentationScope: {
        sessionId: 'session-recovered-partial',
        taskType: 'interview-context-resume',
        target: 'resume',
        requestId: '7',
      },
      userFacing: { registry },
    });
    const startResumeStream = vi.fn(
      (input: StartInterviewContextResumeExtractionStreamInput) => {
        void input.onError?.(
          { code: 'timeout', message: '请求超时' },
          undefined,
          resumeResult,
          delivery
        );
      }
    );

    await startInterviewContextSideExtraction({
      target: 'resume',
      sessionId: 'session-recovered-partial',
      currentContext,
      currentTargetRequestId: null,
      draftText: '新简历',
      nextRequestId: () => 7,
      isCurrentRequest: () => true,
      updateSessionUiState: (_sessionId, updater) => {
        uiState = updater(uiState);
      },
      applyContextOverride: vi.fn(),
      persistContext,
      getSessionSnapshot: () => undefined,
      startResumeStream,
      normalizeResumeInfo: (rawText, result) => ({
        rawText,
        extractedInfo: result.extractedInfo,
        generatedTitle: result.generatedTitle,
        compactSummary: result.compactSummary,
        contextPrompt: result.contextPrompt,
      }),
      normalizeJobDescriptionInfo: vi.fn(),
    });

    await vi.waitFor(() => {
      expect(persistContext).toHaveBeenCalledTimes(2);
      expect(uiState.resumePreview?.extractedInfo).toEqual({ name: '张三' });
    });
    expect(uiState.resumePreview?.extractedInfo).toEqual({ name: '张三' });
    expect(
      registry.get({
        sessionId: 'session-recovered-partial',
        taskType: 'interview-context-resume',
        target: 'resume',
        requestId: '7',
      })
    ).toMatchObject({ status: 'partial', persistence: 'succeeded' });
  });

  it('请求已经形成 Delivery 后即使旧请求检查失效仍收口已恢复结果', async () => {
    let uiState = createSessionUiState();
    let currentRequest = true;
    const persistContext = vi.fn(async () => true);
    const delivery = createAiTaskBusinessDelivery<ResumeExtractionResult>({
      outcome: {
        status: 'failed',
        error: { code: 'timeout', message: '请求超时' },
      },
      context: createAiTaskDeliveryContext(),
      presentationScope: {
        sessionId: 'session-delivery-terminal',
        taskType: 'interview-context-resume',
        target: 'resume',
        requestId: '8',
      },
    });
    const startResumeStream = vi.fn(
      (input: StartInterviewContextResumeExtractionStreamInput) => {
        // 中文：模拟终态已由公共 Delivery 形成后，旧请求身份检查才失效。
        currentRequest = false;
        void input.onError?.(
          { code: 'timeout', message: '请求超时' },
          undefined,
          resumeResult,
          delivery
        );
      }
    );

    await startInterviewContextSideExtraction({
      target: 'resume',
      sessionId: 'session-delivery-terminal',
      currentContext,
      currentTargetRequestId: null,
      draftText: '新简历',
      nextRequestId: () => 8,
      isCurrentRequest: () => currentRequest,
      updateSessionUiState: (_sessionId, updater) => {
        uiState = updater(uiState);
      },
      applyContextOverride: vi.fn(),
      persistContext,
      getSessionSnapshot: () => undefined,
      startResumeStream,
      normalizeResumeInfo: (rawText, result) => ({
        rawText,
        extractedInfo: result.extractedInfo,
        generatedTitle: result.generatedTitle,
        compactSummary: result.compactSummary,
        contextPrompt: result.contextPrompt,
      }),
      normalizeJobDescriptionInfo: vi.fn(),
    });

    await vi.waitFor(() => {
      expect(uiState.resumePreview?.extractedInfo).toEqual({ name: '张三' });
    });
    expect(persistContext).toHaveBeenCalledTimes(2);
    expect(uiState.resumeStatus).toBe('partial');
  });

  it('最终保存失败时退出 loading、保留预览并发布未保存终态', async () => {
    let uiState = createSessionUiState();
    const updateSessionUiState = vi.fn(
      (_sessionId: string, updater: (state: typeof uiState) => typeof uiState) => {
        uiState = updater(uiState);
      }
    );
    let persistCount = 0;
    const persistContext = vi.fn(async (): Promise<boolean> => {
      persistCount += 1;
      return persistCount === 1;
    });
    const registry = createAiTaskUserFacingStateRegistry();
    const notificationCenter = new NotificationCenter();
    const disposeNotifications = bindAiTaskTerminalNotifications({
      registry,
      notificationCenter,
    });
    const startResumeStream = vi.fn(
      (input: {
        onDone?: (
          result: ResumeExtractionResult,
          delivery: AiTaskBusinessDelivery<ResumeExtractionResult>
        ) => void | Promise<void>;
      }) => {
        void input.onDone?.(
          resumeResult,
          createResumeDelivery(undefined, resumeResult, {
            sessionId: 'session-persist-failed',
            requestId: '9',
            registry,
          })
        );
      }
    );

    await startInterviewContextSideExtraction({
      target: 'resume',
      sessionId: 'session-persist-failed',
      currentContext,
      currentTargetRequestId: null,
      draftText: '新简历',
      nextRequestId: () => 9,
      isCurrentRequest: () => true,
      updateSessionUiState,
      applyContextOverride: vi.fn(),
      persistContext,
      getSessionSnapshot: () => undefined,
      startResumeStream,
      normalizeResumeInfo: (rawText, result) => ({
        rawText,
        extractedInfo: result.extractedInfo,
        generatedTitle: result.generatedTitle,
        compactSummary: result.compactSummary,
        contextPrompt: result.contextPrompt,
      }),
      normalizeJobDescriptionInfo: vi.fn(),
    });

    await vi.waitFor(() => {
      expect(uiState.resumeStatus).toBe('persistence_failed');
    });
    expect(uiState.resumePreview?.extractedInfo).toEqual({ name: '张三' });
    expect(
      registry.get({
        sessionId: 'session-persist-failed',
        taskType: 'interview-context-resume',
        target: 'resume',
        requestId: '9',
      })
    ).toMatchObject({
      status: 'persistence_failed',
      hasUsableResult: true,
      persistence: 'failed',
    });
    expect(notificationCenter.getState().messages).toHaveLength(1);
    expect(notificationCenter.getState().messages[0]?.code).toBe(
      'ai_result_not_saved'
    );
    disposeNotifications();
    notificationCenter.dispose();
  });

  it('结果持久化只通过统一业务交付对象收口', () => {
    const source = readFileSync(
      new URL('../interviewContextExtractionSideStream.ts', import.meta.url),
      'utf8'
    );

    expect(source).toContain('AiTaskBusinessDelivery');
    expect(source).toContain('delivery.complete({');
    expect(source).not.toContain('delivery.commit(');
    expect(source).not.toContain('AiTaskDeliveryContext');
    expect(source).not.toContain('onDeliveryContext');
    expect(source).not.toContain('runGuardedCommit');
    expect(source).not.toContain('completeCommit');
  });

  it('启动同步失败时通过公共失败报告入口收口', async () => {
    const reportFailure = vi.fn();
    const startResumeStream = vi.fn(() => {
      throw new Error('provider_start_failed');
    });

    await startInterviewContextSideExtraction({
      target: 'resume',
      sessionId: 'session-start-failure',
      currentContext,
      currentTargetRequestId: null,
      draftText: '新简历',
      nextRequestId: () => 12,
      isCurrentRequest: () => true,
      updateSessionUiState: vi.fn(),
      applyContextOverride: vi.fn(),
      persistContext: vi.fn(async () => true),
      getSessionSnapshot: () => undefined,
      startResumeStream,
      normalizeResumeInfo: (rawText, result) => ({
        rawText,
        extractedInfo: result.extractedInfo,
        generatedTitle: result.generatedTitle,
        compactSummary: result.compactSummary,
        contextPrompt: result.contextPrompt,
      }),
      normalizeJobDescriptionInfo: vi.fn(),
      reportFailure,
    });

    await vi.waitFor(() => {
      expect(reportFailure).toHaveBeenCalledWith(
        expect.objectContaining({
          taskType: 'interview-context-resume',
          requestId: 12,
          sessionId: 'session-start-failure',
          target: 'resume',
          error: expect.any(Error),
          fallbackOrigin: 'provider',
        })
      );
    });
  });

  it('Token 终态快照只从统一交付对象读取，不再从业务层直接查询公共 Store', () => {
    const source = readFileSync(
      new URL('../interviewContextExtractionSideStream.ts', import.meta.url),
      'utf8'
    );

    expect(source).toContain('delivery?.telemetry?.snapshot');
    expect(source).not.toContain('getTokenTelemetrySnapshot');
    expect(source).not.toContain('getWindowTokenTelemetrySnapshot');
    expect(source).not.toContain('window.App?.ai?.getTokenTelemetryState');
  });

  it('上下文流式页面交付不再叠加业务侧批处理器', () => {
    const source = readFileSync(
      new URL('../interviewContextExtractionSideStream.ts', import.meta.url),
      'utf8'
    );

    // 中文：页面刷新节奏只能由公共流式交付调度器拥有。
    expect(source).not.toContain('createBatchedPartialHandler');
    expect(source).not.toContain('batcher.onPartial');
  });

  it('持久化等待期间请求失效时不再提交旧成功状态', async () => {
    let current = true;
    let resolveFinalPersist: ((value: boolean) => void) | undefined;
    let uiState = createSessionUiState();
    const updateSessionUiState = vi.fn(
      (_sessionId: string, updater: (state: typeof uiState) => typeof uiState) => {
        uiState = updater(uiState);
      }
    );
    const persistContext = vi
      .fn()
      .mockResolvedValueOnce(true)
      .mockImplementationOnce(
        () =>
          new Promise<boolean>(resolve => {
            resolveFinalPersist = resolve;
          })
      );

    const startResumeStream = vi.fn(
      ({
        onDone,
      }: {
        /** 接收统一 TaskSpec 结果和唯一业务交付对象。 */
        onDone?: (
          result: ResumeExtractionResult,
          delivery: AiTaskBusinessDelivery<ResumeExtractionResult>
        ) => void;
      }) => {
        onDone?.(
          resumeResult,
          createResumeDelivery(undefined, resumeResult, {
            sessionId: 'session-1',
          })
        );
        return undefined;
      }
    );

    const pending = startInterviewContextSideExtraction({
      target: 'resume',
      sessionId: 'session-1',
      currentContext,
      currentTargetRequestId: null,
      draftText: '新简历',
      nextRequestId: () => 1,
      isCurrentRequest: () => current,
      updateSessionUiState,
      applyContextOverride: vi.fn(),
      persistContext,
      getSessionSnapshot: () => undefined,
      startResumeStream,
      normalizeResumeInfo: (rawText, result) => ({
        rawText,
        extractedInfo: result.extractedInfo,
        generatedTitle: result.generatedTitle,
        compactSummary: result.compactSummary,
        contextPrompt: result.contextPrompt,
      }),
      normalizeJobDescriptionInfo: (rawText, result: JobDescriptionExtractionResult) => ({
        rawText,
        extractedInfo: result.extractedInfo,
      }),
    });

    await pending;
    expect(persistContext).toHaveBeenCalledTimes(2);

    current = false;
    resolveFinalPersist?.(true);
    await Promise.resolve();
    await Promise.resolve();

    expect(uiState.resumeStatus).toBe('loading');
  });

  it.each([
    {
      target: 'resume' as const,
      taskType: 'interview-context-resume' as const,
      result: resumeResult,
      scopeKey: 'interview-context-resume:commit-success',
    },
    {
      target: 'job' as const,
      taskType: 'interview-context-job' as const,
      result: jobResult,
      scopeKey: 'interview-context-job:commit-success',
    },
  ])('提交成功后 $target 提取必须退出 loading 状态', async testCase => {
    let uiState = createSessionUiState();
    const updateSessionUiState = vi.fn(
      (_sessionId: string, updater: (state: typeof uiState) => typeof uiState) => {
        uiState = updater(uiState);
      }
    );
    const persistContext = vi.fn(async () => true);
    const { lifecycle, delivery } = createCommittedDelivery({
      taskType: testCase.taskType,
      result: testCase.result,
      scopeKey: testCase.scopeKey,
    });
    const startStream = vi.fn((input: {
      /** 将真实生命周期交给提取流程。 */
      onLifecycle?: (lifecycle: AiTaskLifecycle) => void;
      /** 触发已完成的真实业务交付。 */
      onDone?: (
        result: ResumeExtractionResult | JobDescriptionExtractionResult,
        delivery: AiTaskBusinessDelivery<
          ResumeExtractionResult | JobDescriptionExtractionResult
        >
      ) => void | Promise<void>;
    }) => {
      input.onLifecycle?.(lifecycle);
      void input.onDone?.(testCase.result, delivery);
    });

    await startInterviewContextSideExtraction({
      target: testCase.target,
      sessionId: 'session-commit-success',
      currentContext,
      currentTargetRequestId: null,
      draftText: `${testCase.target} 原文`,
      nextRequestId: () => 1,
      isCurrentRequest: () => true,
      updateSessionUiState,
      applyContextOverride: vi.fn(),
      persistContext,
      getSessionSnapshot: () => undefined,
      startResumeStream: testCase.target === 'resume' ? startStream : undefined,
      startJobStream: testCase.target === 'job' ? startStream : undefined,
      normalizeResumeInfo: (rawText, result) => ({
        rawText,
        extractedInfo: result.extractedInfo,
        generatedTitle: result.generatedTitle,
        compactSummary: result.compactSummary,
        contextPrompt: result.contextPrompt,
      }),
      normalizeJobDescriptionInfo: (rawText, result) => ({
        rawText,
        extractedInfo: result.extractedInfo,
        generatedTitle: result.generatedTitle,
        compactSummary: result.compactSummary,
        contextPrompt: result.contextPrompt,
      }),
    });

    await vi.waitFor(() => {
      expect(
        testCase.target === 'resume'
          ? uiState.resumeStatus
          : uiState.jobStatus
      ).toBe('success');
    });
    expect(persistContext).toHaveBeenCalledTimes(2);
  });

  it('最终持久化的 Token 消耗来自业务交付快照，不再由上下文业务层查询或计算', async () => {
    const persistedContexts: InterviewContext[] = [];
    const persistContext = vi.fn(
      async (_sessionId: string, context: InterviewContext): Promise<boolean> => {
        persistedContexts.push(context);
        return true;
      }
    );
    const tokenTelemetry: AiTaskBusinessTelemetry = {
      requestKey: 'interview-context-request-1',
      groupId: 'interview-context:resume:session-token:1',
      lifecycle: 'completed',
      snapshot: {
        estimatedInputTokens: 120,
        estimatedOutputTokens: 80,
        actualInputTokens: 100,
        actualOutputTokens: 42,
        source: 'provider_usage',
      },
    };
    const startResumeStream = vi.fn(
      ({
        onDone,
      }: {
        /** 中文：接收统一业务交付对象，快照由公共层提供。 */
        onDone?: (
          result: ResumeExtractionResult,
          delivery: AiTaskBusinessDelivery<ResumeExtractionResult>
        ) => void | Promise<void>;
      }) => {
        void onDone?.(
          resumeResult,
          createResumeDelivery(tokenTelemetry, resumeResult, {
            sessionId: 'session-token',
            requestId: '1',
          })
        );
      }
    );

    await startInterviewContextSideExtraction({
      target: 'resume',
      sessionId: 'session-token',
      currentContext,
      currentTargetRequestId: null,
      draftText: '新简历',
      nextRequestId: () => 1,
      isCurrentRequest: () => true,
      updateSessionUiState: vi.fn(),
      applyContextOverride: vi.fn(),
      persistContext,
      getSessionSnapshot: () => undefined,
      startResumeStream,
      normalizeResumeInfo: (rawText, result) => ({
        rawText,
        extractedInfo: result.extractedInfo,
        generatedTitle: result.generatedTitle,
        compactSummary: result.compactSummary,
        contextPrompt: result.contextPrompt,
      }),
      normalizeJobDescriptionInfo: vi.fn(),
    });

    await vi.waitFor(() => expect(persistedContexts).toHaveLength(2));
    expect(persistedContexts[1]?.resume?.extractionTokenTelemetry).toEqual(
      tokenTelemetry.snapshot
    );
  });

  it('切换选中会话不取消后台任务，两个会话结果分别写回各自会话', async () => {
    const persistedSessionIds: string[] = [];
    let nextRequestId = 0;
    const persistContext = vi.fn(
      async (sessionId: string): Promise<boolean> => {
        persistedSessionIds.push(sessionId);
        return true;
      }
    );
    const startResumeStream = vi.fn(
      ({
        onDone,
        sessionId,
      }: {
        /** 接收统一 TaskSpec 结果和唯一业务交付对象。 */
        sessionId?: string;
        onDone?: (
          result: ResumeExtractionResult,
          delivery: AiTaskBusinessDelivery<ResumeExtractionResult>
        ) => void;
      }) => {
        onDone?.(
          resumeResult,
          createResumeDelivery(undefined, resumeResult, { sessionId })
        );
        return undefined;
      }
    );
    const createInput = (sessionId: string) => ({
      target: 'resume' as const,
      sessionId,
      currentContext,
      currentTargetRequestId: null,
      draftText: `${sessionId} 的简历`,
      nextRequestId: () => {
        nextRequestId += 1;
        return nextRequestId;
      },
      isCurrentRequest: () => true,
      updateSessionUiState: vi.fn(),
      applyContextOverride: vi.fn(),
      persistContext,
      getSessionSnapshot: () => undefined,
      startResumeStream,
      normalizeResumeInfo: (rawText: string, result: ResumeExtractionResult) => ({
        rawText,
        extractedInfo: result.extractedInfo,
        generatedTitle: result.generatedTitle,
        compactSummary: result.compactSummary,
        contextPrompt: result.contextPrompt,
      }),
      normalizeJobDescriptionInfo: vi.fn(),
    });

    await Promise.all([
      startInterviewContextSideExtraction(createInput('session-a')),
      startInterviewContextSideExtraction(createInput('session-b')),
    ]);

    expect(startResumeStream).toHaveBeenCalledTimes(2);
    expect(persistedSessionIds).toEqual(
      expect.arrayContaining(['session-a', 'session-b'])
    );
  });

  it('把取消作用域绑定到会话和提取目标，停止时不会误取消其他请求', async () => {
    /** 记录每次发给统一任务入口的请求元数据。 */
    const requestMetas: AiRequestMeta[] = [];
    const startResumeStream = vi.fn(
      ({ requestMeta }: { requestMeta?: AiRequestMeta }) => {
        if (requestMeta) {
          requestMetas.push(requestMeta);
        }
        return undefined;
      }
    );

    const createInput = (sessionId: string) => ({
      target: 'resume' as const,
      sessionId,
      currentContext,
      currentTargetRequestId: null,
      draftText: `${sessionId} 的简历`,
      nextRequestId: () => 1,
      isCurrentRequest: () => true,
      updateSessionUiState: vi.fn(),
      applyContextOverride: vi.fn(),
      persistContext: vi.fn(async () => true),
      getSessionSnapshot: () => undefined,
      startResumeStream,
      startJobStream: startResumeStream,
      normalizeResumeInfo: (rawText: string, result: ResumeExtractionResult) => ({
        rawText,
        extractedInfo: result.extractedInfo,
        generatedTitle: result.generatedTitle,
        compactSummary: result.compactSummary,
        contextPrompt: result.contextPrompt,
      }),
      normalizeJobDescriptionInfo: vi.fn(),
    });

    await startInterviewContextSideExtraction(createInput('session-a'));
    await startInterviewContextSideExtraction({
      ...createInput('session-a'),
      target: 'job',
    });
    await startInterviewContextSideExtraction(createInput('session-b'));

    expect(requestMetas.map(meta => meta.scopeKey)).toEqual([
      'interview-context-resume:session-a',
      'interview-context-job:session-a',
      'interview-context-resume:session-b',
    ]);
    expect(requestMetas.every(meta => meta.cancelPolicy === 'supersede')).toBe(
      true
    );
  });

  it('把上下文页面快照绑定到会话、提取目标和具体请求', async () => {
    const startResumeStream = vi.fn(() => undefined);

    await startInterviewContextSideExtraction({
      target: 'resume',
      sessionId: 'session-scope',
      currentContext,
      currentTargetRequestId: null,
      draftText: '新简历',
      nextRequestId: () => 7,
      isCurrentRequest: () => true,
      updateSessionUiState: vi.fn(),
      applyContextOverride: vi.fn(),
      persistContext: vi.fn(async () => true),
      getSessionSnapshot: () => undefined,
      startResumeStream,
      normalizeResumeInfo: (rawText, result) => ({
        rawText,
        extractedInfo: result.extractedInfo,
        generatedTitle: result.generatedTitle,
        compactSummary: result.compactSummary,
        contextPrompt: result.contextPrompt,
      }),
      normalizeJobDescriptionInfo: vi.fn(),
    });

    expect(startResumeStream).toHaveBeenCalledWith(
      expect.objectContaining({
        sessionId: 'session-scope',
        requestId: 7,
        presentationTarget: 'resume',
      })
    );
  });

  it('统一业务交付对象在上下文最终持久化完成后才收口', async () => {
    const events: string[] = [];
    const baseContext = createAiTaskDeliveryContext();
    const delivery = createAiTaskBusinessDelivery<ResumeExtractionResult>({
      outcome: {
        status: 'complete',
        result: resumeResult,
        terminalReason: 'completed',
      },
      presentationScope: {
        sessionId: 'session-1',
        taskType: 'interview-context-resume',
        target: 'resume',
        requestId: '1',
      },
      context: {
        ...baseContext,
        runGuardedCommit: async operation => {
          events.push('accept');
          const committed = await operation();
          events.push('complete');
          return baseContext.completeCommit(committed);
        },
      },
    });
    const persistContext = vi.fn(
      async (): Promise<boolean> => {
        events.push('persist');
        return true;
      }
    );
    const startResumeStream = vi.fn(
      ({
        onDone,
      }: {
        /** 接收 TaskSpec 已解释的简历结果。 */
        onDone?: (
          result: ResumeExtractionResult,
          delivery: AiTaskBusinessDelivery<ResumeExtractionResult>
        ) => void;
      }) => {
        onDone?.(resumeResult, delivery);
        return undefined;
      }
    );

    await startInterviewContextSideExtraction({
      target: 'resume',
      sessionId: 'session-1',
      currentContext,
      currentTargetRequestId: null,
      draftText: '新简历',
      nextRequestId: () => 1,
      isCurrentRequest: () => true,
      updateSessionUiState: vi.fn(),
      applyContextOverride: vi.fn(),
      persistContext,
      getSessionSnapshot: () => undefined,
      startResumeStream,
      normalizeResumeInfo: (rawText, result) => ({
        rawText,
        extractedInfo: result.extractedInfo,
        generatedTitle: result.generatedTitle,
        compactSummary: result.compactSummary,
        contextPrompt: result.contextPrompt,
      }),
      normalizeJobDescriptionInfo: vi.fn(),
    });

    await vi.waitFor(() => {
      expect(events).toEqual(['persist', 'accept', 'persist', 'complete']);
    });
    expect(persistContext).toHaveBeenCalledTimes(2);
  });
});
