// @vitest-environment jsdom
import { createRoot } from 'react-dom/client';
import { act } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { LoadingIndicator } from '../LoadingIndicator';

const mountedRoots: ReturnType<typeof createRoot>[] = [];

afterEach(() => {
  for (const root of mountedRoots.splice(0)) {
    act(() => {
      root.unmount();
    });
  }
  document.body.innerHTML = '';
});

/**
 * InterviewReplayListItem root <div> dimension classes:
 *   'group relative min-h-[52px] overflow-hidden rounded-lg px-3 py-2.5 transition'
 */
const ITEM_DIMENSION_CLASSES = [
  'min-h-[52px]',
  'overflow-hidden',
  'rounded-lg',
  'px-3',
  'py-2.5',
] as const;

describe('LoadingIndicator', () => {
  describe('shimmer shape="item" dimension parity', () => {
    it.each(ITEM_DIMENSION_CLASSES)(
      'shimmer element has "%s" (same as real item)',
      (cls) => {
        const container = document.createElement('div');
        document.body.appendChild(container);
        const root = createRoot(container);
        mountedRoots.push(root);

        act(() => {
          root.render(
            <LoadingIndicator variant="shimmer" size="md" shape="item" count={1} />
          );
        });

        const shimmerEl = container.querySelector('[class*="min-h-"]');
        expect(shimmerEl).not.toBeNull();
        expect(shimmerEl?.className).toContain(cls);
      }
    );

    it('shimmer element has w-full', () => {
      const container = document.createElement('div');
      document.body.appendChild(container);
      const root = createRoot(container);
      mountedRoots.push(root);

      act(() => {
        root.render(
          <LoadingIndicator variant="shimmer" size="md" shape="item" count={1} />
        );
      });

      const shimmerEl = container.querySelector('[class*="min-h-"]');
      expect(shimmerEl?.className).toContain('w-full');
    });

    it('shimmer wrapper uses flex-col gap-1.5 w-full', () => {
      const container = document.createElement('div');
      document.body.appendChild(container);
      const root = createRoot(container);
      mountedRoots.push(root);

      act(() => {
        root.render(
          <LoadingIndicator variant="shimmer" size="md" shape="item" count={3} />
        );
      });

      const shimmerEl = container.querySelector('[class*="min-h-"]');
      const wrapper = shimmerEl?.parentElement;
      expect(wrapper?.className).toContain('flex-col');
      expect(wrapper?.className).toContain('gap-1.5');
      expect(wrapper?.className).toContain('w-full');
    });

    it('renders multiple item-shaped shimmers when count > 1', () => {
      const container = document.createElement('div');
      document.body.appendChild(container);
      const root = createRoot(container);
      mountedRoots.push(root);

      act(() => {
        root.render(
          <LoadingIndicator variant="shimmer" size="md" shape="item" count={3} />
        );
      });

      const shimmerItems = container.querySelectorAll('[class*="min-h-"]');
      expect(shimmerItems).toHaveLength(3);
    });
  });

  describe('shimmer shape="item" — InterviewReplayList integration', () => {
    /**
     * InterviewReplayList renders real items as direct children of:
     *   <div class="flex flex-col gap-1.5">   ← items container
     *     <div class="min-h-[52px] ...">item</div>
     *   </div>
     *
     * The shimmer must be rendered INSIDE the same items container so that
     * CSS flex/stretch gives it the same width as real items.
     * Wrapping it in a separate "flex justify-center" container SHRINKS
     * the shimmer to content width.
     */
    it('shimmer items have no justify-center ancestor (which would shrink width)', () => {
      const scrollArea = document.createElement('div');
      scrollArea.className = 'flex-1 overflow-y-auto pr-1';
      document.body.appendChild(scrollArea);
      const root = createRoot(scrollArea);
      mountedRoots.push(root);

      // Correct structure: shimmer bare inside items container, matching InterviewReplayList
      act(() => {
        root.render(
          <div className="flex flex-col gap-1.5">
            <div data-testid="mock-item" className="min-h-[52px] rounded-lg px-3 py-2.5">mock item</div>
            <LoadingIndicator variant="shimmer" size="md" shape="item" count={3} orientation="vertical" bare />
          </div>
        );
      });

      // Find shimmer items specifically (exclude mock item)
      const allMinH = scrollArea.querySelectorAll('[class*="min-h-"]');
      const shimmerItems = Array.from(allMinH).filter(
        el => el.getAttribute('data-testid') !== 'mock-item'
      );
      expect(shimmerItems.length).toBe(3);

      // No ancestor between shimmer item and scrollArea should have justify-center
      const hasJustifyCenterAncestor = (el: Element): boolean => {
        let current: Element | null = el;
        while (current && current !== scrollArea) {
          if (current.className.includes('justify-center')) return true;
          current = current.parentElement;
        }
        return false;
      };

      shimmerItems.forEach(item => {
        expect(hasJustifyCenterAncestor(item)).toBe(false);
      });
    });
  });

  describe('shimmer shape="circle"', () => {
    it('renders circular shimmer elements', () => {
      const container = document.createElement('div');
      document.body.appendChild(container);
      const root = createRoot(container);
      mountedRoots.push(root);

      act(() => {
        root.render(
          <LoadingIndicator variant="shimmer" size="sm" shape="circle" count={5} />
        );
      });

      const circles = container.querySelectorAll('[class*="rounded-full"][class*="ui-surface-raised"]');
      expect(circles.length).toBeGreaterThanOrEqual(5);
    });
  });
});
