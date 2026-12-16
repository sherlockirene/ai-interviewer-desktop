// aiRequestErrors defines shared timeout and app-error guards for AI request flow.
import type { AiRequestCancelReason, AiTimeoutPhase } from 'lib/ai/types';
import type { AppError } from 'shared/appError';

const AI_TIMEOUT_ERROR: AppError = { code: 'timeout', reason: 'timeout' };

export type { AiTimeoutPhase } from 'lib/ai/types';

/** 公共超时错误的附加生命周期信息。 */
export type AiTimeoutMetadata = {
  /** 本次请求配置的超时时间，单位为毫秒。 */
  timeoutMs?: number;
  /** 本次请求实际经过的时间，单位为毫秒。 */
  elapsedMs?: number;
  /** 超时前已经收到的安全流诊断；只用于恢复和 Debug，不参与业务解析。 */
  streamDebug?: unknown;
};

export type AiTimeoutError = AppError & {
  __aiTimeout: true;
  cancelReason: Extract<AiRequestCancelReason, 'timeout'>;
  timeoutPhase: AiTimeoutPhase;
  timeoutMs?: number;
  elapsedMs?: number;
  /** 超时前已经收到的安全流诊断。 */
  streamDebug?: unknown;
};

export const createAiTimeoutError = (
  /** 公共超时发生的请求阶段。 */
  timeoutPhase: AiTimeoutPhase,
  /** 公共超时携带的生命周期信息。 */
  metadata: AiTimeoutMetadata = {}
): AiTimeoutError => ({
  ...AI_TIMEOUT_ERROR,
  __aiTimeout: true,
  cancelReason: 'timeout',
  timeoutPhase,
  ...(metadata.timeoutMs !== undefined
    ? { timeoutMs: metadata.timeoutMs }
    : {}),
  ...(metadata.elapsedMs !== undefined
    ? { elapsedMs: metadata.elapsedMs }
    : {}),
  ...(metadata.streamDebug !== undefined
    ? { streamDebug: metadata.streamDebug }
    : {}),
});

/** 公共手动取消携带的稳定错误；允许任务结果契约尝试恢复已有 partial。 */
export type AiCancellationError = AppError & {
  /** 中文：当前取消来源；不与 superseded 混淆。 */
  cancelReason: 'user_interrupt';
  /** 中文：取消前收到的安全流诊断，用于 partial 恢复和 Debug。 */
  streamDebug?: unknown;
};

/** 创建一次用户主动停止请求的公共错误载荷。 */
export const createAiCancellationError = (
  /** 中文：取消前公共流观察器保留的文本和推理快照。 */
  metadata: { streamDebug?: unknown } = {}
): AiCancellationError => ({
  code: 'retryable',
  reason: 'cancelled',
  cancelReason: 'user_interrupt',
  ...(metadata.streamDebug !== undefined
    ? { streamDebug: metadata.streamDebug }
    : {}),
});

export const isAiTimeoutError = (error: unknown): error is AiTimeoutError => {
  return (
    typeof error === 'object' &&
    error !== null &&
    '__aiTimeout' in error &&
    (error as { __aiTimeout?: unknown }).__aiTimeout === true &&
    'timeoutPhase' in error &&
    typeof (error as { timeoutPhase?: unknown }).timeoutPhase === 'string'
  );
};

export const isAppError = (error: unknown): error is AppError => {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    typeof (error as AppError).code === 'string'
  );
};

export const isCancelledError = (error: unknown): boolean => {
  if (typeof error !== 'object' || error === null) {
    return false;
  }
  const payload = error as {
    code?: unknown;
    reason?: unknown;
    message?: unknown;
    /** 请求管理器记录的统一取消来源。 */
    cancelReason?: unknown;
  };
  const code = typeof payload.code === 'string' ? payload.code : '';
  const reason = typeof payload.reason === 'string' ? payload.reason : '';
  const message = typeof payload.message === 'string' ? payload.message : '';
  const cancelReason =
    typeof payload.cancelReason === 'string' ? payload.cancelReason : '';
  const normalized = `${code} ${reason} ${message}`.toLowerCase();
  return (
    cancelReason === 'user_interrupt' ||
    cancelReason === 'superseded' ||
    reason === 'cancelled' ||
    code === 'cancelled' ||
    code === 'aborted' ||
    normalized.includes('user_interrupt') ||
    normalized.includes('interrupted') ||
    normalized.includes('cancelled')
  );
};
