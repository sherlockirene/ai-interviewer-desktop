import { describe, expect, it } from 'vitest';
import { parseDocumentPageRange } from '../documentPageRange';

describe('parseDocumentPageRange', () => {
  it('expands, sorts, and deduplicates a user page range', () => {
    expect(parseDocumentPageRange(' 4,2-3,2 ', 5)).toEqual([2, 3, 4]);
  });

  it.each(['', '   ', '0', '6', '3-2', '1,,3', 'not-a-page'])(
    'returns no pages for an invalid or out-of-bounds range: %s',
    pageRange => {
      expect(parseDocumentPageRange(pageRange, 5)).toBeNull();
    }
  );
});
