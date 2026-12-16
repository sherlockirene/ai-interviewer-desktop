// Error helpers for deciding whether a control-plane request can refresh.
import type { AppError } from 'shared/appError';

const REFRESHABLE_REASONS = new Set([
  'token_expired',
  'unauthorized',
  'session_invalid',
]);

export const asAppError = (error: unknown): AppError | null => {
  if (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    typeof (error as AppError).code === 'string'
  ) {
    return error as AppError;
  }
  return null;
};

export const isRefreshableControlPlaneError = (
  error: AppError | undefined
): boolean =>
  !!error &&
  (error.code === 'fatal' || error.code === 'permission_denied') &&
  typeof error.reason === 'string' &&
  REFRESHABLE_REASONS.has(error.reason);
