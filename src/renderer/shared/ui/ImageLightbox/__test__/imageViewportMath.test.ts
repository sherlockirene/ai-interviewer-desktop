import { describe, expect, it } from 'vitest';

import {
  calculateFitScale,
  clampScale,
  stepScale,
} from '../imageViewportMath';

describe('imageViewportMath', () => {
  it('fits a large image into the viewport without changing its ratio', () => {
    expect(calculateFitScale(2000, 1000, 1000, 700)).toBe(0.5);
  });

  it('does not enlarge an image smaller than the viewport', () => {
    expect(calculateFitScale(400, 300, 1000, 700)).toBe(1);
  });

  it('falls back to original size for invalid dimensions', () => {
    expect(calculateFitScale(0, 300, 1000, 700)).toBe(1);
  });

  it('clamps zoom to the supported range', () => {
    expect(clampScale(0.1)).toBe(0.25);
    expect(clampScale(5)).toBe(4);
  });

  it('changes scale in 25 percentage point steps', () => {
    expect(stepScale(1, 1)).toBe(1.25);
    expect(stepScale(1, -1)).toBe(0.75);
  });
});
