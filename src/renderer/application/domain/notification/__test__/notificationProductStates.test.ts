// Unit tests for product-state notification matrix defaults and overrides.
import { describe, expect, it } from 'vitest';
import {
  NOTIFICATION_PRODUCT_STATE_MATRIX,
  createNotificationFromProductState,
} from '../mappings/shared/notificationProductStates';

describe('notificationProductStates', () => {
  it('covers all required product states in a single matrix', () => {
    expect(NOTIFICATION_PRODUCT_STATE_MATRIX).toMatchObject({
      anonymous_required: expect.any(Object),
      reauth_required: expect.any(Object),
      provider_not_configured: expect.any(Object),
      retryable_limited: expect.any(Object),
      retryable_network: expect.any(Object),
      access_blocked: expect.any(Object),
      fatal_unknown: expect.any(Object),
    });
  });

  it('builds notification payload from state template', () => {
    const notification = createNotificationFromProductState({
      state: 'reauth_required',
    });
    expect(notification).toEqual(
      expect.objectContaining({
        level: 'warning',
        code: 'session_invalid',
        message: 'Session expired. Please sign in again.',
        dedupeKey: 'product:reauth_required',
      })
    );
  });

  it('supports dynamic overrides for message and dedupe suffix', () => {
    const notification = createNotificationFromProductState({
      state: 'retryable_limited',
      message: 'Reached pro plan limit. Retry in 12 seconds.',
      code: 'rate_limited',
      dedupeSuffix: 'pro:concurrency',
    });
    expect(notification).toEqual(
      expect.objectContaining({
        code: 'rate_limited',
        message: 'Reached pro plan limit. Retry in 12 seconds.',
        dedupeKey: 'product:retryable_limited:pro:concurrency',
      })
    );
  });
});
