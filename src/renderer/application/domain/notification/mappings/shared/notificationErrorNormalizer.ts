import type { NotificationInput } from '../../types/notificationTypes';
import { normalizeSignal } from './notificationMappingSignals';
import type { NotificationProductState } from './notificationProductStates';

// Normalizes heterogeneous error inputs into stable notification mapping shapes.

export type ErrorLike = {
  code?: unknown;
  reason?: unknown;
  message?: unknown;
  retryAfterSeconds?: unknown;
  retryAfterMode?: unknown;
  retryAt?: unknown;
  limitCategory?: unknown;
  limitSnapshot?: unknown;
  limitPolicy?: unknown;
  limitReason?: unknown;
  planId?: unknown;
  details?: Record<string, unknown>;
};

export type NotificationErrorSource = 'auth' | 'ai' | 'replay' | 'stt';

export type NotificationMappingResult = {
  notification: NotificationInput | null;
  productState: NotificationProductState | null;
  trace: {
    source: NotificationErrorSource;
    rawCode: string | null;
    rawReason: string | null;
    rawMessage: string | null;
    hasDetails: boolean;
  };
};

/** 中文：仅接受稳定原因码字符，阻止自由文本或疑似密钥进入通知元数据。 */
export const normalizeNotificationCapabilityReason = (
  /** 中文：Provider/业务错误中的候选原因；不直接展示或写入通知。 */
  value: unknown
): string | null => {
  const normalized = normalizeSignal(value);
  if (!normalized || normalized.length > 120) return null;
  // 中文：拒绝常见密钥前缀后的长令牌，避免它们因只含字母数字和连字符而误过白名单。
  if (
    /^(?:sk|rk|pk|ak|api[-_]?key|secret|bearer|token)[-_][a-z0-9_-]{12,}$/.test(
      normalized
    )
  ) {
    return null;
  }
  return /^[a-z0-9][a-z0-9_.:-]*$/.test(normalized) ? normalized : null;
};

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

export const parseErrorLike = (error: unknown): ErrorLike | null => {
  if (!isRecord(error)) {
    return null;
  }
  const rawMessage = (error as { message?: unknown }).message;
  return {
    code: error.code,
    reason:
      error.reason ??
      (isRecord(error.details) ? error.details.reason : undefined),
    message: typeof rawMessage === 'string' ? rawMessage : undefined,
    retryAfterSeconds: error.retryAfterSeconds,
    retryAfterMode: error.retryAfterMode,
    retryAt: error.retryAt,
    limitCategory: error.limitCategory,
    limitSnapshot: error.limitSnapshot,
    limitPolicy: error.limitPolicy,
    limitReason: error.limitReason,
    planId: error.planId,
    details: isRecord(error.details) ? error.details : undefined,
  };
};

export const createFallbackTrace = (
  source: NotificationErrorSource,
  parsed: ErrorLike | null
): NotificationMappingResult['trace'] => ({
  source,
  rawCode: typeof parsed?.code === 'string' ? parsed.code : null,
  rawReason: typeof parsed?.reason === 'string' ? parsed.reason : null,
  rawMessage: typeof parsed?.message === 'string' ? parsed.message : null,
  hasDetails: !!parsed?.details,
});
