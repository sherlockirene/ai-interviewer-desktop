// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { computeDockVisualLayout } from '../dockLayout';

function expectNoOverlappingNodes(
  layout: ReturnType<typeof computeDockVisualLayout>
): void {
  for (let index = 1; index < layout.items.length; index += 1) {
    const previous = layout.items[index - 1];
    const current = layout.items[index];
    const requiredGap = (previous.slotWidth + current.slotWidth) / 2;

    expect(current.centerX - previous.centerX).toBeGreaterThanOrEqual(
      requiredGap - 0.0001
    );
  }
}

describe('computeDockVisualLayout', () => {
  it('keeps every affected node at or above its original scale', () => {
    const layout = computeDockVisualLayout({
      itemCount: 7,
      pointerX: 120,
      resolvedIndex: 3,
      viewportWidth: 320,
    });

    for (const item of layout.items) {
      expect(item.scale).toBeGreaterThanOrEqual(1);
      expect(item.slotWidth).toBeGreaterThanOrEqual(layout.baseSlotPx);
    }
  });

  it('expands spacing with damping instead of full visual scale', () => {
    const layout = computeDockVisualLayout({
      itemCount: 5,
      pointerX: 130,
      resolvedIndex: 2,
      viewportWidth: 260,
      baseSlotPx: 20,
    });
    const base = computeDockVisualLayout({
      itemCount: 5,
      pointerX: null,
      resolvedIndex: null,
      viewportWidth: 260,
      baseSlotPx: 20,
    });
    const center = layout.items[2];
    const left = layout.items[1];
    const right = layout.items[3];

    expect(center.scale).toBeGreaterThan(left.scale);
    expect(left.scale).toBeGreaterThan(1);
    expect(right.scale).toBeGreaterThan(1);
    expect(center.slotWidth).toBeGreaterThan(20);
    expect(center.slotWidth).toBeLessThan(20 * center.scale);
    expect(left.slotWidth).toBeGreaterThan(20);
    expect(left.slotWidth).toBeLessThan(20 * left.scale);
    expect(right.slotWidth).toBeGreaterThan(20);
    expect(right.slotWidth).toBeLessThan(20 * right.scale);
    expect(layout.totalWidth).toBeGreaterThan(base.baseTotalWidth);
    const expandedCenterGap =
      (layout.items[2]?.centerX ?? 0) - (layout.items[1]?.centerX ?? 0);
    const baseCenterGap =
      (base.items[2]?.centerX ?? 0) - (base.items[1]?.centerX ?? 0);
    expect(expandedCenterGap).toBeGreaterThan(baseCenterGap);
    expect(expandedCenterGap).toBeLessThanOrEqual(baseCenterGap * 1.4);
  });

  it('moves smoothly without anchoring layout to discrete resolved index', () => {
    const leftOfBoundary = computeDockVisualLayout({
      itemCount: 7,
      pointerX: 149,
      resolvedIndex: 2,
      viewportWidth: 320,
      alignment: 'center',
    });
    const rightOfBoundary = computeDockVisualLayout({
      itemCount: 7,
      pointerX: 151,
      resolvedIndex: 3,
      viewportWidth: 320,
      alignment: 'center',
    });

    expect(Math.abs(rightOfBoundary.left - leftOfBoundary.left)).toBeLessThan(
      4
    );
    expect(
      Math.abs(rightOfBoundary.totalWidth - leftOfBoundary.totalWidth)
    ).toBeLessThan(4);
  });

  it('uses pointer position to interpolate neighboring node scale continuously', () => {
    const base = computeDockVisualLayout({
      itemCount: 7,
      pointerX: null,
      resolvedIndex: null,
      viewportWidth: 320,
      alignment: 'center',
      baseSlotPx: 20,
    });
    const secondCenter = base.items[2]?.centerX ?? 0;
    const thirdCenter = base.items[3]?.centerX ?? 0;
    const atSecond = computeDockVisualLayout({
      itemCount: 7,
      pointerX: secondCenter,
      resolvedIndex: 2,
      viewportWidth: 320,
      alignment: 'center',
      baseSlotPx: 20,
    });
    const movingTowardThird = computeDockVisualLayout({
      itemCount: 7,
      pointerX: (secondCenter + thirdCenter) / 2,
      resolvedIndex: 2,
      viewportWidth: 320,
      alignment: 'center',
      baseSlotPx: 20,
    });

    expect(movingTowardThird.items[2]?.scale).toBeLessThan(
      atSecond.items[2]?.scale ?? 0
    );
    expect(movingTowardThird.items[2]?.scale).toBeGreaterThan(1);
    expect(movingTowardThird.items[3]?.scale).toBeGreaterThan(
      atSecond.items[3]?.scale ?? 0
    );
    expect(movingTowardThird.items[3]?.scale).toBeGreaterThan(1);
  });

  it('centers the baseline dock when alignment is center and no hover exists', () => {
    const layout = computeDockVisualLayout({
      itemCount: 3,
      pointerX: null,
      resolvedIndex: null,
      viewportWidth: 300,
      alignment: 'center',
      baseSlotPx: 20,
      safePaddingPx: 8,
    });

    expect(layout.left).toBeCloseTo((300 - 60) / 2, 4);
    expect(layout.items[0].centerX).toBeCloseTo(130, 4);
  });

  it('left-aligns the baseline dock when alignment is start', () => {
    const layout = computeDockVisualLayout({
      itemCount: 3,
      pointerX: null,
      resolvedIndex: null,
      viewportWidth: 300,
      alignment: 'start',
      baseSlotPx: 20,
      safePaddingPx: 8,
    });

    expect(layout.left).toBe(8);
    expect(layout.items[0].centerX).toBe(18);
  });

  it('keeps the expanded dock inside the right safe edge', () => {
    const layout = computeDockVisualLayout({
      itemCount: 7,
      pointerX: 292,
      resolvedIndex: 6,
      viewportWidth: 300,
      alignment: 'center',
      baseSlotPx: 20,
      safePaddingPx: 8,
    });

    expect(layout.left + layout.totalWidth).toBeLessThanOrEqual(292);
    expect(layout.items[6].scale).toBeGreaterThanOrEqual(1);
  });

  it('keeps the expanded dock inside the left safe edge', () => {
    const layout = computeDockVisualLayout({
      itemCount: 7,
      pointerX: 8,
      resolvedIndex: 0,
      viewportWidth: 300,
      alignment: 'center',
      baseSlotPx: 20,
      safePaddingPx: 8,
    });

    expect(layout.left).toBeGreaterThanOrEqual(8);
    expect(layout.items[0].scale).toBeGreaterThanOrEqual(1);
  });

  it('keeps the expanded dock inside the right safe edge', () => {
    const base = computeDockVisualLayout({
      itemCount: 7,
      pointerX: null,
      resolvedIndex: null,
      viewportWidth: 320,
      alignment: 'center',
      baseSlotPx: 20,
      safePaddingPx: 8,
    });
    const rightEdgeHover = computeDockVisualLayout({
      itemCount: 7,
      pointerX: base.left + base.baseTotalWidth - 2,
      resolvedIndex: 6,
      viewportWidth: 320,
      alignment: 'center',
      baseSlotPx: 20,
      safePaddingPx: 8,
    });

    expect(rightEdgeHover.totalWidth).toBeGreaterThan(base.baseTotalWidth);
    expect(rightEdgeHover.left + rightEdgeHover.totalWidth).toBeLessThanOrEqual(
      320 - 8
    );
  });

  it('changes expanded width smoothly while sliding across the dock', () => {
    const base = computeDockVisualLayout({
      itemCount: 7,
      pointerX: null,
      resolvedIndex: null,
      viewportWidth: 320,
      alignment: 'center',
      baseSlotPx: 20,
      safePaddingPx: 8,
    });

    const hoverIndexes = [0, 1, 2, 3, 4, 5, 6];

    for (const resolvedIndex of hoverIndexes) {
      const layout = computeDockVisualLayout({
        itemCount: 7,
        pointerX: base.items[resolvedIndex]?.centerX ?? null,
        resolvedIndex,
        viewportWidth: 320,
        alignment: 'center',
        baseSlotPx: 20,
        safePaddingPx: 8,
      });

      expect(layout.totalWidth).toBeGreaterThanOrEqual(base.baseTotalWidth);
      expect(layout.left).toBeGreaterThanOrEqual(8);
      expect(layout.left + layout.totalWidth).toBeLessThanOrEqual(312);
    }
  });

  it('keeps the expanded dock inside the left safe edge', () => {
    const base = computeDockVisualLayout({
      itemCount: 7,
      pointerX: null,
      resolvedIndex: null,
      viewportWidth: 320,
      alignment: 'center',
      baseSlotPx: 20,
      safePaddingPx: 8,
    });
    const leftEdgeHover = computeDockVisualLayout({
      itemCount: 7,
      pointerX: base.left + 2,
      resolvedIndex: 0,
      viewportWidth: 320,
      alignment: 'center',
      baseSlotPx: 20,
      safePaddingPx: 8,
    });
    expect(leftEdgeHover.totalWidth).toBeGreaterThan(base.baseTotalWidth);
    expect(leftEdgeHover.left).toBeGreaterThanOrEqual(8);
  });

  it('keeps the left edge anchored while the right edge shrinks near the end', () => {
    const base = computeDockVisualLayout({
      itemCount: 9,
      pointerX: null,
      resolvedIndex: null,
      viewportWidth: 360,
      alignment: 'center',
      baseSlotPx: 20,
      safePaddingPx: 8,
    });
    const rightStableBoundary = computeDockVisualLayout({
      itemCount: 9,
      pointerX: base.items[6]?.centerX ?? 0,
      resolvedIndex: 6,
      viewportWidth: 360,
      alignment: 'center',
      baseSlotPx: 20,
      safePaddingPx: 8,
    });
    const rightEdge = computeDockVisualLayout({
      itemCount: 9,
      pointerX: base.items[8]?.centerX ?? 0,
      resolvedIndex: 8,
      viewportWidth: 360,
      alignment: 'center',
      baseSlotPx: 20,
      safePaddingPx: 8,
    });

    expect(rightEdge.totalWidth).toBeLessThan(rightStableBoundary.totalWidth);
    expect(rightEdge.left).toBeCloseTo(rightStableBoundary.left, 4);
    expect(rightEdge.left + rightEdge.totalWidth).toBeLessThan(
      rightStableBoundary.left + rightStableBoundary.totalWidth
    );
  });

  it('keeps the right edge anchored while the left edge shrinks near the start', () => {
    const base = computeDockVisualLayout({
      itemCount: 9,
      pointerX: null,
      resolvedIndex: null,
      viewportWidth: 360,
      alignment: 'center',
      baseSlotPx: 20,
      safePaddingPx: 8,
    });
    const leftStableBoundary = computeDockVisualLayout({
      itemCount: 9,
      pointerX: base.items[2]?.centerX ?? 0,
      resolvedIndex: 2,
      viewportWidth: 360,
      alignment: 'center',
      baseSlotPx: 20,
      safePaddingPx: 8,
    });
    const leftEdge = computeDockVisualLayout({
      itemCount: 9,
      pointerX: base.items[0]?.centerX ?? 0,
      resolvedIndex: 0,
      viewportWidth: 360,
      alignment: 'center',
      baseSlotPx: 20,
      safePaddingPx: 8,
    });

    expect(leftEdge.totalWidth).toBeLessThan(leftStableBoundary.totalWidth);
    expect(leftEdge.left + leftEdge.totalWidth).toBeCloseTo(
      leftStableBoundary.left + leftStableBoundary.totalWidth,
      4
    );
    expect(leftEdge.left).toBeGreaterThan(leftStableBoundary.left);
  });

  it('keeps right-side unaffected nodes fixed while moving within the left stable boundary node', () => {
    const leftSidePointer = computeDockVisualLayout({
      itemCount: 9,
      pointerX: 471.74,
      resolvedIndex: 2,
      viewportWidth: 1029.99,
      alignment: 'center',
      baseSlotPx: 20,
      safePaddingPx: 8,
    });
    const rightSidePointer = computeDockVisualLayout({
      itemCount: 9,
      pointerX: 475.13,
      resolvedIndex: 2,
      viewportWidth: 1029.99,
      alignment: 'center',
      baseSlotPx: 20,
      safePaddingPx: 8,
    });

    for (const index of [5, 6, 7, 8]) {
      expect(rightSidePointer.items[index]?.centerX).toBeCloseTo(
        leftSidePointer.items[index]?.centerX ?? 0,
        4
      );
    }
  });

  it('keeps left-side unaffected nodes fixed while moving within the right stable boundary node', () => {
    const base = computeDockVisualLayout({
      itemCount: 9,
      pointerX: null,
      resolvedIndex: null,
      viewportWidth: 360,
      alignment: 'center',
      baseSlotPx: 20,
      safePaddingPx: 8,
    });
    const leftSidePointer = computeDockVisualLayout({
      itemCount: 9,
      pointerX: (base.items[6]?.centerX ?? 0) - 3,
      resolvedIndex: 6,
      viewportWidth: 360,
      alignment: 'center',
      baseSlotPx: 20,
      safePaddingPx: 8,
    });
    const rightSidePointer = computeDockVisualLayout({
      itemCount: 9,
      pointerX: (base.items[6]?.centerX ?? 0) + 3,
      resolvedIndex: 6,
      viewportWidth: 360,
      alignment: 'center',
      baseSlotPx: 20,
      safePaddingPx: 8,
    });

    for (const index of [0, 1, 2, 3]) {
      expect(rightSidePointer.items[index]?.centerX).toBeCloseTo(
        leftSidePointer.items[index]?.centerX ?? 0,
        4
      );
    }
  });

  it('keeps both-side unaffected nodes fixed while moving through the middle dock area', () => {
    const cases = [
      {
        resolvedIndex: 3,
        stableIndexes: [0, 6, 7, 8],
      },
      {
        resolvedIndex: 4,
        stableIndexes: [0, 1, 7, 8],
      },
      {
        resolvedIndex: 5,
        stableIndexes: [0, 1, 2, 8],
      },
    ];

    for (const testCase of cases) {
      const baselineCenter = 411.995 + testCase.resolvedIndex * 20 + 10;
      const leftSidePointer = computeDockVisualLayout({
        itemCount: 9,
        pointerX: baselineCenter - 3,
        resolvedIndex: testCase.resolvedIndex,
        viewportWidth: 1029.99,
        alignment: 'center',
        baseSlotPx: 20,
        safePaddingPx: 8,
      });
      const rightSidePointer = computeDockVisualLayout({
        itemCount: 9,
        pointerX: baselineCenter + 3,
        resolvedIndex: testCase.resolvedIndex,
        viewportWidth: 1029.99,
        alignment: 'center',
        baseSlotPx: 20,
        safePaddingPx: 8,
      });

      for (const index of testCase.stableIndexes) {
        expect(rightSidePointer.items[index]?.centerX).toBeCloseTo(
          leftSidePointer.items[index]?.centerX ?? 0,
          4
        );
      }
    }
  });

  it('keeps the expanded dock bounds exactly stable in the full middle window', () => {
    const base = computeDockVisualLayout({
      itemCount: 9,
      pointerX: null,
      resolvedIndex: null,
      viewportWidth: 1029.99,
      alignment: 'center',
      baseSlotPx: 20,
      safePaddingPx: 8,
    });
    const reference = computeDockVisualLayout({
      itemCount: 9,
      pointerX: (base.items[4]?.centerX ?? 0) - 6,
      resolvedIndex: 4,
      viewportWidth: 1029.99,
      alignment: 'center',
      baseSlotPx: 20,
      safePaddingPx: 8,
    });

    for (const resolvedIndex of [2, 3, 4, 5, 6]) {
      const center = base.items[resolvedIndex]?.centerX ?? 0;
      for (const pointerX of [center - 8, center, center + 8]) {
        const layout = computeDockVisualLayout({
          itemCount: 9,
          pointerX,
          resolvedIndex,
          viewportWidth: 1029.99,
          alignment: 'center',
          baseSlotPx: 20,
          safePaddingPx: 8,
        });

        expect(layout.left).toBeCloseTo(reference.left, 4);
        expect(layout.totalWidth).toBeCloseTo(reference.totalWidth, 4);
        expect(layout.left + layout.totalWidth).toBeCloseTo(
          reference.left + reference.totalWidth,
          4
        );
      }
    }
  });

  it('shrinks only the missing side near the dock endpoints', () => {
    const base = computeDockVisualLayout({
      itemCount: 9,
      pointerX: null,
      resolvedIndex: null,
      viewportWidth: 1029.99,
      alignment: 'center',
      baseSlotPx: 20,
      safePaddingPx: 8,
    });
    const stable = computeDockVisualLayout({
      itemCount: 9,
      pointerX: base.items[4]?.centerX ?? 0,
      resolvedIndex: 4,
      viewportWidth: 1029.99,
      alignment: 'center',
      baseSlotPx: 20,
      safePaddingPx: 8,
    });

    for (const resolvedIndex of [0, 1]) {
      const layout = computeDockVisualLayout({
        itemCount: 9,
        pointerX: base.items[resolvedIndex]?.centerX ?? 0,
        resolvedIndex,
        viewportWidth: 1029.99,
        alignment: 'center',
        baseSlotPx: 20,
        safePaddingPx: 8,
      });

      expect(layout.left + layout.totalWidth).toBeCloseTo(
        stable.left + stable.totalWidth,
        4
      );
      expect(layout.left).toBeGreaterThan(stable.left);
    }

    for (const resolvedIndex of [7, 8]) {
      const layout = computeDockVisualLayout({
        itemCount: 9,
        pointerX: base.items[resolvedIndex]?.centerX ?? 0,
        resolvedIndex,
        viewportWidth: 1029.99,
        alignment: 'center',
        baseSlotPx: 20,
        safePaddingPx: 8,
      });

      expect(layout.left).toBeCloseTo(stable.left, 4);
      expect(layout.left + layout.totalWidth).toBeLessThan(
        stable.left + stable.totalWidth
      );
    }
  });

  it('keeps neighboring nodes separated by their expanded slot widths', () => {
    const cases = [
      { pointerX: 481.07, resolvedIndex: 2 },
      { pointerX: 474.99, resolvedIndex: 2 },
      { pointerX: 514.99, resolvedIndex: 4 },
      { pointerX: 554.99, resolvedIndex: 6 },
      { pointerX: 584.99, resolvedIndex: 8 },
    ];

    for (const testCase of cases) {
      const layout = computeDockVisualLayout({
        itemCount: 9,
        pointerX: testCase.pointerX,
        resolvedIndex: testCase.resolvedIndex,
        viewportWidth: 1029.99,
        alignment: 'center',
        baseSlotPx: 20,
        safePaddingPx: 8,
      });

      expectNoOverlappingNodes(layout);
    }
  });

  it('adds a visible but subtle vertical lift to affected nodes', () => {
    const layout = computeDockVisualLayout({
      itemCount: 7,
      pointerX: 160,
      resolvedIndex: 3,
      viewportWidth: 320,
      alignment: 'center',
    });

    const affected = layout.items.filter(item => item.scale > 1);
    for (const item of affected) {
      expect(item.translateY).toBeLessThanOrEqual(-0.5);
      expect(item.translateY).toBeGreaterThanOrEqual(-4);
    }
    expect(layout.items[3]?.translateY).toBeLessThanOrEqual(-3);
    for (const item of layout.items.filter(item => item.scale === 1)) {
      expect(item.translateY).toBe(0);
    }
  });

  it('keeps visible dot size at least equal to the baseline dot while hovering', () => {
    const baseDotPx = 8;
    const layout = computeDockVisualLayout({
      itemCount: 7,
      pointerX: 160,
      resolvedIndex: 3,
      viewportWidth: 320,
      alignment: 'center',
    });

    for (const item of layout.items) {
      expect(baseDotPx * item.scale).toBeGreaterThanOrEqual(baseDotPx);
    }
  });

  it('limits affected nodes to the configured neighboring count', () => {
    const layout = computeDockVisualLayout({
      itemCount: 9,
      pointerX: 160,
      resolvedIndex: 4,
      viewportWidth: 360,
      alignment: 'center',
    });

    const affected = layout.items.filter(item => item.scale > 1);
    const affectedIndexes = affected.map(item => item.index);

    expect(affectedIndexes).toEqual([2, 3, 4, 5, 6]);
    expect(affected).toHaveLength(5);
  });

  it('keeps the outer affected nodes visibly larger than baseline', () => {
    const base = computeDockVisualLayout({
      itemCount: 9,
      pointerX: null,
      resolvedIndex: null,
      viewportWidth: 360,
      alignment: 'center',
    });
    const layout = computeDockVisualLayout({
      itemCount: 9,
      pointerX: base.items[4]?.centerX ?? 0,
      resolvedIndex: 4,
      viewportWidth: 360,
      alignment: 'center',
    });

    expect(layout.items[2]?.scale).toBeGreaterThanOrEqual(1.35);
    expect(layout.items[6]?.scale).toBeGreaterThanOrEqual(1.35);
  });

  it('keeps a visible proportional glow on every affected node', () => {
    const base = computeDockVisualLayout({
      itemCount: 9,
      pointerX: null,
      resolvedIndex: null,
      viewportWidth: 360,
      alignment: 'center',
    });
    const layout = computeDockVisualLayout({
      itemCount: 9,
      pointerX: base.items[4]?.centerX ?? 0,
      resolvedIndex: 4,
      viewportWidth: 360,
      alignment: 'center',
    });

    for (const item of layout.items.filter(item => item.scale > 1)) {
      expect(item.glowPx).toBeGreaterThanOrEqual(1.2);
      expect((item as { glowOpacity?: number }).glowOpacity).toBeGreaterThanOrEqual(
        0.1
      );
    }
    expect(layout.items[4]?.glowPx).toBeGreaterThan(
      layout.items[3]?.glowPx ?? 0
    );
    expect(
      (layout.items[4] as { glowOpacity?: number } | undefined)?.glowOpacity
    ).toBeGreaterThan(
      (layout.items[3] as { glowOpacity?: number } | undefined)?.glowOpacity ??
        0
    );
  });
});
