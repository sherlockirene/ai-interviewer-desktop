// 执行 Provider transport 请求，并把原始文本增量交给统一任务流。
import { AiService } from 'lib/ai/AiService';
import { resolveAiRequestOutcome } from 'lib/ai/aiTaskFailure';
import type {
  AiProviderCompletion,
  AiProviderTransportResult,
  AiRawResultDelta,
  AiRequestCancelReason,
  AiRequestEnvelope,
  AiRequestReasoning,
  AiSamplingOptions,
  AiGenerationIntent,
  AiGenerationIntentResolutionMetadata,
  AiRequestTimingPolicy,
  AiTaskExecutionMode,
  AiTaskStreamEvent,
  AiTaskType,
  AiTokenTelemetry,
  AiUsage,
} from 'lib/ai/types';
import type { AiCapabilityUsageObserver } from 'shared/ai/capabilityUsage';
import type { AiTokenTelemetryUpdate } from './aiTokenTelemetryStore';

import { preloadLogger } from '../../logger';
import type { ActiveRequestContext } from './aiRequestContext';
import type {
  AiTaskExecutionRoute,
  AiTaskProviderBinding,
} from './aiTaskExecutionRoute';
import {
  MULTI_CHUNK_TRIGGER,
  type StreamObservationSnapshot,
  type StreamProbeTimelineEntry,
  buildDebugPayload,
  buildStreamProbeDebugPayload,
  isDevMode,
  resolveRequestCancelReason,
  shouldLogStreamProbe,
  writeStreamDebugFile,
  writeStreamProbeDebugFile,
} from './aiTaskProviderCallDebug';
import { logPipelinePhase } from './aiTaskSelection';

export type AiTaskExecutionOptions =
  | {
      /** 中文：明确要求 Provider 使用等待协议；不会因为回调存在而切换流式。 */
      mode: Extract<AiTaskExecutionMode, 'wait'>;
      /** 中文：等待模式不接收原始流事件，禁止用回调改变 transport。 */
      onStreamEvent?: never;
      /** 中文：等待模式也可观察本次请求的公共 Token 更新。 */
      onTokenTelemetryChange?: (update: AiTokenTelemetryUpdate) => void;
      /** 中文：等待模式也可观察能力无关的公共用量事件。 */
      onCapabilityUsageEvent?: AiCapabilityUsageObserver;
      /** 中文：请求开始时冻结的公共生命周期计时策略。 */
      timingPolicy?: AiRequestTimingPolicy;
    }
  | {
      /** 中文：明确要求 Provider 使用流式协议；事件只携带原始文本和生命周期。 */
      mode: Extract<AiTaskExecutionMode, 'stream'>;
      /** 中文：接收统一任务的原始文本、fallback 和错误生命周期事件。 */
      onStreamEvent: (event: AiTaskStreamEvent) => void;
      /** 中文：流式模式观察本次请求的公共 Token 更新。 */
      onTokenTelemetryChange?: (update: AiTokenTelemetryUpdate) => void;
      /** 中文：流式模式也可观察能力无关的公共用量事件。 */
      onCapabilityUsageEvent?: AiCapabilityUsageObserver;
      /** 中文：请求开始时冻结的公共生命周期计时策略。 */
      timingPolicy?: AiRequestTimingPolicy;
    };

export type AiTaskProviderCallInput = {
  /** 当前请求的唯一运行键，用于关联 telemetry、Debug 和 Provider trace。 */
  requestKey: string;
  /** 当前请求的取消和并发隔离作用域。 */
  scopeKey?: string;
  /** 当前请求的业务聚合分组。 */
  groupId?: string;
  /** 当前请求的稳定任务类型。 */
  taskType?: AiTaskType;
  /** 当前任务的用户问题。 */
  question: string;
  /** 已完成组装的统一请求信封。 */
  envelope: AiRequestEnvelope;
  /** 当前请求的 token telemetry。 */
  tokenTelemetry: AiTokenTelemetry;
  /** 中文：Provider、模型和计费模式选择的纯数据 Route。 */
  selection: AiTaskExecutionRoute;
  /** 中文：选择阶段冻结的 Provider 运行时绑定；执行时不得重新查 Registry。 */
  providerBinding: AiTaskProviderBinding;
  /** Provider 的运行时配置。 */
  runtimeProviderConfig: AiTaskExecutionRoute['runtimeProviderConfig'];
  /** 供 debug 和 Provider 选择使用的请求地址。 */
  requestUrl: string;
  /** 本次请求实际使用的模型。 */
  requestModel: string;
  /** Provider 级 reasoning 参数。 */
  reasoning?: AiRequestReasoning;
  /** 中文：本次请求的通用采样意图。 */
  sampling?: AiSamplingOptions;
  /** 中文：统一执行核心在计费前冻结的有效生成意图。 */
  resolvedGenerationIntent?: AiGenerationIntent;
  /** 中文：有效生成意图的省略与告警诊断。 */
  generationIntentDiagnostics?: AiGenerationIntentResolutionMetadata;
  /** server 计费上下文；BYOK 时为空。 */
  reserveContext: { usageIntentId: string; traceId: string } | null;
  /** 当前请求的取消控制器。 */
  activeController: AbortController | null;
  /** 中文：公共 Operation 产生的取消/超时信号；优先于旧控制器字段。 */
  signal?: AbortSignal;
  /** 中文：收到有效原始文本或 reasoning 活动时通知公共生命周期。 */
  onProviderActivity?: () => void;
  /** 当前请求的控制面上下文。 */
  activeRequestContext: ActiveRequestContext | null;
  /** 请求管理器记录的取消来源；用于错误和传输 Debug 收口。 */
  requestCancelReason?: AiRequestCancelReason;
  /** 动态读取请求管理器的取消来源，覆盖调用开始时尚未发生的取消。 */
  getRequestCancelReason?: () => AiRequestCancelReason | undefined;
  /** transport 流式展示和生命周期事件配置。 */
  executionOptions: AiTaskExecutionOptions;
};

/** Provider transport 调用结果；不包含任务业务字段。 */
export type AiTaskProviderCallResult = {
  /** 供应商返回的完整原始文本，任务层在 Renderer 侧解析。 */
  rawText: string;
  /** 供应商返回的 reasoning 内容。 */
  reasoning?: string;
  /** 供应商标识，用于 telemetry 和 debug。 */
  provider?: {
    /** Provider 稳定标识。 */
    id: string;
    /** Provider 展示名称。 */
    displayName: string;
  };
  /** Provider 实际使用的模型。 */
  model?: string;
  /** Provider 原生请求标识。 */
  providerRequestId?: string;
  /** Provider transport 的统一完成状态。 */
  completion?: AiProviderCompletion;
  /** Provider transport 内部流式诊断。 */
  _streamDebug?: unknown;
  /** Provider 返回的原始用量。 */
  usage?: AiUsage;
};

/**
 * 中文注释：统一封装 provider 调用与流式事件转发。
 */
export const executeAiTaskProviderCall = async (
  input: AiTaskProviderCallInput
): Promise<AiTaskProviderCallResult> => {
  preloadLogger.info('[ai] generate answer start', {
    providerId: input.selection.providerId,
    runtimeProvider: input.selection.runtimeProvider,
    source: input.selection.source,
    model: input.requestModel,
    apiUrl: input.requestUrl,
    usageIntentId: input.reserveContext?.usageIntentId ?? null,
    traceId: input.reserveContext?.traceId ?? null,
  });
  logPipelinePhase('provider_call_start', {
    providerId: input.selection.providerId,
    runtimeProvider: input.selection.runtimeProvider,
    usageIntentId: input.reserveContext?.usageIntentId ?? null,
  });

  const signalProvider = () => input.signal ?? input.activeController?.signal;
  const providerBinding = input.providerBinding;
  const provider = providerBinding.createRuntimeProvider(
    input.runtimeProviderConfig,
    signalProvider
  );
  const service = new AiService(provider, {
    logger: preloadLogger,
    streamFallbackPolicy: providerBinding.streamFallbackPolicy,
  });
  const streamProbeTimeline: StreamProbeTimelineEntry[] = [];
  const streamSnapshot: StreamObservationSnapshot = {
    accumulatedContent: '',
    reasoning: '',
    completed: false,
    startedAt: new Date().toISOString(),
  };

  const streamHooks = {
    // Probe logs are sampled and only active for the explicit multi-chunk test prompt.
    // They intentionally record lengths and timing only, never generated text.
    ...(() => {
      const probeEnabled =
        isDevMode() && input.question.includes(MULTI_CHUNK_TRIGGER);
      const startedAt = Date.now();
      let textIndex = 0;
      return {
        logText: (delta: AiRawResultDelta) => {
          if (!probeEnabled) {
            return;
          }
          textIndex += 1;
          if (!shouldLogStreamProbe(textIndex)) {
            return;
          }
          streamProbeTimeline.push({
            boundary: 'preload.text_delta',
            providerId: input.selection.providerId,
            runtimeProvider: input.selection.runtimeProvider,
            index: textIndex,
            elapsedMs: Date.now() - startedAt,
            textLength: delta.text.length,
            reasoningLength: delta.reasoning?.length ?? 0,
          });
        },
      };
    })(),
    onTextDelta: (delta: AiRawResultDelta) => {
      if (streamSnapshot) {
        streamSnapshot.accumulatedContent += delta.text;
        if (delta.text.length > 0) {
          streamSnapshot.lastContentAt = new Date().toISOString();
        }
        if (delta.reasoning) {
          streamSnapshot.reasoning = delta.reasoning.startsWith(
            streamSnapshot.reasoning
          )
            ? delta.reasoning
            : streamSnapshot.reasoning + delta.reasoning;
        }
      }
      streamHooks.logText(delta);
      if (delta.text.length > 0 || Boolean(delta.reasoning)) {
        input.onProviderActivity?.();
      }
      input.executionOptions.onStreamEvent?.({
        type: 'text-delta',
        delta,
      });
    },
    onFallback: (fallback: { reason: 'stream_failed'; message?: string }) => {
      input.executionOptions.onStreamEvent?.({
        type: 'fallback',
        fallback,
      });
    },
  };
  const providerOptions = input.activeRequestContext
    ? {
        egressAuth: {
          headers: input.activeRequestContext.egressProviderHeaders,
          query: input.activeRequestContext.egressProviderQuery,
        },
        reasoning: input.reasoning,
        sampling: input.sampling,
        resolvedGenerationIntent: input.resolvedGenerationIntent,
        generationIntentDiagnostics: input.generationIntentDiagnostics,
      }
    : {
        reasoning: input.reasoning,
        sampling: input.sampling,
        resolvedGenerationIntent: input.resolvedGenerationIntent,
        generationIntentDiagnostics: input.generationIntentDiagnostics,
      };
  let preparedResult: AiProviderTransportResult;
  try {
    preparedResult = await service.executeTaskWithEnvelope(
      input.envelope,
      input.executionOptions.mode === 'stream' ? streamHooks : undefined,
      providerOptions
    );
    if (streamSnapshot) {
      streamSnapshot.completed = true;
      streamSnapshot.endedAt = new Date().toISOString();
    }

    // Write debug payload on success (dev mode only; no-op in production)
    writeStreamDebugFile(
      buildDebugPayload({
        request: input,
        result: preparedResult as unknown as Record<string, unknown>,
        streamSnapshot,
      })
    );
    const probePayload = buildStreamProbeDebugPayload({
      request: input,
      result: preparedResult as unknown as Record<string, unknown>,
      streamProbeTimeline,
    });
    if (probePayload) {
      writeStreamProbeDebugFile(probePayload);
    }
  } catch (error) {
    streamSnapshot.endedAt = new Date().toISOString();
    const requestOutcome = resolveAiRequestOutcome(
      error,
      resolveRequestCancelReason(input)
    );
    if (error instanceof Error && error.name === 'AbortError') {
      streamSnapshot.abortedAt = streamSnapshot.endedAt;
    } else if (
      requestOutcome === 'timeout' ||
      requestOutcome === 'cancelled' ||
      requestOutcome === 'superseded'
    ) {
      streamSnapshot.abortedAt = streamSnapshot.endedAt;
    }
    // Write debug payload on failure before error mapping destroys streamDebug
    writeStreamDebugFile(
      buildDebugPayload({
        request: input,
        error,
        streamSnapshot,
      })
    );
    const probePayload = buildStreamProbeDebugPayload({
      request: input,
      error,
      streamProbeTimeline,
    });
    if (probePayload) {
      writeStreamProbeDebugFile(probePayload);
    }
    throw error;
  }

  preloadLogger.info('[ai] generate answer complete', {
    providerId: input.selection.providerId,
    runtimeProvider: input.selection.runtimeProvider,
    source: input.selection.source,
    model: input.requestModel,
    usageIntentId: input.reserveContext?.usageIntentId ?? null,
    traceId: input.reserveContext?.traceId ?? null,
  });
  logPipelinePhase('provider_call_complete', {
    providerId: input.selection.providerId,
    runtimeProvider: input.selection.runtimeProvider,
    usageIntentId: input.reserveContext?.usageIntentId ?? null,
  });

  preloadLogger.info('[ai.providerCall] returning result', {
    model: preparedResult.model,
    hasUsage: !!preparedResult.usage,
  });

  return {
    rawText: preparedResult.rawText,
    ...(preparedResult.reasoning
      ? { reasoning: preparedResult.reasoning }
      : {}),
    ...(preparedResult.provider ? { provider: preparedResult.provider } : {}),
    model: preparedResult.model,
    providerRequestId: preparedResult.providerRequestId,
    completion: preparedResult.completion,
    _streamDebug: preparedResult._streamDebug,
    usage: preparedResult.usage,
  };
};
