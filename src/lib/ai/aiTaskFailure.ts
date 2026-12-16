import type {
  AiProviderCompletion,
  AiRequestCancelReason,
  AiRequestDebugDiagnostics,
  AiRequestOutcome,
  AiTaskDeliveryFailurePhase,
  AiTaskFailureCategory,
  AiTaskFailureEnvelope,
  AiTaskFailureOrigin,
  AiTaskFailurePhase,
  AiTaskRequestContext,
  AiTaskStreamError,
  AiTimeoutPhase,
  AiUsage,
} from './types';
import { isAiTaskType } from './taskTypes';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const readFailureMessage = (error: unknown): string => {
  if (error instanceof Error) return error.message.toLowerCase();
  if (!isRecord(error)) return '';
  const message =
    typeof error.errorMessage === 'string'
      ? error.errorMessage
      : typeof error.message === 'string'
        ? error.message
        : '';
  return message.toLowerCase();
};

const resolveFailureOrigin = (
  /** 待分类的原始错误。 */
  error: unknown,
  /** 调用边界在错误缺少阶段标记时提供的来源。 */
  fallbackOrigin: AiTaskFailureOrigin
): AiTaskFailureOrigin => {
  const record = isRecord(error) ? error : undefined;
  if (record?.aiTaskDeliveryPhase === 'persistence') return 'persistence';
  if (record?.aiTaskDeliveryPhase === 'handler') return 'delivery';
  const outcome = resolveAiRequestOutcome(error);
  if (outcome === 'timeout' || outcome === 'cancelled') return 'lifecycle';
  if (outcome === 'superseded') return 'delivery';
  if (record?.aiTaskPhase === 'provider_transport') return 'provider';
  if (
    record?.aiTaskPhase === 'task_schema' ||
    record?.aiTaskPhase === 'task_interpret'
  ) {
    return 'task_contract';
  }
  return fallbackOrigin;
};

const resolveFailureCategory = (
  /** 待分类的原始错误。 */
  error: unknown,
  /** 已确定的错误来源。 */
  origin: AiTaskFailureOrigin
): AiTaskFailureCategory => {
  const record = isRecord(error) ? error : undefined;
  const code = typeof record?.code === 'string' ? record.code : undefined;
  const reason =
    typeof record?.reason === 'string' ? record.reason : undefined;
  const outcome = resolveAiRequestOutcome(error);
  if (origin === 'persistence') return 'persistence';
  if (outcome === 'timeout') return 'timeout';
  if (outcome === 'cancelled') return 'cancelled';
  if (outcome === 'superseded') return 'superseded';
  if (
    code === 'provider_not_configured' ||
    code === 'provider_source_not_selected'
  ) {
    return 'configuration';
  }
  if (
    code === 'permission_denied' ||
    reason === 'auth_required' ||
    reason?.includes('credential')
  ) {
    return 'authentication';
  }
  if (
    reason === 'rate_limited' ||
    reason?.includes('quota') ||
    record?.limitCategory !== undefined
  ) {
    return 'rate_limit';
  }
  if (code === 'invalid_ai_result' || origin === 'task_contract') {
    return 'invalid_result';
  }
  const message = readFailureMessage(error);
  if (
    reason === 'network_error' ||
    message.includes('failed to fetch') ||
    message.includes('connection refused') ||
    message.includes('econnrefused') ||
    message.includes('networkerror')
  ) {
    return 'network';
  }
  return 'unknown';
};

/** 生成供终态协调器、通知和 Debug 共用的公共错误信封。 */
export const buildAiTaskFailureEnvelope = (input: {
  /** Provider、任务契约、生命周期或交付边界抛出的原始错误。 */
  error: unknown;
  /** 原错误没有阶段标记时，由当前调用边界提供的可靠来源。 */
  fallbackOrigin: AiTaskFailureOrigin;
  /** 调用方已知的请求上下文；错误自身上下文优先。 */
  requestContext?: Partial<AiTaskRequestContext>;
}): AiTaskFailureEnvelope => {
  const record = isRecord(input.error) ? input.error : undefined;
  const errorContext = normalizeAiTaskRequestContext(record?.requestContext);
  const inputContext = normalizeAiTaskRequestContext(input.requestContext);
  const context = errorContext ?? inputContext;
  const origin = resolveFailureOrigin(input.error, input.fallbackOrigin);
  const code = typeof record?.code === 'string' ? record.code : undefined;
  const reason =
    typeof record?.reason === 'string' ? record.reason : undefined;
  return {
    origin,
    category: resolveFailureCategory(input.error, origin),
    ...(context ? { context } : {}),
    ...(code ? { code } : {}),
    ...(reason ? { reason } : {}),
    cause: input.error,
  };
};

/** 只保留跨层传递所需的稳定请求身份，避免错误对象夹带未知字段。 */
export const normalizeAiTaskRequestContext = (
  /** Provider 或任务错误中携带的未知请求上下文。 */
  value: unknown
): Partial<AiTaskRequestContext> | undefined => {
  if (!isRecord(value)) return undefined;
  const provider = isRecord(value.provider) ? value.provider : undefined;
  const context: Partial<AiTaskRequestContext> = {
    ...(typeof value.requestKey === 'string'
      ? { requestKey: value.requestKey }
      : {}),
    ...(isAiTaskType(value.taskType) ? { taskType: value.taskType } : {}),
    ...(typeof value.scopeKey === 'string' ? { scopeKey: value.scopeKey } : {}),
    ...(typeof value.groupId === 'string' ? { groupId: value.groupId } : {}),
    ...(typeof value.providerId === 'string'
      ? { providerId: value.providerId }
      : {}),
    ...(typeof provider?.id === 'string' &&
    typeof provider.displayName === 'string'
      ? {
          provider: {
            id: provider.id,
            displayName: provider.displayName,
          },
        }
      : {}),
    ...(typeof value.model === 'string' ? { model: value.model } : {}),
    ...(value.source === 'byok' || value.source === 'server'
      ? { source: value.source }
      : {}),
    ...(typeof value.traceId === 'string' ? { traceId: value.traceId } : {}),
    ...(typeof value.providerRequestId === 'string'
      ? { providerRequestId: value.providerRequestId }
      : {}),
  };
  return Object.keys(context).length > 0 ? context : undefined;
};

/** 从失败对象提取 Provider 已返回的原生 token 用量，供各公共收口复用。 */
export const readAiProviderUsageFromFailure = (
  /** Provider transport 或结果校验失败对象。 */
  failure: unknown
): AiUsage | undefined => {
  if (!isRecord(failure) || !isRecord(failure.providerUsage)) {
    return undefined;
  }

  const source = failure.providerUsage;
  const readFiniteNumber = (
    /** Provider 用量字段名。 */
    key:
      | 'quantity'
      | 'inputQuantity'
      | 'outputQuantity'
      | 'textInputTokens'
      | 'imageInputTokens'
      | 'audioInputTokens'
      | 'videoInputTokens'
      | 'cachedInputTokens'
  ): number | undefined => {
    const value = source[key];
    return typeof value === 'number' && Number.isFinite(value)
      ? value
      : undefined;
  };

  const usage: AiUsage = { unit: 'token' };
  const quantity = readFiniteNumber('quantity');
  const inputQuantity = readFiniteNumber('inputQuantity');
  const outputQuantity = readFiniteNumber('outputQuantity');
  const textInputTokens = readFiniteNumber('textInputTokens');
  const imageInputTokens = readFiniteNumber('imageInputTokens');
  const audioInputTokens = readFiniteNumber('audioInputTokens');
  const videoInputTokens = readFiniteNumber('videoInputTokens');
  const cachedInputTokens = readFiniteNumber('cachedInputTokens');

  if (quantity !== undefined) usage.quantity = quantity;
  if (inputQuantity !== undefined) usage.inputQuantity = inputQuantity;
  if (outputQuantity !== undefined) usage.outputQuantity = outputQuantity;
  if (textInputTokens !== undefined) usage.textInputTokens = textInputTokens;
  if (imageInputTokens !== undefined) {
    usage.imageInputTokens = imageInputTokens;
  }
  if (audioInputTokens !== undefined) {
    usage.audioInputTokens = audioInputTokens;
  }
  if (videoInputTokens !== undefined) {
    usage.videoInputTokens = videoInputTokens;
  }
  if (cachedInputTokens !== undefined) {
    usage.cachedInputTokens = cachedInputTokens;
  }
  if (source.rawUsagePayload !== undefined) {
    usage.rawUsagePayload = source.rawUsagePayload;
  }

  return Object.keys(usage).length > 1 ? usage : undefined;
};

const isAiTaskFailurePhase = (value: unknown): value is AiTaskFailurePhase =>
  value === 'provider_transport' ||
  value === 'task_schema' ||
  value === 'task_interpret';

const isAiTaskDeliveryFailurePhase = (
  /** 待判断的业务结果交付失败阶段。 */
  value: unknown
): value is AiTaskDeliveryFailurePhase =>
  value === 'persistence' || value === 'handler';

/** 读取公共交付阶段标记，不解释任何任务领域字段。 */
export const readAiTaskDeliveryFailurePhase = (
  /** 业务 Handler 或持久化操作抛出的未知错误。 */
  error: unknown
): AiTaskDeliveryFailurePhase | undefined =>
  isRecord(error) && isAiTaskDeliveryFailurePhase(error.aiTaskDeliveryPhase)
    ? error.aiTaskDeliveryPhase
    : undefined;

/** 为公共交付错误补充阶段标记，同时尽量保留原错误对象和调用栈。 */
export const annotateAiTaskDeliveryFailure = (
  /** 业务 Handler 或持久化操作抛出的原始错误。 */
  error: unknown,
  /** 当前公共交付边界确认的失败阶段。 */
  phase: AiTaskDeliveryFailurePhase
): unknown => {
  if (readAiTaskDeliveryFailurePhase(error)) {
    return error;
  }
  if (error instanceof Error) {
    try {
      return Object.assign(error, { aiTaskDeliveryPhase: phase });
    } catch {
      return Object.assign(new Error(error.message, { cause: error }), {
        name: error.name,
        aiTaskDeliveryPhase: phase,
      });
    }
  }
  if (isRecord(error)) {
    return { ...error, aiTaskDeliveryPhase: phase };
  }
  return Object.assign(new Error(String(error)), {
    aiTaskDeliveryPhase: phase,
  });
};

const isRequestCancelReason = (
  /** 待判断的请求取消来源。 */
  value: unknown
): value is AiRequestCancelReason =>
  value === 'user_interrupt' || value === 'timeout' || value === 'superseded';

const isAiRequestOutcome = (
  /** 待判断的统一请求生命周期结果。 */
  value: unknown
): value is AiRequestOutcome =>
  value === 'completed' ||
  value === 'timeout' ||
  value === 'cancelled' ||
  value === 'superseded' ||
  value === 'provider_transport' ||
  value === 'task_schema' ||
  value === 'task_interpret';

/** 统一归一化请求生命周期结果，供 Preload、Renderer 和任务 Debug 复用。 */
export const resolveAiRequestOutcome = (
  /** Provider、任务解释或公共超时传来的原始错误。 */
  error: unknown,
  /** 请求管理器记录的取消来源；Provider 未携带时作为唯一回退来源。 */
  fallbackCancelReason?: AiRequestCancelReason
): AiRequestOutcome => {
  const source = isRecord(error) ? error : undefined;
  const cancelReason = isRequestCancelReason(source?.cancelReason)
    ? source.cancelReason
    : fallbackCancelReason;
  if (
    source?.__aiTimeout === true ||
    source?.code === 'timeout' ||
    source?.reason === 'timeout' ||
    cancelReason === 'timeout'
  ) {
    return 'timeout';
  }
  if (cancelReason === 'superseded' || source?.reason === 'superseded') {
    return 'superseded';
  }
  if (
    cancelReason === 'user_interrupt' ||
    source?.code === 'cancelled' ||
    source?.reason === 'cancelled'
  ) {
    return 'cancelled';
  }
  if (isAiRequestOutcome(source?.aiTaskPhase)) {
    return source.aiTaskPhase;
  }
  return 'provider_transport';
};

const isStructuredOutputMode = (
  /** 待判断的 Provider 结构化输出模式。 */
  value: unknown
): value is NonNullable<AiRequestDebugDiagnostics['structuredOutputMode']> =>
  value === 'json_schema' || value === 'json_object' || value === 'prompt_only';

/** 从统一错误或原始 transport 结果生成跨任务可复用的请求 Debug。 */
export const buildAiRequestDebugDiagnostics = (input: {
  /** Provider 返回的原始 transport 结果。 */
  rawResult?: { completion?: AiProviderCompletion; _streamDebug?: unknown };
  /** Provider、超时或任务解释错误。 */
  error?: unknown;
}): AiRequestDebugDiagnostics => {
  const errorRecord = isRecord(input.error) ? input.error : undefined;
  const streamDebug =
    input.rawResult?._streamDebug && isRecord(input.rawResult._streamDebug)
      ? input.rawResult._streamDebug
      : errorRecord?.streamDebug && isRecord(errorRecord.streamDebug)
        ? errorRecord.streamDebug
        : undefined;
  const streamOutcome = streamDebug?.requestOutcome;
  const streamCancelReason = isRequestCancelReason(streamDebug?.cancelReason)
    ? streamDebug.cancelReason
    : undefined;
  const hasRequestLifecycleFailure =
    errorRecord !== undefined && isRequestLifecycleFailure(errorRecord);
  const hasTaskFailurePhase =
    errorRecord !== undefined && isAiTaskFailurePhase(errorRecord.aiTaskPhase);
  const hasCompletedTransport =
    input.rawResult?.completion?.state === 'completed' ||
    streamOutcome === 'completed';
  const diagnostics: AiRequestDebugDiagnostics = {
    outcome:
      hasRequestLifecycleFailure || hasTaskFailurePhase
        ? resolveAiRequestOutcome(errorRecord, streamCancelReason)
        : hasCompletedTransport
          ? 'completed'
          : errorRecord
            ? resolveAiRequestOutcome(errorRecord, streamCancelReason)
            : isAiRequestOutcome(streamOutcome)
              ? streamOutcome
              : 'completed',
  };
  const cancelReason = isRequestCancelReason(errorRecord?.cancelReason)
    ? errorRecord.cancelReason
    : streamCancelReason;
  if (cancelReason) {
    diagnostics.cancelReason = cancelReason;
  }
  if (isTimeoutPhase(errorRecord?.timeoutPhase)) {
    diagnostics.timeoutPhase = errorRecord.timeoutPhase;
  } else if (isTimeoutPhase(streamDebug?.timeoutPhase)) {
    diagnostics.timeoutPhase = streamDebug.timeoutPhase;
  }
  for (const key of ['timeoutMs', 'elapsedMs'] as const) {
    const value = errorRecord?.[key] ?? streamDebug?.[key];
    if (typeof value === 'number' && Number.isFinite(value)) {
      diagnostics[key] = value;
    }
  }
  for (const key of [
    'startedAt',
    'endedAt',
    'abortedAt',
    'lastContentAt',
  ] as const) {
    const value = streamDebug?.[key];
    if (typeof value === 'string' && value.length > 0) {
      diagnostics[key] = value;
    }
  }
  if (
    typeof streamDebug?.rawTextLength === 'number' &&
    Number.isFinite(streamDebug.rawTextLength)
  ) {
    diagnostics.rawTextLength = streamDebug.rawTextLength;
  }
  if (
    diagnostics.elapsedMs === undefined &&
    diagnostics.startedAt &&
    diagnostics.endedAt
  ) {
    const startedAt = Date.parse(diagnostics.startedAt);
    const endedAt = Date.parse(diagnostics.endedAt);
    if (Number.isFinite(startedAt) && Number.isFinite(endedAt)) {
      diagnostics.elapsedMs = Math.max(0, endedAt - startedAt);
    }
  }
  const completion = input.rawResult?.completion;
  if (completion) {
    diagnostics.providerCompleted = completion.state === 'completed';
  } else {
    const legacyCompletion = streamDebug?.completion;
    diagnostics.providerCompleted =
      isRecord(legacyCompletion) && typeof legacyCompletion.done === 'boolean'
        ? legacyCompletion.done
        : !input.error;
  }
  if (isStructuredOutputMode(streamDebug?.structuredOutputMode)) {
    diagnostics.structuredOutputMode = streamDebug.structuredOutputMode;
  }
  return diagnostics;
};

const isTimeoutPhase = (
  /** 待判断的公共超时阶段。 */
  value: unknown
): value is AiTimeoutPhase =>
  value === 'total' ||
  value === 'first_token' ||
  value === 'idle' ||
  value === 'hard_deadline';

const isRequestLifecycleFailure = (
  /** 统一请求生命周期错误的原始结构。 */
  record: Record<string, unknown>
): boolean =>
  record.__aiTimeout === true ||
  record.code === 'timeout' ||
  isRequestCancelReason(record.cancelReason) ||
  record.reason === 'cancelled' ||
  record.reason === 'superseded' ||
  record.code === 'cancelled';

/** 为现有错误补充任务阶段，同时保留原错误字段和 Error 原型。 */
export const annotateAiTaskFailure = (
  /** 原始 Provider、Schema 或业务解释错误。 */
  error: unknown,
  /** 当前统一任务链确认的失败阶段。 */
  phase: AiTaskFailurePhase
): unknown => {
  if (isRecord(error) && isRequestLifecycleFailure(error)) {
    return error;
  }
  if (isRecord(error) && isAiTaskFailurePhase(error.aiTaskPhase)) {
    return error;
  }
  if (error instanceof Error) {
    try {
      return Object.assign(error, { aiTaskPhase: phase });
    } catch {
      return Object.assign(new Error(error.message, { cause: error }), {
        name: error.name,
        aiTaskPhase: phase,
      });
    }
  }
  if (isRecord(error)) {
    return { ...error, aiTaskPhase: phase };
  }
  return Object.assign(new Error(String(error)), {
    code: phase,
    aiTaskPhase: phase,
  });
};

/** 将任意阶段错误转换为统一流事件载荷。 */
export const toAiTaskStreamError = (
  /** 流式任务捕获的原始错误。 */
  error: unknown,
  /** 缺少阶段信息时采用的默认阶段。 */
  defaultPhase: AiTaskFailurePhase
): AiTaskStreamError => {
  const annotated = annotateAiTaskFailure(error, defaultPhase);
  const record = isRecord(annotated) ? annotated : {};
  const lifecycleFailure = isRequestLifecycleFailure(record);
  const aiTaskPhase = isAiTaskFailurePhase(record.aiTaskPhase)
    ? record.aiTaskPhase
    : lifecycleFailure
      ? undefined
      : defaultPhase;
  const message =
    annotated instanceof Error
      ? annotated.message
      : typeof record.message === 'string'
        ? record.message
        : undefined;
  const code =
    typeof record.code === 'string'
      ? record.code
      : (aiTaskPhase ?? 'retryable');
  const requestContext = normalizeAiTaskRequestContext(record.requestContext);

  return {
    code,
    ...(aiTaskPhase ? { aiTaskPhase } : {}),
    ...(record.__aiTimeout === true ? { __aiTimeout: true } : {}),
    ...(isRequestCancelReason(record.cancelReason)
      ? { cancelReason: record.cancelReason }
      : {}),
    ...(isTimeoutPhase(record.timeoutPhase)
      ? { timeoutPhase: record.timeoutPhase }
      : {}),
    ...(typeof record.timeoutMs === 'number' &&
    Number.isFinite(record.timeoutMs)
      ? { timeoutMs: record.timeoutMs }
      : {}),
    ...(typeof record.elapsedMs === 'number' &&
    Number.isFinite(record.elapsedMs)
      ? { elapsedMs: record.elapsedMs }
      : {}),
    ...(typeof record.reason === 'string' ? { reason: record.reason } : {}),
    ...(message ? { message } : {}),
    ...(typeof record.retryable === 'boolean'
      ? { retryable: record.retryable }
      : {}),
    ...(record.streamDebug !== undefined
      ? { streamDebug: record.streamDebug }
      : {}),
    ...(record.providerUsage !== undefined
      ? {
          providerUsage:
            record.providerUsage as AiTaskStreamError['providerUsage'],
        }
      : {}),
    ...(requestContext ? { requestContext } : {}),
  };
};
