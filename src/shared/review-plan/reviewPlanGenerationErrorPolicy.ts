// Pure error predicates for review-plan generation stage classification.

export type ReviewPlanProviderConfigurationCode =
  | 'provider_not_configured'
  | 'provider_source_not_selected';

export type ReviewPlanProviderConfigurationError = {
  code: ReviewPlanProviderConfigurationCode;
  phase: 'selection';
};

type StructuredError = {
  code?: unknown;
  phase?: unknown;
  cause?: unknown;
  __generateAnswerStageError?: unknown;
};

const isStructuredError = (value: unknown): value is StructuredError =>
  typeof value === 'object' && value !== null;

const readStructuredStageError = (
  error: unknown,
  inheritedPhase?: string
): { code: string; phase: string } | null => {
  if (!isStructuredError(error)) return null;

  const ownPhase = typeof error.phase === 'string' ? error.phase : undefined;
  const phase = inheritedPhase ?? ownPhase;
  if (error.__generateAnswerStageError === true && 'cause' in error) {
    return readStructuredStageError(error.cause, phase);
  }

  return typeof error.code === 'string' && phase
    ? { code: error.code, phase }
    : null;
};

/**
 * Returns true only for provider/model selection failures before a provider
 * request starts. Messages alone are intentionally not considered.
 */
export const isReviewPlanProviderConfigurationError = (
  error: unknown
): error is ReviewPlanProviderConfigurationError => {
  const structured = readStructuredStageError(error);
  return (
    structured?.phase === 'selection' &&
    (structured.code === 'provider_not_configured' ||
      structured.code === 'provider_source_not_selected')
  );
};
