import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const shimmerCss = readFileSync(new URL('../tourShimmer.css', import.meta.url), 'utf8');

describe('tour shimmer styles', () => {
  it('does not change the target positioning or box dimensions', () => {
    const shimmerRule = shimmerCss.match(/\.tour-shimmer\s*\{([\s\S]*?)\n\}/)?.[1];

    expect(shimmerRule).toBeDefined();
    expect(shimmerRule).not.toMatch(/^\s*position\s*:/m);
    expect(shimmerRule).not.toMatch(/^\s*border\s*:/m);
    expect(shimmerRule).toMatch(/^\s*outline\s*:/m);
  });
});
