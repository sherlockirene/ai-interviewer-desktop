/**
 * 中文：Provider transport 的 Debug 序列化边界；生产环境只保留空操作。
 */
import { ipcRenderer } from 'electron';
import type { AiGenerationIntentDiagnostics } from 'lib/ai/aiGenerationIntent';
import { resolveAiRequestOutcome } from 'lib/ai/aiTaskFailure';
import type {
  AiRequestCancelReason,
  AiRequestOutcome,
  AiRequestResourcePolicy,
  AiTaskType,
  AiTimeoutPhase,
} from 'lib/ai/types';
import type { AiStructuredOutputLevel } from 'shared/providers/types';
import type { AiTaskProviderCallInput } from './aiTaskProviderCall';

export const isDevMode = (): boolean => {
  try {
    return process.env.NODE_ENV === 'development';
  } catch {
    return false;
  }
};
export const MULTI_CHUNK_TRIGGER = '[使用多chunk]';

export const shouldLogStreamProbe = (index: number): boolean =>
  index <= 5 || index % 25 === 0;

export type StreamProbeTimelineEntry = {
  /** 诊断事件边界。 */
  boundary: string;
  /** 业务 Provider 标识。 */
  providerId?: string;
  /** 实际运行 Provider 标识。 */
  runtimeProvider?: string;
  /** 当前模型。 */
  model?: string;
  /** 诊断事件序号。 */
  index: number;
  /** 相对请求开始的耗时。 */
  elapsedMs: number;
  /** 当前文本增量长度。 */
  deltaLength?: number;
  /** 当前累计文本长度。 */
  textLength?: number;
  /** 当前协议 chunk 长度。 */
  chunkLength?: number;
  /** 当前累计协议内容长度。 */
  accumulatedLength?: number;
  /** 当前累计解释文本长度。 */
  explanationLength?: number;
  /** 当前累计 reasoning 长度。 */
  reasoningLength?: number;
  /** 是否收到 Provider 用量。 */
  hasUsage?: boolean;
};

const MAX_STREAM_PROBE_TIMELINE_ENTRIES = 120;

export const writeStreamDebugFile = (data: unknown): void => {
  if (!isDevMode()) {
    return;
  }
  try {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const filename = `answer-stream-${timestamp}.json`;
    ipcRenderer.invoke('ai:writeDebugFile', filename, data).catch(() => {
      // fire-and-forget: never let debug writing throw
    });
  } catch {
    // never throw from debug code
  }
};

export const writeStreamProbeDebugFile = (data: unknown): void => {
  if (!isDevMode()) {
    return;
  }
  try {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const filename = `answer-stream-probe-${timestamp}.json`;
    ipcRenderer.invoke('ai:writeDebugFile', filename, data).catch(() => {
      // fire-and-forget: never let debug writing throw
    });
  } catch {
    // never throw from debug code
  }
};

/** answer-stream debug 文件的安全载荷。 */
export interface StreamDebugPayload {
  /** 传输层诊断类型；不代表最终业务结果 Debug。 */
  diagnosticType: 'transport_trace';
  /** 调试结果状态。 */
  status: 'success' | 'error';
  /** 调试记录时间。 */
  timestamp: string;
  /** Provider transport 实际开始时间。 */
  startedAt?: string;
  /** Provider transport 完成或失败时间。 */
  endedAt?: string;
  /** Provider transport 被取消或超时中止的时间。 */
  abortedAt?: string;
  /** 最后一次收到文本增量的时间。 */
  lastContentAt?: string;
  /** 原始文本或已收到部分文本的字符长度。 */
  rawTextLength?: number;
  /** 请求最终生命周期结果。 */
  requestOutcome: AiRequestOutcome;
  /** 请求中止来源。 */
  cancelReason?: AiRequestCancelReason;
  /** 公共超时发生的阶段。 */
  timeoutPhase?: AiTimeoutPhase;
  /** 本次请求配置的超时时间，单位为毫秒。 */
  timeoutMs?: number;
  /** 本次请求实际经过的时间，单位为毫秒。 */
  elapsedMs?: number;
  /** Provider 实际采用的结构化输出能力等级。 */
  structuredOutputMode?: AiStructuredOutputLevel;
  /** 业务 Provider 标识。 */
  providerId: string;
  /** 当前请求的唯一运行键。 */
  requestKey: string;
  /** 当前请求的取消和并发隔离作用域。 */
  scopeKey?: string;
  /** 当前请求的业务聚合分组。 */
  groupId?: string;
  /** 当前请求的稳定任务类型。 */
  taskType?: AiTaskType;
  /** 当前请求采用的 Provider 来源。 */
  providerSource: 'byok' | 'server';
  /** 实际运行 Provider 标识。 */
  runtimeProvider: string;
  /** 当前模型。 */
  model: string;
  /** 请求 endpoint。 */
  endpoint: string;
  /** 脱敏后的任务问题摘要。 */
  question: string;
  /** Provider 返回的原始文本。 */
  rawText?: string;
  /** Provider 用量。 */
  usage?: unknown;
  /** Provider 返回的请求标识，用于关联服务端日志。 */
  providerRequestId?: string;
  errorName?: string;
  errorMessage?: string;
  errorStack?: string;
  // 仅记录 streamDebug 中的安全摘要，不记录原始 SSE 事件。
  /** Provider 原始请求摘要。 */
  rawRequest?: unknown;
  /** 当前累计文本。 */
  accumulatedContent?: string;
  /** 当前累计 reasoning。 */
  reasoning?: string;
  /** 流式 token 用量。 */
  streamTokenUsage?: {
    /** 流式输入 token 数。 */
    input?: number;
    /** 流式输出 token 数。 */
    output?: number;
  };
  /** Provider transport 的统一完成状态。 */
  providerCompletion?: ProviderCompletionDiagnostics;
  /** 跨边界实际交给 Provider 层的最终资源策略。 */
  resourcePolicy?: AiRequestResourcePolicy;
  /** 中文：通用生成意图与实际协议参数的安全摘要。 */
  generationIntent?: AiGenerationIntentDiagnostics;
}

/** Provider 调用尚未返回最终结果时，由 Preload 临时维护的流观察快照。 */
export type StreamObservationSnapshot = {
  /** 已经收到的 Provider 文本增量。 */
  accumulatedContent: string;
  /** 已经收到的 reasoning；兼容累计值和增量值两种 Provider 语义。 */
  reasoning: string;
  /** Provider 是否已经从调用 Promise 正常返回。 */
  completed: boolean;
  /** Provider transport 实际开始时间。 */
  startedAt: string;
  /** Provider transport 完成或失败时间。 */
  endedAt?: string;
  /** Provider transport 被取消或超时中止的时间。 */
  abortedAt?: string;
  /** 最后一次收到文本增量的时间。 */
  lastContentAt?: string;
};

/** 可安全写入 answer-stream debug 的供应商完成诊断。 */
type ProviderCompletionDiagnostics = {
  /** 统一后的 Provider 传输状态。 */
  state: 'completed' | 'truncated' | 'aborted' | 'unknown';
  /** 供应商原始结束原因。 */
  finishReason?: string;
};

/** answer-stream-probe debug 文件的安全载荷。 */
export interface StreamProbeDebugPayload {
  /** 传输探针诊断类型；不代表最终业务结果 Debug。 */
  diagnosticType: 'transport_probe';
  /** 调试结果状态。 */
  status: 'success' | 'error';
  /** 调试记录时间。 */
  timestamp: string;
  /** 业务 Provider 标识。 */
  providerId: string;
  /** 当前请求的唯一运行键。 */
  requestKey: string;
  /** 当前请求的取消和并发隔离作用域。 */
  scopeKey?: string;
  /** 当前请求的业务聚合分组。 */
  groupId?: string;
  /** 当前请求的稳定任务类型。 */
  taskType?: AiTaskType;
  /** 当前请求采用的 Provider 来源。 */
  providerSource: 'byok' | 'server';
  /** 实际运行 Provider 标识。 */
  runtimeProvider: string;
  /** 当前模型。 */
  model: string;
  /** 请求 endpoint。 */
  endpoint: string;
  /** 脱敏后的任务问题摘要。 */
  question: string;
  /** Provider 错误名称。 */
  errorName?: string;
  /** Provider 错误消息。 */
  errorMessage?: string;
  /** 流探针时间线。 */
  streamProbeTimeline: StreamProbeTimelineEntry[];
}

const readFiniteNumber = (
  source: Record<string, unknown>,
  key: string
): number | undefined => {
  const value = source[key];
  return typeof value === 'number' && Number.isFinite(value)
    ? value
    : undefined;
};

const isAiRequestOutcome = (
  /** 待判断的请求最终生命周期结果。 */
  value: unknown
): value is AiRequestOutcome =>
  value === 'completed' ||
  value === 'timeout' ||
  value === 'cancelled' ||
  value === 'superseded' ||
  value === 'provider_transport' ||
  value === 'task_schema' ||
  value === 'task_interpret';

const isAiRequestCancelReason = (
  /** 待判断的请求取消来源。 */
  value: unknown
): value is AiRequestCancelReason =>
  value === 'user_interrupt' || value === 'timeout' || value === 'superseded';

const isAiTimeoutPhase = (
  /** 待判断的公共超时阶段。 */
  value: unknown
): value is AiTimeoutPhase =>
  value === 'total' ||
  value === 'first_token' ||
  value === 'idle' ||
  value === 'hard_deadline';

const isStructuredOutputMode = (
  /** 待判断的 Provider 结构化输出能力等级。 */
  value: unknown
): value is AiStructuredOutputLevel =>
  value === 'json_schema' || value === 'json_object' || value === 'prompt_only';

export const resolveRequestCancelReason = (
  /** 当前 Provider 调用的请求上下文。 */
  request: AiTaskProviderCallInput
): AiRequestCancelReason | undefined =>
  request.getRequestCancelReason?.() ??
  request.requestCancelReason ??
  request.activeRequestContext?.cancelReason;

const sanitizeProviderCompletion = (
  /** Provider 结果或错误中尚未信任的完成状态。 */
  value: unknown
): ProviderCompletionDiagnostics | undefined => {
  if (!value || typeof value !== 'object') return undefined;
  const source = value as Record<string, unknown>;
  if (
    source.state !== 'completed' &&
    source.state !== 'truncated' &&
    source.state !== 'aborted' &&
    source.state !== 'unknown'
  ) {
    return undefined;
  }
  const completion: ProviderCompletionDiagnostics = {
    state: source.state,
  };
  if (typeof source.finishReason === 'string') {
    completion.finishReason = source.finishReason;
  }
  return completion;
};

const sanitizeStreamProbeTimeline = (
  entries: unknown
): StreamProbeTimelineEntry[] => {
  if (!Array.isArray(entries)) {
    return [];
  }
  return entries
    .flatMap(entry => {
      if (!entry || typeof entry !== 'object') {
        return [];
      }
      const source = entry as Record<string, unknown>;
      if (
        typeof source.boundary !== 'string' ||
        readFiniteNumber(source, 'index') === undefined ||
        readFiniteNumber(source, 'elapsedMs') === undefined
      ) {
        return [];
      }
      const sanitized: StreamProbeTimelineEntry = {
        boundary: source.boundary,
        index: readFiniteNumber(source, 'index') ?? 0,
        elapsedMs: readFiniteNumber(source, 'elapsedMs') ?? 0,
      };
      for (const key of ['providerId', 'runtimeProvider', 'model'] as const) {
        if (typeof source[key] === 'string') {
          sanitized[key] = source[key];
        }
      }
      for (const key of [
        'deltaLength',
        'textLength',
        'chunkLength',
        'accumulatedLength',
        'explanationLength',
        'reasoningLength',
      ] as const) {
        const value = readFiniteNumber(source, key);
        if (value !== undefined) {
          sanitized[key] = value;
        }
      }
      if (typeof source.hasUsage === 'boolean') {
        sanitized.hasUsage = source.hasUsage;
      }
      return [sanitized];
    })
    .slice(0, MAX_STREAM_PROBE_TIMELINE_ENTRIES);
};

const appendStreamProbeTimeline = (
  target: { streamProbeTimeline?: StreamProbeTimelineEntry[] },
  entries: unknown
): void => {
  const sanitized = sanitizeStreamProbeTimeline(entries);
  if (sanitized.length === 0) {
    return;
  }
  target.streamProbeTimeline = [
    ...(target.streamProbeTimeline ?? []),
    ...sanitized,
  ].slice(0, MAX_STREAM_PROBE_TIMELINE_ENTRIES);
};

const isCapabilitySource = (
  value: unknown
): value is AiGenerationIntentDiagnostics['capabilitySource'] =>
  value === 'provider_metadata' ||
  value === 'manifest' ||
  value === 'adapter_rule' ||
  value === 'unknown';

const sanitizeGenerationIntentDiagnostics = (
  /** 中文：Provider 传回的未信任生成参数诊断。 */
  value: unknown
): AiGenerationIntentDiagnostics | undefined => {
  if (!value || typeof value !== 'object') {
    return undefined;
  }
  const source = value as Record<string, unknown>;
  if (
    !isCapabilitySource(source.capabilitySource) ||
    !source.requested ||
    typeof source.requested !== 'object' ||
    !source.applied ||
    typeof source.applied !== 'object' ||
    !Array.isArray(source.omitted) ||
    !source.omitted.every(item => typeof item === 'string') ||
    !Array.isArray(source.warnings) ||
    !source.warnings.every(item => typeof item === 'string')
  ) {
    return undefined;
  }
  return {
    capabilitySource: source.capabilitySource,
    requested: source.requested as Record<string, unknown>,
    applied: source.applied as Record<string, unknown>,
    omitted: source.omitted as string[],
    warnings: source.warnings as string[],
  };
};

export const buildDebugPayload = (input: {
  request: AiTaskProviderCallInput;
  result?: Record<string, unknown>;
  error?: unknown;
  /** Provider 调用尚未返回时由 Preload 观察到的安全流快照。 */
  streamSnapshot?: StreamObservationSnapshot;
}): StreamDebugPayload => {
  const requestCancelReason = resolveRequestCancelReason(input.request);
  const payload: StreamDebugPayload = {
    diagnosticType: 'transport_trace',
    status: input.error ? 'error' : 'success',
    timestamp: new Date().toISOString(),
    requestOutcome: input.error
      ? resolveAiRequestOutcome(input.error, requestCancelReason)
      : 'completed',
    providerId: input.request.selection.providerId,
    requestKey: input.request.requestKey,
    ...(input.request.scopeKey ? { scopeKey: input.request.scopeKey } : {}),
    ...(input.request.groupId ? { groupId: input.request.groupId } : {}),
    ...(input.request.taskType ? { taskType: input.request.taskType } : {}),
    providerSource: input.request.selection.source,
    runtimeProvider: input.request.selection.runtimeProvider,
    model: input.request.requestModel,
    endpoint: input.request.requestUrl,
    question: input.request.question,
    ...(input.error && requestCancelReason
      ? { cancelReason: requestCancelReason }
      : {}),
    ...(input.request.envelope.resourcePolicy
      ? { resourcePolicy: { ...input.request.envelope.resourcePolicy } }
      : {}),
  };

  const extractStreamInfo = (sd: unknown) => {
    if (!sd || typeof sd !== 'object') return;
    const s = sd as Record<string, unknown>;
    if (isAiRequestOutcome(s.requestOutcome)) {
      payload.requestOutcome = s.requestOutcome;
    }
    if (isAiRequestCancelReason(s.cancelReason)) {
      payload.cancelReason = s.cancelReason;
    }
    if (isAiTimeoutPhase(s.timeoutPhase)) {
      payload.timeoutPhase = s.timeoutPhase;
    }
    const timeoutMs = readFiniteNumber(s, 'timeoutMs');
    if (timeoutMs !== undefined) payload.timeoutMs = timeoutMs;
    const elapsedMs = readFiniteNumber(s, 'elapsedMs');
    if (elapsedMs !== undefined) payload.elapsedMs = elapsedMs;
    if (isStructuredOutputMode(s.structuredOutputMode)) {
      payload.structuredOutputMode = s.structuredOutputMode;
    }
    if (s.rawRequest !== undefined) payload.rawRequest = s.rawRequest;
    if (typeof s.providerRequestId === 'string') {
      payload.providerRequestId = s.providerRequestId;
    }
    if (typeof s.accumulatedContent === 'string')
      payload.accumulatedContent = s.accumulatedContent;
    if (typeof s.reasoning === 'string' && s.reasoning.length > 0)
      payload.reasoning = s.reasoning;
    if (s.tokenUsage)
      payload.streamTokenUsage =
        s.tokenUsage as StreamDebugPayload['streamTokenUsage'];
    const generationIntent = sanitizeGenerationIntentDiagnostics(
      s.generationIntent
    );
    if (generationIntent) {
      payload.generationIntent = generationIntent;
    }
  };

  if (input.result) {
    if (typeof input.result.rawText === 'string') {
      payload.rawText = input.result.rawText;
    }
    payload.usage = input.result.usage;
    if (typeof input.result.model === 'string') {
      payload.model = input.result.model;
    }
    if (typeof input.result.providerRequestId === 'string') {
      payload.providerRequestId = input.result.providerRequestId;
    }
    const completion = sanitizeProviderCompletion(input.result.completion);
    if (completion) payload.providerCompletion = completion;
    extractStreamInfo(input.result._streamDebug);
  }

  if (input.error) {
    if (typeof input.error === 'object' && input.error !== null) {
      const source = input.error as Record<string, unknown>;
      if (isAiRequestCancelReason(source.cancelReason)) {
        payload.cancelReason = source.cancelReason;
      }
      if (isAiTimeoutPhase(source.timeoutPhase)) {
        payload.timeoutPhase = source.timeoutPhase;
      }
      const timeoutMs = readFiniteNumber(source, 'timeoutMs');
      if (timeoutMs !== undefined) payload.timeoutMs = timeoutMs;
      const elapsedMs = readFiniteNumber(source, 'elapsedMs');
      if (elapsedMs !== undefined) payload.elapsedMs = elapsedMs;
    }
    if (input.error instanceof Error) {
      payload.errorName = input.error.name;
      payload.errorMessage = input.error.message;
      payload.errorStack = input.error.stack;
    } else {
      payload.errorMessage = String(input.error);
    }
    if (typeof input.error === 'object') {
      const errorRecord = input.error as Record<string, unknown>;
      const completion = sanitizeProviderCompletion(
        errorRecord.providerCompletion
      );
      if (completion) payload.providerCompletion = completion;
      extractStreamInfo(errorRecord.streamDebug);
    }
  }

  if (input.streamSnapshot) {
    payload.startedAt = input.streamSnapshot.startedAt;
    if (input.streamSnapshot.endedAt) {
      payload.endedAt = input.streamSnapshot.endedAt;
    }
    if (input.streamSnapshot.abortedAt) {
      payload.abortedAt = input.streamSnapshot.abortedAt;
    }
    if (input.streamSnapshot.lastContentAt) {
      payload.lastContentAt = input.streamSnapshot.lastContentAt;
    }
    if (
      payload.accumulatedContent === undefined &&
      input.streamSnapshot.accumulatedContent
    ) {
      payload.accumulatedContent = input.streamSnapshot.accumulatedContent;
    }
    if (payload.reasoning === undefined && input.streamSnapshot.reasoning) {
      payload.reasoning = input.streamSnapshot.reasoning;
    }
    if (payload.providerCompletion === undefined) {
      const abortedOutcome =
        payload.requestOutcome === 'cancelled' ||
        payload.requestOutcome === 'timeout' ||
        payload.requestOutcome === 'superseded' ||
        (input.error instanceof Error && input.error.name === 'AbortError');
      payload.providerCompletion = input.error
        ? { state: abortedOutcome ? 'aborted' : 'unknown' }
        : { state: 'completed' };
    }
    const contentLength =
      payload.rawText?.length ??
      payload.accumulatedContent?.length ??
      input.streamSnapshot.accumulatedContent.length;
    payload.rawTextLength = contentLength;
    if (payload.elapsedMs === undefined && input.streamSnapshot.endedAt) {
      const startedAtMs = Date.parse(input.streamSnapshot.startedAt);
      const endedAtMs = Date.parse(input.streamSnapshot.endedAt);
      if (Number.isFinite(startedAtMs) && Number.isFinite(endedAtMs)) {
        payload.elapsedMs = Math.max(0, endedAtMs - startedAtMs);
      }
    }
  }

  return payload;
};

export const buildStreamProbeDebugPayload = (input: {
  request: AiTaskProviderCallInput;
  result?: Record<string, unknown>;
  error?: unknown;
  streamProbeTimeline?: StreamProbeTimelineEntry[];
}): StreamProbeDebugPayload | null => {
  const timelineTarget: { streamProbeTimeline?: StreamProbeTimelineEntry[] } =
    {};
  const extractTimeline = (sd: unknown) => {
    if (!sd || typeof sd !== 'object') return;
    appendStreamProbeTimeline(
      timelineTarget,
      (sd as Record<string, unknown>).streamProbeTimeline
    );
  };

  if (input.result) {
    extractTimeline(input.result._streamDebug);
  }
  if (input.error && typeof input.error === 'object') {
    extractTimeline((input.error as Record<string, unknown>).streamDebug);
  }
  appendStreamProbeTimeline(timelineTarget, input.streamProbeTimeline);

  if (!timelineTarget.streamProbeTimeline?.length) {
    return null;
  }

  const payload: StreamProbeDebugPayload = {
    diagnosticType: 'transport_probe',
    status: input.error ? 'error' : 'success',
    timestamp: new Date().toISOString(),
    providerId: input.request.selection.providerId,
    requestKey: input.request.requestKey,
    ...(input.request.scopeKey ? { scopeKey: input.request.scopeKey } : {}),
    ...(input.request.groupId ? { groupId: input.request.groupId } : {}),
    ...(input.request.taskType ? { taskType: input.request.taskType } : {}),
    providerSource: input.request.selection.source,
    runtimeProvider: input.request.selection.runtimeProvider,
    model: input.request.requestModel,
    endpoint: input.request.requestUrl,
    question: input.request.question,
    streamProbeTimeline: timelineTarget.streamProbeTimeline,
  };

  if (input.error instanceof Error) {
    payload.errorName = input.error.name;
    payload.errorMessage = input.error.message;
  } else if (input.error) {
    payload.errorMessage = String(input.error);
  }

  return payload;
};
