// Unit tests for product-level error mapping.
import { describe, expect, it } from 'vitest';

import {
  type AppError,
  mapErrorToProductStatus,
} from '../mapping/InterviewErrorMapper';

describe('mapErrorToProductStatus', () => {
  it('maps STT permission errors to PermissionDenied', () => {
    const error: AppError = { code: 'permission_denied' };
    expect(mapErrorToProductStatus(error, 'fatal_error')).toBe(
      'permission_denied'
    );
  });

  it('maps AI provider failures to RetryableError', () => {
    const error: AppError = { code: 'retryable' };
    expect(mapErrorToProductStatus(error, 'fatal_error')).toBe(
      'retryable_error'
    );
  });

  it('maps missing configuration to ProviderNotConfigured', () => {
    const error: AppError = { code: 'provider_not_configured' };
    expect(mapErrorToProductStatus(error, 'fatal_error')).toBe(
      'provider_not_configured'
    );
  });

  it('maps fatal errors to FatalError', () => {
    const error: AppError = { code: 'fatal' };
    expect(mapErrorToProductStatus(error, 'retryable_error')).toBe(
      'fatal_error'
    );
  });
});
