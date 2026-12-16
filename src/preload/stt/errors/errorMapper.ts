// Error mapping helpers for preload STT flows.
import type { AppError } from 'shared/appError';

export const isAbortError = (error: unknown): boolean =>
  typeof error === 'object' &&
  error !== null &&
  'name' in error &&
  error.name === 'AbortError';

/** 中文：识别公共执行层和 Provider 归一化产生的超时表示，不把超时误报成普通取消。 */
export const isTimeoutError = (error: unknown): boolean =>
  typeof error === 'object' &&
  error !== null &&
  ((error as { __aiTimeout?: unknown }).__aiTimeout === true ||
    (error as { code?: unknown }).code === 'timeout' ||
    (error as { reason?: unknown }).reason === 'stt_timeout');

const getErrorStatus = (error: unknown): number | undefined => {
  if (error && typeof error === 'object' && 'status' in error) {
    const status = (error as { status?: number }).status;
    return typeof status === 'number' ? status : undefined;
  }
  return undefined;
};

const extractErrorMessage = (error: unknown): string | undefined => {
  if (error instanceof Error) return error.message;
  if (typeof error === 'object' && error !== null) {
    const m = (error as { message?: unknown }).message;
    return typeof m === 'string' ? m : undefined;
  }
  return undefined;
};

/** 将任意云端 STT Provider 错误映射为统一应用错误。 */
export const mapSttProviderError = (error: unknown): AppError => {
  if (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    typeof (error as { code?: unknown }).code === 'string'
  ) {
    return error as AppError;
  }
  const message = extractErrorMessage(error);
  if (isTimeoutError(error)) {
    return { code: 'timeout', reason: 'stt_timeout', message };
  }
  if (isAbortError(error)) {
    return { code: 'retryable', reason: 'cancelled', message };
  }
  if (error instanceof TypeError) {
    return { code: 'retryable', reason: 'network_unreachable', message };
  }
  const status = getErrorStatus(error);
  if (status === 401 || status === 403) {
    return { code: 'provider_not_configured', message };
  }
  if (status === 429 || (status && status >= 500)) {
    return { code: 'retryable', message };
  }
  return { code: 'retryable', message };
};

export const mapCaptureError = (error: unknown): AppError => {
  if (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    typeof (error as { code?: unknown }).code === 'string'
  ) {
    return error as AppError;
  }
  const getNameMessage = (
    value: unknown
  ): { name: string | null; message: string | null } => {
    if (value instanceof Error) {
      return {
        name: value.name || null,
        message: value.message || null,
      };
    }
    if (typeof value === 'string') {
      return {
        name: null,
        message: value,
      };
    }
    if (value && typeof value === 'object') {
      const rawName = (value as { name?: unknown }).name;
      const rawMessage = (value as { message?: unknown }).message;
      let objectMessage: string | null = null;
      if (typeof rawMessage !== 'string') {
        try {
          objectMessage = JSON.stringify(value);
        } catch {
          objectMessage = String(value);
        }
      }
      return {
        name: typeof rawName === 'string' ? rawName : null,
        message: typeof rawMessage === 'string' ? rawMessage : objectMessage,
      };
    }
    return { name: null, message: null };
  };

  const { name, message } = getNameMessage(error);
  const normalizedName = name?.toLowerCase() ?? '';
  const normalizedMessage = message?.toLowerCase() ?? '';

  if (normalizedName === 'notallowederror') {
    return {
      code: 'permission_denied',
      reason: 'capture_permission_denied',
    };
  }
  if (normalizedName === 'notfounderror') {
    return { code: 'retryable', reason: 'capture_device_not_found' };
  }
  if (normalizedName === 'notreadableerror') {
    return { code: 'retryable', reason: 'capture_not_readable' };
  }
  if (normalizedName === 'overconstrainederror') {
    return { code: 'retryable', reason: 'capture_overconstrained' };
  }
  if (normalizedName === 'securityerror') {
    return {
      code: 'permission_denied',
      reason: 'capture_permission_denied',
    };
  }

  if (message) {
    if (normalizedMessage.includes('permission')) {
      return {
        code: 'permission_denied',
        reason: 'capture_permission_denied',
      };
    }
    if (normalizedMessage.includes('denied')) {
      return {
        code: 'permission_denied',
        reason: 'capture_permission_denied',
      };
    }
    if (normalizedMessage.includes('no desktop sources available')) {
      return { code: 'retryable', reason: 'capture_no_source' };
    }
    if (normalizedMessage.includes('capture unavailable')) {
      return { code: 'retryable', reason: 'capture_unavailable' };
    }
    if (
      normalizedMessage.includes('could not start') ||
      normalizedMessage.includes('could not start audio source') ||
      normalizedMessage.includes('audio capture failed') ||
      normalizedMessage.includes('system audio capture failed') ||
      normalizedMessage.includes('audiocontext') ||
      normalizedMessage.includes('invalidstateerror') ||
      normalizedMessage.includes('operationerror') ||
      normalizedMessage.includes('notsupportederror') ||
      normalizedMessage.includes('getdisplaymedia') ||
      normalizedMessage.includes('desktopcapturer') ||
      normalizedMessage.includes('media')
    ) {
      return { code: 'retryable', reason: 'capture_start_failed' };
    }
  }
  return { code: 'retryable', reason: 'capture_unknown' };
};
