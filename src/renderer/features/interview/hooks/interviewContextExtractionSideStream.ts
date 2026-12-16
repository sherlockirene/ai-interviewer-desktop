// File Size and Split Recommendation: 将终态处理与请求启动拆开，保留此函数作为入口。
import type {
  JobDescriptionExtractionResult,
  ResumeExtractionResult,
} from 'lib/ai/extraction';
import type { AiStreamDeliveryStats } from 'lib/ai/stream/aiStreamDeliveryScheduler';
import type { AiTokenTelemetrySnapshot } from 'lib/ai/types';
import type {
  StartInterviewContextJobExtractionStreamInput,
  StartInterviewContextResumeExtractionStreamInput,
} from 'renderer/application/domain/interview/InterviewContextExtractionApplicationService';
import type { AiTaskBusinessFailureReport } from 'renderer/application/flows/ai/aiTaskBusinessAdapter';
import type { AiTaskBusinessDelivery } from 'renderer/application/flows/ai/aiTaskBusinessDelivery';
import type { AiTaskLifecycle } from 'renderer/application/flows/ai/aiTaskLifecycle';
import type { AiTaskUserFacingTerminalEvent } from 'renderer/application/flows/ai/aiTaskUserFacingState';
import type { AiPerformanceMetrics } from 'renderer/domain/ai/contracts';
import type { AiTaskCommitContext } from 'shared/ai/aiTaskCommit';
import type {
  InterviewContext,
  JobDescriptionInfo,
  ResumeInfo,
} from 'shared/interview-context/types';
import type { InterviewSession } from 'shared/interview-replay/types';
import {
  hasMeaningfulExtractionResult,
  isCancelledError,
  isNetworkError,
} from './interviewContextExtractionErrorDetection';
import {
  buildAutoTitle,
  buildPromptContext,
  shouldApplyAutoTitle,
} from './interviewContextSessionHelpers';
import type { SessionUiState } from './interviewContextSessionState';
import {
  buildSingleTargetCancelledState,
  buildSingleTargetEmptyResultState,
  buildSingleTargetErrorState,
  buildSingleTargetLoadingState,
  buildSingleTargetNetworkErrorState,
  buildSingleTargetPersistenceFailedState,
  buildSingleTargetSuccessState,
} from './interviewContextSessionUiStateHelpers';
export type StartInterviewContextSideExtractionInput = {
  /** 当前单独重新提取的目标。 */
  target: 'resume' | 'job';
  /** 当前面试会话 ID。 */
  sessionId: string;
  /** 提取前已经持久化的完整上下文。 */
  currentContext: InterviewContext;
  /** 当前目标正在执行的请求 ID；非空时禁止重复提交。 */
  currentTargetRequestId: number | null;
  /** 用户确认提交的当前目标原文。 */
  draftText: string;
  /** 生成当前会话内单调递增请求 ID。 */
  nextRequestId: () => number;
  /** 判断异步回调是否仍属于当前有效请求。 */
  isCurrentRequest: (
    sessionId: string,
    target: 'resume' | 'job',
    requestId: number
  ) => boolean;
  /** 用户是否已主动停止该请求；迟到终态不得覆盖新请求。 */
  isStopped?: (requestId: number) => boolean;
  /** 以不可变更新方式写入当前会话瞬时界面状态。 */
  updateSessionUiState: (
    sessionId: string,
    updater: (current: SessionUiState) => SessionUiState
  ) => void;
  /** 立即投影尚未持久化的上下文。 */
  applyContextOverride: (sessionId: string, context: InterviewContext) => void;
  /** 保存上下文及可选自动标题，返回是否成功。 */
  persistContext: (
    sessionId: string,
    context: InterviewContext,
    nextTitle?: string | null,
    /** 公共生命周期提交闸门；失效时禁止继续更新本地快照。 */
    canCommit?: () => boolean,
    /** AI 结果写入时携带的版本身份；草稿保存不传入。 */
    commitContext?: AiTaskCommitContext
  ) => Promise<boolean>;
  /** 通知用户本地会话持久化失败。 */
  notifyPersistenceError?: () => void;
  /** 读取当前会话最新快照。 */
  getSessionSnapshot: (
    sessionId: string
  ) => InterviewSession | null | undefined;
  /** 发起简历统一流式任务。 */
  startResumeStream?: (
    input: StartInterviewContextResumeExtractionStreamInput
  ) => unknown;
  /** 发起岗位统一流式任务。 */
  startJobStream?: (
    input: StartInterviewContextJobExtractionStreamInput
  ) => unknown;
  /** 中文：在 Delivery 尚未形成时，把启动失败交给公共用户终态入口。 */
  reportFailure?: (
    /** 中文：当前启动失败及其稳定请求作用域。 */
    failure: AiTaskBusinessFailureReport
  ) => AiTaskUserFacingTerminalEvent | undefined;
  /** 把简历领域结果转换为持久化结构。 */
  normalizeResumeInfo: (
    rawText: string,
    result: ResumeExtractionResult
  ) => ResumeInfo;
  /** 把岗位领域结果转换为持久化结构。 */
  normalizeJobDescriptionInfo: (
    rawText: string,
    result: JobDescriptionExtractionResult
  ) => JobDescriptionInfo;
};

/** 从唯一业务交付对象读取公共 Token 终态；业务层不再查询 Token Store。 */
const readDeliveryTokenTelemetry = <TResult>(
  /** 中文：当前终态唯一业务交付对象；没有快照时返回空值。 */
  delivery?: AiTaskBusinessDelivery<TResult>
): AiTokenTelemetrySnapshot => delivery?.telemetry?.snapshot ?? null;

export const startInterviewContextSideExtraction = async (
  input: StartInterviewContextSideExtractionInput
): Promise<void> => {
  if (input.currentTargetRequestId !== null) {
    return;
  }
  const rawText = input.draftText.trim();
  if (!rawText) {
    return;
  }
  const requestId = input.nextRequestId();
  let requestLifecycle: AiTaskLifecycle | undefined;
  const canCommit = (): boolean =>
    !input.isStopped?.(requestId) &&
    (requestLifecycle?.canCommit() ??
      input.isCurrentRequest(input.sessionId, input.target, requestId));
  const targetPrefix = input.target === 'resume' ? 'resume' : 'job';
  /** 中文：当前目标对应的稳定 AI 任务类型，供公共失败上下文直接关联。 */
  const terminalTaskType =
    input.target === 'resume'
      ? ('interview-context-resume' as const)
      : ('interview-context-job' as const);
  /** 同一会话同一提取目标复用一个取消作用域，不串联其他会话或目标。 */
  const requestScopeKey = `interview-context-${targetPrefix}:${input.sessionId}`;
  const telemetryGroupId = `interview-context:${targetPrefix}:${input.sessionId}:${requestId}`;
  const streamStartedAt = Date.now();
  /** 中文：公共调度器在终态回传的页面交付统计；不在提取业务层逐增量计数。 */
  let streamDeliveryStats: AiStreamDeliveryStats | undefined;
  const buildPerformance = (): AiPerformanceMetrics => ({
    totalDurationMs: Math.max(0, Date.now() - streamStartedAt),
    ...(typeof streamDeliveryStats?.firstDeliveryLatencyMs === 'number'
      ? { firstTokenLatencyMs: streamDeliveryStats.firstDeliveryLatencyMs }
      : {}),
    streamDeltaCount: streamDeliveryStats?.deliveredSnapshotCount ?? 0,
    streamFallbackOccurred: false,
  });
  input.updateSessionUiState(input.sessionId, current =>
    buildSingleTargetLoadingState({
      base: current,
      target: input.target,
      requestId,
      telemetryGroupId,
    })
  );
  /** 中文：仅在原文未变时沿用已生成的汇总，避免新原文关联旧上下文。 */
  const isSameRawText =
    (input.target === 'resume'
      ? input.currentContext.resume?.rawText
      : input.currentContext.jobDescription?.rawText
    )?.trim() === rawText;
  const nextDraftContext: InterviewContext = {
    resume:
      input.target === 'resume'
        ? {
            ...(input.currentContext.resume?.rawText?.trim() === rawText
              ? input.currentContext.resume
              : {}),
            rawText,
          }
        : input.currentContext.resume,
    jobDescription:
      input.target === 'job'
        ? {
            ...(input.currentContext.jobDescription?.rawText?.trim() === rawText
              ? input.currentContext.jobDescription
              : {}),
            rawText,
          }
        : input.currentContext.jobDescription,
    compactSummary: isSameRawText ? input.currentContext.compactSummary : '',
    promptContext: isSameRawText ? input.currentContext.promptContext : '',
  };
  if (!canCommit()) {
    return;
  }
  const draftPersisted = await input.persistContext(
    input.sessionId,
    nextDraftContext,
    undefined,
    canCommit
  );
  if (!canCommit()) {
    return;
  }
  if (!draftPersisted) {
    input.notifyPersistenceError?.();
    input.updateSessionUiState(input.sessionId, current =>
      buildSingleTargetErrorState({
        base: current,
        target: input.target,
        performance: buildPerformance(),
      })
    );
    return;
  }
  input.applyContextOverride(input.sessionId, nextDraftContext);

  type PreparedContextResult = {
    /** 已规范化的完整面试上下文。 */
    context: InterviewContext;
    /** 当前目标可直接展示的规范化结果。 */
    preview: ResumeInfo | JobDescriptionInfo;
  };

  const buildPreparedContext = (
    /** TaskSpec 已解释的简历或岗位结果。 */
    result: ResumeExtractionResult | JobDescriptionExtractionResult,
    /** 当前请求需要写入结果的遥测信息。 */
    metadata: {
      /** 最终 token 用量；没有可用快照时为空。 */
      tokenTelemetry: AiTokenTelemetrySnapshot;
      /** 当前请求的性能统计。 */
      performance: AiPerformanceMetrics;
    }
  ): PreparedContextResult => {
    const nextResume =
      input.target === 'resume'
        ? {
            ...input.normalizeResumeInfo(
              rawText,
              result as ResumeExtractionResult
            ),
            ...(metadata.tokenTelemetry
              ? { extractionTokenTelemetry: metadata.tokenTelemetry }
              : {}),
            extractionPerformance: metadata.performance,
            ...((result as ResumeExtractionResult).model
              ? { extractionModel: (result as ResumeExtractionResult).model }
              : {}),
          }
        : input.currentContext.resume;
    const nextJobDescription =
      input.target === 'job'
        ? {
            ...input.normalizeJobDescriptionInfo(
              rawText,
              result as JobDescriptionExtractionResult
            ),
            ...(metadata.tokenTelemetry
              ? { extractionTokenTelemetry: metadata.tokenTelemetry }
              : {}),
            extractionPerformance: metadata.performance,
            ...((result as JobDescriptionExtractionResult).model
              ? {
                  extractionModel: (result as JobDescriptionExtractionResult)
                    .model,
                }
              : {}),
          }
        : input.currentContext.jobDescription;
    const context: InterviewContext = {
      resume: nextResume,
      jobDescription: nextJobDescription,
      compactSummary: '',
      promptContext: buildPromptContext(nextResume, nextJobDescription),
    };

    return {
      context,
      preview:
        input.target === 'resume'
          ? (nextResume as ResumeInfo)
          : (nextJobDescription as JobDescriptionInfo),
    };
  };

  const resolveNextTitle = (
    /** 即将保存的完整面试上下文。 */
    context: InterviewContext
  ): string | null => {
    const targetSession = input.getSessionSnapshot(input.sessionId);
    const generatedTitle = buildAutoTitle(
      context.resume,
      context.jobDescription
    );
    return shouldApplyAutoTitle({
      currentTitle: targetSession?.title,
      previousContext: input.currentContext,
      nextTitle: generatedTitle,
    })
      ? generatedTitle
      : null;
  };

  const finalizePreparedContext = async (
    /** 已规范化、待写入会话的上下文结果。 */
    prepared: PreparedContextResult,
    /** 中文：当前 AI 终态对应的唯一业务交付对象，所有 AI 结果写入都经由它提交。 */
    delivery: AiTaskBusinessDelivery<
      ResumeExtractionResult | JobDescriptionExtractionResult
    >,
    /** 中文：公共 Outcome 失败但 TaskSpec 已恢复有效内容时按 partial 交付。 */
    recoveredPartial = false
  ): Promise<AiTaskUserFacingTerminalEvent> => {
    const event = await delivery.complete({
      ...(recoveredPartial
        ? { recoveredResultStatus: 'partial' as const }
        : {}),
      persist: () =>
        input.persistContext(
          input.sessionId,
          prepared.context,
          resolveNextTitle(prepared.context),
          canCommit,
          delivery.commitContext
        ),
    });
    if (event.persistence === 'succeeded') {
      // commit 成功后生命周期可能已经释放，不再用 canCommit 否定成功结果。
      input.applyContextOverride(input.sessionId, prepared.context);
    }
    return event;
  };

  const finalizeSuccess = async (
    /** 中文：当前 TaskSpec 已解释的有效结果。 */
    result: ResumeExtractionResult | JobDescriptionExtractionResult,
    /** 中文：当前终态唯一业务交付对象，提交成功后才允许更新持久化投影。 */
    delivery: AiTaskBusinessDelivery<
      ResumeExtractionResult | JobDescriptionExtractionResult
    >
  ) => {
    if (!canCommit()) {
      return;
    }
    const prepared = buildPreparedContext(result, {
      tokenTelemetry: readDeliveryTokenTelemetry(delivery),
      performance: buildPerformance(),
    });
    const event = await finalizePreparedContext(prepared, delivery);
    if (event.status === 'discarded') return;
    input.updateSessionUiState(input.sessionId, current =>
      event.status === 'persistence_failed'
        ? buildSingleTargetPersistenceFailedState({
            base: current,
            target: input.target,
            preview: prepared.preview,
            performance: buildPerformance(),
          })
        : buildSingleTargetSuccessState({
            base: current,
            target: input.target,
            preview: prepared.preview,
            performance: buildPerformance(),
          })
    );
  };

  const finalizeEmptyResult = async (
    /** 中文：TaskSpec 判定为空的唯一业务交付对象；公共层负责丢弃并发布无效结果终态。 */
    delivery: AiTaskBusinessDelivery<
      ResumeExtractionResult | JobDescriptionExtractionResult
    >
  ) => {
    if (!canCommit()) {
      return;
    }
    // 空结果属于任务结果契约错误，不再由提取业务直接发送旧的专用通知。
    const emptyResultFailureOverride = {
      /** 中文：保留稳定错误码，避免用户只能看到没有上下文的通用失败。 */
      error: {
        code: 'ai_empty_extraction_result',
        message: 'AI 返回了空的上下文提取结果',
      },
      /** 中文：错误发生在 TaskSpec 结果契约校验层，而不是 Provider 网络层。 */
      origin: 'task_contract' as const,
    };
    const event = await delivery.complete({
      failureOverride: emptyResultFailureOverride,
    });
    if (event.status === 'discarded') return;
    input.updateSessionUiState(input.sessionId, current =>
      buildSingleTargetEmptyResultState({
        base: current,
        target: input.target,
        performance: buildPerformance(),
      })
    );
  };

  const handleError = async (
    error: unknown,
    /** 已由统一 TaskSpec 解释的网络恢复结果。 */
    recoveredResult?: ResumeExtractionResult | JobDescriptionExtractionResult,
    /** 中文：当前失败/partial 终态唯一业务交付对象；无对象表示请求尚未形成可交付终态。 */
    delivery?: AiTaskBusinessDelivery<
      ResumeExtractionResult | JobDescriptionExtractionResult
    >
  ) => {
    // 停止或重试后迟到的终态不能覆盖当前请求的页面状态。
    if (input.isStopped?.(requestId)) {
      if (delivery) await delivery.discard();
      return;
    }
    // 中文：Delivery 存在表示公共层已把本次请求交给终态 Handler；不再读取公共注册表反推状态。
    const canHandleTerminal = delivery !== undefined;
    if (!canCommit() && !canHandleTerminal) {
      return;
    }
    const extractedInfo = recoveredResult ?? null;
    const parsedHasData = Boolean(
      extractedInfo && hasMeaningfulExtractionResult(extractedInfo)
    );
    // 只要 TaskSpec 已恢复可见内容，生命周期错误不能覆盖为普通失败状态。
    if (parsedHasData && extractedInfo) {
      const prepared = buildPreparedContext(extractedInfo, {
        tokenTelemetry: readDeliveryTokenTelemetry(delivery),
        performance: buildPerformance(),
      });
      if (delivery) {
        const event = await finalizePreparedContext(prepared, delivery, true);
        if (event.status === 'discarded') return;
        input.updateSessionUiState(input.sessionId, current =>
          event.status === 'persistence_failed'
            ? buildSingleTargetPersistenceFailedState({
                base: current,
                target: input.target,
                preview: prepared.preview,
                performance: buildPerformance(),
              })
            : buildSingleTargetNetworkErrorState({
                base: current,
                target: input.target,
                hasExtractedData: true,
                preview: prepared.preview,
                performance: buildPerformance(),
              })
        );
      } else {
        input.updateSessionUiState(input.sessionId, current =>
          buildSingleTargetNetworkErrorState({
            base: current,
            target: input.target,
            hasExtractedData: true,
            preview: prepared.preview,
            performance: buildPerformance(),
          })
        );
      }
      return;
    }
    // Check for user cancellation first - no notification needed
    if (isCancelledError(error)) {
      if (delivery) {
        await delivery.complete();
      }
      input.updateSessionUiState(input.sessionId, current =>
        buildSingleTargetCancelledState({
          base: current,
          target: input.target,
          telemetryGroupId: null,
          performance: buildPerformance(),
        })
      );
      return;
    }
    // Check for network error - show notification and consume the interpreted partial
    if (isNetworkError(error)) {
      if (delivery) {
        await delivery.complete();
      } else {
        input.reportFailure?.({
          taskType: terminalTaskType,
          requestId,
          sessionId: input.sessionId,
          target: input.target,
          error,
          fallbackOrigin: 'provider',
          requestContext: {
            taskType: terminalTaskType,
            scopeKey: requestScopeKey,
          },
        });
      }
      input.updateSessionUiState(input.sessionId, current =>
        buildSingleTargetNetworkErrorState({
          base: current,
          target: input.target,
          hasExtractedData: !!parsedHasData,
          preview: parsedHasData
            ? input.target === 'resume'
              ? input.normalizeResumeInfo(
                  rawText,
                  extractedInfo as ResumeExtractionResult
                )
              : input.normalizeJobDescriptionInfo(
                  rawText,
                  extractedInfo as JobDescriptionExtractionResult
                )
            : null,
          performance: buildPerformance(),
        })
      );
      return;
    }
    // For other errors, use existing behavior
    if (delivery) {
      await delivery.complete();
    } else {
      input.reportFailure?.({
        taskType: terminalTaskType,
        requestId,
        sessionId: input.sessionId,
        target: input.target,
        error,
        fallbackOrigin: 'provider',
        requestContext: {
          taskType: terminalTaskType,
          scopeKey: requestScopeKey,
        },
      });
    }
    input.updateSessionUiState(input.sessionId, current =>
      buildSingleTargetErrorState({
        base: current,
        target: input.target,
        performance: buildPerformance(),
      })
    );
  };
  if (input.target === 'resume') {
    try {
      input.startResumeStream?.({
        text: rawText,
        sessionId: input.sessionId,
        requestId,
        presentationTarget: 'resume',
        requestMeta: {
          scopeKey: requestScopeKey,
          groupId: telemetryGroupId,
          cancelPolicy: 'supersede',
        },
        onLifecycle: lifecycle => {
          requestLifecycle = lifecycle;
        },
        onStreamDeliveryStats: stats => {
          streamDeliveryStats = stats;
        },
        onDone: async (result, delivery) => {
          if (!canCommit()) {
            return;
          }
          const isEmpty = !hasMeaningfulExtractionResult(result);
          if (isEmpty) {
            await finalizeEmptyResult(delivery);
            return;
          }
          input.updateSessionUiState(input.sessionId, current => ({
            ...current,
            resumePreview: input.normalizeResumeInfo(rawText, result),
            resumeExtractionModel: result.model ?? null,
          }));
          await finalizeSuccess(result, delivery);
        },
        onError: async (_error, _partial, recoveredResult, delivery) => {
          await handleError(_error, recoveredResult, delivery);
        },
      });
    } catch (error) {
      void handleError(error);
    }
    return;
  }
  try {
    input.startJobStream?.({
      text: rawText,
      sessionId: input.sessionId,
      requestId,
      presentationTarget: 'job',
      requestMeta: {
        scopeKey: requestScopeKey,
        groupId: telemetryGroupId,
        cancelPolicy: 'supersede',
      },
      onLifecycle: lifecycle => {
        requestLifecycle = lifecycle;
      },
      onStreamDeliveryStats: stats => {
        streamDeliveryStats = stats;
      },
      onDone: async (result, delivery) => {
        if (!canCommit()) {
          return;
        }
        const isEmpty = !hasMeaningfulExtractionResult(result);
        if (isEmpty) {
          await finalizeEmptyResult(delivery);
          return;
        }
        input.updateSessionUiState(input.sessionId, current => ({
          ...current,
          jobPreview: input.normalizeJobDescriptionInfo(rawText, result),
          jobExtractionModel: result.model ?? null,
        }));
        await finalizeSuccess(result, delivery);
      },
      onError: async (_error, _partial, recoveredResult, delivery) => {
        await handleError(_error, recoveredResult, delivery);
      },
    });
  } catch (error) {
    void handleError(error);
  }
};
