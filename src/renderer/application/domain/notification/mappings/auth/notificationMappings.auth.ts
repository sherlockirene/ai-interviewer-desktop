// Auth-specific notification mapping helpers.
import type { AuthDomainError } from 'shared/auth/types';
import { createRateLimitedNotification } from
  '../../formatters/notificationRateLimitFormatter';
import { isRecord, type NotificationMappingResult } from
  '../shared/notificationErrorNormalizer';
import { normalizeSignal } from '../shared/notificationMappingSignals';
import {
  BLOCKED_NOTIFICATION,
  EXPIRED_CODE_NOTIFICATION,
  REAUTH_NOTIFICATION,
} from '../shared/notificationMappingCatalog';

export const mapAuthDomainNotification = (input: {
  error: unknown;
  trace: NotificationMappingResult['trace'];
}): NotificationMappingResult | null => {
  if (!isRecord(input.error)) {
    return null;
  }
  const authError = input.error as AuthDomainError;
  if (authError.code === 'rate_limited') {
    return {
      notification: createRateLimitedNotification({
        retryAfterSeconds: authError.retryAfterSeconds,
        retryAfterMode: authError.retryAfterMode,
        limitCategory: authError.limitCategory,
        limitSnapshot: authError.limitSnapshot,
        policy: authError.policy,
        reason: authError.reason,
        planId: authError.planId,
      }),
      productState: 'retryable_limited',
      trace: input.trace,
    };
  }
  if (
    authError.code === 'token_expired' ||
    authError.code === 'token_invalid' ||
    authError.code === 'session_revoked' ||
    authError.code === 'refresh_reused' ||
    authError.code === 'unauthorized'
  ) {
    return {
      notification: REAUTH_NOTIFICATION,
      productState: 'reauth_required',
      trace: input.trace,
    };
  }
  if (
    authError.code === 'user_banned' ||
    authError.code === 'device_banned'
  ) {
    return {
      notification: BLOCKED_NOTIFICATION,
      productState: 'access_blocked',
      trace: input.trace,
    };
  }
  if (
    authError.code === 'invalid_credentials' ||
    authError.code === 'bad_request'
  ) {
    return {
      notification: null,
      productState: null,
      trace: input.trace,
    };
  }
  if (normalizeSignal(authError.reason) === 'expired_code') {
    return {
      notification: EXPIRED_CODE_NOTIFICATION,
      productState: 'reauth_required',
      trace: input.trace,
    };
  }
  return null;
};
