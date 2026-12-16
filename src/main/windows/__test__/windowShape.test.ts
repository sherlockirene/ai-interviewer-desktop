import { describe, expect, it } from 'vitest';

import { resolveWindowShape } from '../windowShape';

describe('resolveWindowShape', () => {
  it('builds a rounded native region for a restored window', () => {
    expect(resolveWindowShape(8, 8, false, 2)).toEqual([
      { x: 2, y: 0, width: 4, height: 1 },
      { x: 1, y: 1, width: 6, height: 1 },
      { x: 0, y: 2, width: 8, height: 4 },
      { x: 1, y: 6, width: 6, height: 1 },
      { x: 2, y: 7, width: 4, height: 1 },
    ]);
  });

  it('keeps maximized and zero-radius windows rectangular', () => {
    expect(resolveWindowShape(100, 80, true)).toEqual([
      { x: 0, y: 0, width: 100, height: 80 },
    ]);
    expect(resolveWindowShape(100, 80, false, 0)).toEqual([
      { x: 0, y: 0, width: 100, height: 80 },
    ]);
  });

  it('returns no shape for invalid dimensions', () => {
    expect(resolveWindowShape(0, 80, false)).toEqual([]);
    expect(resolveWindowShape(80, -1, false)).toEqual([]);
  });
});
