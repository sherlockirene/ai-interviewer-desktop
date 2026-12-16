// aiTaskFinalize maps task failures after the common execution lifecycle.
import type { AiRequestCancelReason, AiTaskRequestContext } from 'lib/ai/types';

import { preloadLogger } from '../../logger';
import type { ActiveRequestContext } from './aiRequestContext';
import { isAppError } from './aiRequestHelpers';
import type {
  AiTaskExecutionRoute,
  AiTaskProviderBinding,
} from './aiTaskExecutionRoute';
import {
  type AiTaskFailurePhase,
  unwrapAiTaskStageError,
} from './aiTaskFailure';

type FinalizeBaseInput = {
  selection: AiTaskExecutionRoute;
  activeRequestContext: ActiveRequestContext | null;
};

export type FinalizeAiTaskFailureInput = FinalizeBaseInput & {
  /** 中文：失败映射所需的 Provider 运行时绑定，与 Route 分开传递。 */
  providerBinding: AiTaskProviderBinding;
  error: unknown;
  failurePhase?: AiTaskFailurePhase | null;
  requestUrl: string;
  requestModel: string;
  reserveContext: { usageIntentId: string; traceId: string } | null;
  /** 请求管理器记录的取消来源；BYOK 没有 activeRequestContext 时仍需保留。 */
  requestCancelReason?: AiRequestCancelReason;
  /** 失败时仍需保留的公共请求身份，供 Renderer Debug 关联。 */
  requestContext?: Partial<AiTaskRequestContext>;
};

/** 判断跨 IPC 后仍保留的公共超时错误，避免被映射成普通失败。 */
const isTimeoutFailure = (error: unknown): boolean => {
  if (!error || typeof error !== 'object') {
    return false;
  }
  const source = error as Record<string, unknown>;
  return (
    source.__aiTimeout === true ||
    source.code === 'timeout' ||
    source.reason === 'timeout' ||
    source.cancelReason === 'timeout'
  );
};

/**
 * 中文注释：统一处理失败/取消路径，返回映射后的产品错误。
 * Server 计费已由公共 Metered Operation 收口，本层不再执行任何计费动作。
 */
export const finalizeAiTaskFailure = async (
  input: FinalizeAiTaskFailureInput
) => {
  const stageFailure = unwrapAiTaskStageError(input.error);
  const failurePhase = input.failurePhase ?? stageFailure.phase;
  const errorCause = stageFailure.cause;
  const isAbortError =
    errorCause instanceof Error && errorCause.name === 'AbortError';
  const errorCancelReason =
    errorCause && typeof errorCause === 'object'
      ? (errorCause as Record<string, unknown>).cancelReason
      : undefined;
  const requestCancelReason =
    errorCancelReason === 'user_interrupt' ||
    errorCancelReason === 'timeout' ||
    errorCancelReason === 'superseded'
      ? errorCancelReason
      : (input.requestCancelReason ?? input.activeRequestContext?.cancelReason);
  const finishReason: 'cancelled' | 'failed' | 'timeout' =
    isTimeoutFailure(errorCause) ||
    requestCancelReason === 'timeout' ||
    (isAbortError && input.activeRequestContext?.cancelReason === 'timeout')
      ? 'timeout'
      : requestCancelReason === 'user_interrupt' ||
          requestCancelReason === 'superseded' ||
          isAbortError
        ? 'cancelled'
        : 'failed';

  const mappedError = isAppError(errorCause)
    ? errorCause
    : input.providerBinding.mapProviderError(errorCause);

  // 保留 transport 诊断、用量和任务阶段，使错误映射不会破坏统一错误契约。
  if (errorCause && typeof errorCause === 'object') {
    const cause = errorCause as Record<string, unknown>;
    if (
      cause.streamDebug !== undefined &&
      !(mappedError as Record<string, unknown>).streamDebug
    ) {
      (mappedError as Record<string, unknown>).streamDebug = cause.streamDebug;
    }
    if (
      cause.providerUsage !== undefined &&
      !(mappedError as Record<string, unknown>).providerUsage
    ) {
      (mappedError as Record<string, unknown>).providerUsage =
        cause.providerUsage;
    }
    if (
      cause.aiTaskPhase !== undefined &&
      !(mappedError as Record<string, unknown>).aiTaskPhase
    ) {
      (mappedError as Record<string, unknown>).aiTaskPhase = cause.aiTaskPhase;
    }
  }
  if (
    requestCancelReason &&
    !(mappedError as Record<string, unknown>).cancelReason
  ) {
    // 保留请求管理器的生命周期来源，避免 Provider 错误映射后退化成网络错误。
    (mappedError as Record<string, unknown>).cancelReason = requestCancelReason;
  }
  if (
    input.requestContext &&
    !(mappedError as Record<string, unknown>).requestContext
  ) {
    // 失败没有 transport result 时，仍保留 requestKey、scope、模型和来源。
    (mappedError as Record<string, unknown>).requestContext =
      input.requestContext;
  }
  const rawMessage =
    errorCause instanceof Error ? errorCause.message : String(errorCause);
  const errorMessage =
    rawMessage.length > 300 ? `${rawMessage.slice(0, 300)}...` : rawMessage;
  const errorName =
    errorCause instanceof Error ? errorCause.name : 'UnknownError';
  const errorStatus =
    errorCause && typeof errorCause === 'object' && 'status' in errorCause
      ? (errorCause as { status?: number }).status
      : undefined;

  if (finishReason === 'cancelled' || finishReason === 'timeout') {
    preloadLogger.info('[ai] generate answer aborted', {
      providerId: input.selection.providerId,
      runtimeProvider: input.selection.runtimeProvider,
      source: input.selection.source,
      model: input.requestModel,
      apiUrl: input.requestUrl,
      finishReason,
      failurePhase,
      code: mappedError.code,
      reason: mappedError.reason,
      errorName,
      errorStatus,
      errorMessage,
      usageIntentId: input.reserveContext?.usageIntentId ?? null,
      traceId: input.reserveContext?.traceId ?? null,
    });
  } else {
    preloadLogger.error('[ai] generate answer failed', {
      providerId: input.selection.providerId,
      runtimeProvider: input.selection.runtimeProvider,
      source: input.selection.source,
      model: input.requestModel,
      apiUrl: input.requestUrl,
      finishReason,
      failurePhase,
      code: mappedError.code,
      reason: mappedError.reason,
      errorName,
      errorStatus,
      errorMessage,
      usageIntentId: input.reserveContext?.usageIntentId ?? null,
      traceId: input.reserveContext?.traceId ?? null,
    });
  }

  throw mappedError;
};
