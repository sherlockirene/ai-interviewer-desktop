import { describe, expect, it } from 'vitest';

import * as extractionModule from '../index';

describe('extraction index', () => {
  it('does not expose combined extraction compat exports', () => {
    expect('CombinedContextExtractionService' in extractionModule).toBe(
      false
    );
    expect('CombinedExtractionResult' in extractionModule).toBe(false);
    expect('CombinedResumeExtractionResult' in extractionModule).toBe(
      false
    );
    expect('CombinedJobExtractionResult' in extractionModule).toBe(false);
    expect('ContextCompactService' in extractionModule).toBe(false);
  });

  it('does not expose unused extraction service interfaces', () => {
    expect('IResumeExtractionService' in extractionModule).toBe(false);
    expect('IJobDescriptionExtractionService' in extractionModule).toBe(
      false
    );
    expect('ResumeExtractionService' in extractionModule).toBe(false);
    expect('JobDescriptionExtractionService' in extractionModule).toBe(
      false
    );
  });
});
