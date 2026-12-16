import { describe, expect, it } from 'vitest';

import { isReviewPlanProviderConfigurationError } from '../reviewPlanGenerationErrorPolicy';

describe('reviewPlanGenerationErrorPolicy', () => {
  it('recognizes provider configuration errors from selection stage', () => {
    expect(
      isReviewPlanProviderConfigurationError({
        code: 'provider_not_configured',
        phase: 'selection',
      })
    ).toBe(true);
    expect(
      isReviewPlanProviderConfigurationError({
        code: 'provider_source_not_selected',
        phase: 'selection',
      })
    ).toBe(true);
  });

  it('does not classify provider-call failures or unstructured messages as configuration errors', () => {
    expect(
      isReviewPlanProviderConfigurationError({
        code: 'provider_not_configured',
        phase: 'provider_call',
      })
    ).toBe(false);
    expect(
      isReviewPlanProviderConfigurationError({
        code: 'provider_not_configured',
        message: 'provider_not_configured',
      })
    ).toBe(false);
  });
});
