// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { resolveDockHoverIndex } from '../dockHover';

const rect = (left: number, right: number) => ({
  left,
  right,
  width: right - left,
});

describe('resolveDockHoverIndex', () => {
  it('returns null on the right-side empty track outside node band', () => {
    const markers = [rect(10, 30), rect(44, 64), rect(78, 98)];

    expect(
      resolveDockHoverIndex({
        pointerX: 220,
        markerRects: markers,
        bandMargin: 10,
      })
    ).toBeNull();
  });

  it('returns nearest marker inside node band including gaps', () => {
    const markers = [rect(10, 30), rect(44, 64), rect(78, 98)];

    expect(
      resolveDockHoverIndex({
        pointerX: 40,
        markerRects: markers,
        bandMargin: 10,
      })
    ).toBe(1);
  });

  it('allows a small margin around the first and last marker', () => {
    const markers = [rect(10, 30), rect(44, 64), rect(78, 98)];

    expect(
      resolveDockHoverIndex({
        pointerX: 1,
        markerRects: markers,
        bandMargin: 10,
      })
    ).toBe(0);
    expect(
      resolveDockHoverIndex({
        pointerX: 108,
        markerRects: markers,
        bandMargin: 10,
      })
    ).toBe(2);
  });

  it('returns null when markers are empty or unmeasured', () => {
    expect(
      resolveDockHoverIndex({
        pointerX: 50,
        markerRects: [],
        bandMargin: 10,
      })
    ).toBeNull();
    expect(
      resolveDockHoverIndex({
        pointerX: 50,
        markerRects: [rect(0, 0)],
        bandMargin: 10,
      })
    ).toBeNull();
  });
});
