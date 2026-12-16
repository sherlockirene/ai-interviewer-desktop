import { describe, expect, it } from 'vitest';
import { getStageGuidePlacement } from '../stageGuidePlacement';

describe('getStageGuidePlacement', () => {
  it('keeps a wide report callout above the software on a portrait viewport', () => {
    const placement = getStageGuidePlacement(
      { x: 320, y: 100, width: 1280, height: 800 },
      { left: 24, top: 426, width: 677, height: 423 },
      { width: 725, height: 1280 },
      { width: 300, height: 180 }
    );
    const scale = 677 / 1600;
    const target = {
      x: 24 + 320 * scale,
      y: 426 + 100 * scale,
      width: 1280 * scale,
      height: 800 * scale,
    };

    expect(placement.side).toBe('top');
    expect(placement.left + 300).toBeLessThanOrEqual(725 - 16);
    expect(placement.top + 180).toBeLessThanOrEqual(target.y - 18);
  });

  it('uses the dimmed navigation rail beside the report on a landscape viewport', () => {
    const placement = getStageGuidePlacement(
      { x: 320, y: 60, width: 1280, height: 880 },
      { left: 96, top: 35, width: 1248, height: 780 },
      { width: 1440, height: 900 },
      { width: 300, height: 190 }
    );
    const targetLeft = 96 + 320 * (1248 / 1600);

    expect(placement.side).toBe('left');
    expect(placement.left + 300).toBeLessThanOrEqual(targetLeft - 18);
  });

  it('keeps a compact target callout beside the highlight', () => {
    const placement = getStageGuidePlacement(
      { x: 850, y: 500, width: 100, height: 80 },
      { left: 24, top: 426, width: 677, height: 423 },
      { width: 725, height: 1280 },
      { width: 300, height: 180 }
    );

    expect(placement.side).toBe('left');
    expect(placement.left + 300).toBeLessThanOrEqual(
      24 + 850 * (677 / 1600) - 18
    );
  });
});
