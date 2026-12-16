// Shared extraction error handling to preserve infrastructure error semantics.

import type { AppError } from '../../../shared/appError';

const EXTRACTION_INFRA_ERROR_MARKERS = [
  'provider_not_configured',
  'provider not configured',
  'auth_required',
  'auth required',
  'permission_denied',
  'permission denied',
  'rate_limited',
  'rate limited',
];

/**
 * Keep infrastructure/provider failures visible to upper layers so notification
 * mapping can stay accurate. Only parsing/content failures should fallback.
 */
export const shouldRethrowExtractionError = (
  error: unknown
): error is AppError | Error => {
  if (typeof error !== 'object' || error === null) {
    return false;
  }

  const code = 'code' in error ? (error as { code?: unknown }).code : undefined;
  if (typeof code === 'string') {
    return true;
  }

  const message =
    'message' in error ? (error as { message?: unknown }).message : undefined;
  if (typeof message !== 'string') {
    return false;
  }

  const normalizedMessage = message.toLowerCase();
  for (const marker of EXTRACTION_INFRA_ERROR_MARKERS) {
    if (normalizedMessage.includes(marker)) {
      return true;
    }
  }

  return false;
};
