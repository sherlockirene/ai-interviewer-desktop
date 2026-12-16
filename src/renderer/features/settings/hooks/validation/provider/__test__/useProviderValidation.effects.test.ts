import { describe, expect, it } from 'vitest';

import { areAiLastValidatedAtEqual } from '../useProviderValidation.effects';

describe('areAiLastValidatedAtEqual', () => {
  it('treats null and missing values as equal', () => {
    expect(
      areAiLastValidatedAtEqual(
        {
          openai: null,
          ollama: 1,
        },
        {
          ollama: 1,
        }
      )
    ).toBe(true);
  });

  it('returns false when timestamp changed', () => {
    expect(
      areAiLastValidatedAtEqual(
        {
          openai: 100,
        },
        {
          openai: 200,
        }
      )
    ).toBe(false);
  });
});
