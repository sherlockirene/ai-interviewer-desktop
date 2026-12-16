import { describe, expect, it } from 'vitest';

import {
  createAiTaskStageError,
  unwrapAiTaskStageError,
} from '../aiTaskFailure';

describe('aiTaskFailure', () => {
  it('unwraps tagged stage failures with phase metadata', () => {
    const cause = new Error('boom');
    const wrapped = createAiTaskStageError('provider_call', cause);

    expect(unwrapAiTaskStageError(wrapped)).toEqual({
      phase: 'provider_call',
      cause,
    });
  });

  it('treats untagged failures as phase-less', () => {
    const cause = new Error('raw-error');

    expect(unwrapAiTaskStageError(cause)).toEqual({
      phase: null,
      cause,
    });
  });
});
