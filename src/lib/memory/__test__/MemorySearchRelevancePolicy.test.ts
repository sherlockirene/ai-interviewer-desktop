import { describe, expect, it } from 'vitest';

import { evaluateMemorySearchRelevance } from '../search/MemorySearchRelevancePolicy';

describe('evaluateMemorySearchRelevance', () => {
  const policy = {
    minimumScore: 0.47,
  };

  it('keeps individually qualified high-score candidates even when their scores are close', () => {
    const results = evaluateMemorySearchRelevance(
      [
        ['top', 0.9],
        ['second', 0.899],
        ['third', 0.898],
      ],
      policy,
      3
    );

    expect(results.candidates).toEqual([
      ['top', 0.9],
      ['second', 0.899],
      ['third', 0.898],
    ]);
    expect(results.rejectionReason).toBeUndefined();
  });

  it('filters each candidate below the absolute floor and preserves order up to topK', () => {
    const results = evaluateMemorySearchRelevance(
      [
        ['strong', 0.82],
        ['near-floor', 0.47],
        ['below-floor', 0.469],
        ['also-below-floor', 0.2],
      ],
      policy,
      2
    );

    expect(results.candidates).toEqual([
      ['strong', 0.82],
      ['near-floor', 0.47],
    ]);
    expect(results.rejectionReason).toBeUndefined();
  });

  it('returns no context when every candidate is below the absolute floor', () => {
    const results = evaluateMemorySearchRelevance(
      [
        ['weak', 0.46],
        ['weaker', 0.39],
      ],
      policy,
      3
    );

    expect(results.candidates).toEqual([]);
    expect(results.rejectionReason).toBe('below_minimum_score');
  });
});
