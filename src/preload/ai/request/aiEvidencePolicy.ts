import type { UsageEvidenceLevel } from '../usage/aiUsageSettle';

export const resolveSuccessEvidenceLevel = (): UsageEvidenceLevel =>
  'strong';

export const resolveFailureEvidenceLevel = (
  finishReason: 'cancelled' | 'failed' | 'timeout',
  streamOutputObserved: boolean
): UsageEvidenceLevel => {
  if (finishReason === 'cancelled') {
    return streamOutputObserved ? 'weak' : 'none';
  }
  return 'weak';
};
