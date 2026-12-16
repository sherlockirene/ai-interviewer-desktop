// notificationMappingSignals normalizes and classifies error signals for notification mapping.
export const normalizeSignal = (value: unknown): string | null => {
  if (typeof value !== 'string') {
    return null;
  }
  const normalized = value.trim().toLowerCase();
  return normalized.length > 0 ? normalized : null;
};

export const isReauthSignal = (value: unknown): boolean => {
  const normalized = normalizeSignal(value);
  if (!normalized) {
    return false;
  }
  return (
    normalized === 'token_expired' ||
    normalized === 'token_invalid' ||
    normalized === 'token_revoked' ||
    normalized === 'session_revoked' ||
    normalized === 'refresh_reused' ||
    normalized === 'unauthorized'
  );
};

export const isBlockedSignal = (value: unknown): boolean => {
  const normalized = normalizeSignal(value);
  if (!normalized) {
    return false;
  }
  return normalized === 'user_banned' || normalized === 'device_banned';
};

export const isPurchaseSignal = (value: unknown): boolean => {
  const normalized = normalizeSignal(value);
  if (!normalized) {
    return false;
  }
  return normalized === 'insufficient_balance';
};

export const isSettlePurchaseSignal = (value: unknown): boolean => {
  const normalized = normalizeSignal(value);
  if (!normalized) {
    return false;
  }
  return normalized === 'settle_insufficient_balance';
};

export const isUsageRetrySignal = (value: unknown): boolean => {
  const normalized = normalizeSignal(value);
  if (!normalized) {
    return false;
  }
  return (
    normalized === 'idempotency_conflict' ||
    normalized === 'usage_intent_invalid_state' ||
    normalized === 'usage_intent_expired'
  );
};
