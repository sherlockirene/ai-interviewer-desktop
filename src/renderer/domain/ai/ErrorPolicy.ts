import type { InterviewProductStatus } from '../../application/types/InterviewApplicationTypes';
import type { AiError } from './contracts';

/**
 * Map AI error to product-level status for UI rendering.
 */
export function toProductStatus(error: AiError): InterviewProductStatus {
  // Check for specific error codes first
  if (
    error.code === 'provider_not_configured' ||
    error.code === 'provider_source_not_selected'
  ) {
    return 'provider_not_configured';
  }
  if (error.code === 'fatal') {
    return 'fatal_error';
  }

  switch (error.type) {
    case 'timeout':
      return 'ai_timeout';
    case 'cancelled':
      return 'idle';
    case 'network':
      return 'retryable_error';
    case 'provider':
      return 'provider_error';
    case 'validation':
      return 'provider_error';
    default:
      return 'unknown_error';
  }
}
