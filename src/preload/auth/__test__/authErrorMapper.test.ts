// Unit tests for preload auth error mapping helpers.
import { describe, expect, it } from 'vitest';

import {
  isBlockedErrorCode,
  mapAuthHttpError,
  mapAuthUnknownError,
  shouldClearSession,
} from '../authErrorMapper';

describe('authErrorMapper', () => {
  it('maps backend error codes and details', () => {
    const error = mapAuthHttpError({
      status: 429,
      payload: {
        error: {
          code: 'RATE_LIMITED',
          message: 'Too many requests.',
          details: {
            retryAfterSeconds: 12,
            retryAfterMode: 'exact',
            retryAt: '2026-02-11T20:00:00.000Z',
            limitCategory: 'rate_window',
            limitSnapshot: {
              windowSeconds: 60,
              maxHits: 10,
            },
          },
        },
      },
    });

    expect(error).toEqual({
      code: 'rate_limited',
      message: 'Too many requests.',
      retryAfterSeconds: 12,
      retryAfterMode: 'exact',
      retryAt: '2026-02-11T20:00:00.000Z',
      limitCategory: 'rate_window',
      limitSnapshot: {
        windowSeconds: 60,
        maxHits: 10,
      },
    });
  });

  it('falls back to status-based mapping when payload code missing', () => {
    const error = mapAuthHttpError({
      status: 401,
      payload: {},
    });

    expect(error.code).toBe('unauthorized');
  });

  it('maps timeout and network transport errors', () => {
    const timeoutError = mapAuthUnknownError(
      new DOMException('Timed out', 'AbortError')
    );
    const networkError = mapAuthUnknownError(new TypeError('failed'));

    expect(timeoutError.code).toBe('timeout');
    expect(networkError.code).toBe('network_error');
  });

  it('identifies blocked and clear-session codes', () => {
    expect(isBlockedErrorCode('device_banned')).toBe(true);
    expect(isBlockedErrorCode('unauthorized')).toBe(false);
    expect(shouldClearSession('token_invalid')).toBe(true);
    expect(shouldClearSession('session_revoked')).toBe(true);
    expect(shouldClearSession('refresh_reused')).toBe(true);
    expect(shouldClearSession('rate_limited')).toBe(false);
  });
});
