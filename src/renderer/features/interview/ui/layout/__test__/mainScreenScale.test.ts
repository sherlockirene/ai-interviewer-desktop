import { describe, expect, it } from 'vitest';

import { resolveMainScreenStartupScale } from '../mainScreenScale';

describe('resolveMainScreenStartupScale', () => {
  it('increases startup scale on high-density displays', () => {
    expect(
      resolveMainScreenStartupScale({
        devicePixelRatio: 2,
        viewportWidth: 1920,
      })
    ).toBeGreaterThan(1);
  });

  it('keeps startup scale at or above baseline on large low-density displays', () => {
    expect(
      resolveMainScreenStartupScale({
        devicePixelRatio: 1,
        viewportWidth: 2560,
      })
    ).toBeGreaterThanOrEqual(1);
  });
});
