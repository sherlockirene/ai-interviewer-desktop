import { describe, expect, it } from 'vitest';

import {
  resolveFailureEvidenceLevel,
  resolveSuccessEvidenceLevel,
} from '../request/aiEvidencePolicy';

describe('aiEvidencePolicy', () => {
  it('marks successful AI completion as strong evidence', () => {
    expect(resolveSuccessEvidenceLevel()).toBe('strong');
  });

  it('keeps failed and timeout outcomes as weak evidence', () => {
    expect(resolveFailureEvidenceLevel('failed', false)).toBe('weak');
    expect(resolveFailureEvidenceLevel('timeout', false)).toBe('weak');
  });

  it('uses none for cancelled requests with no observed output', () => {
    expect(resolveFailureEvidenceLevel('cancelled', false)).toBe('none');
  });

  it('uses weak for cancelled requests with observed output', () => {
    expect(resolveFailureEvidenceLevel('cancelled', true)).toBe('weak');
  });
});
