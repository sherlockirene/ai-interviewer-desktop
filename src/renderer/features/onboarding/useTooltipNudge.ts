import { useEffect } from 'react';

/**
 * Nudge the Joyride floater inside the viewport if it overflows any edge.
 * Does NOT reset Popper's transform — reads current boundingBox directly
 * and applies incremental correction only when needed.
 */
export function useTooltipNudge(margin = 8) {
  useEffect(() => {
    let cancelled = false;
    let raf2 = 0;

    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        if (cancelled) return;

        const floater = document.querySelector('.react-joyride__floater') as HTMLElement | null;
        if (!floater) return;

        const rect = floater.getBoundingClientRect();
        const vw = window.innerWidth;
        const vh = window.innerHeight;

        let dx = 0;
        let dy = 0;

        if (rect.left < margin) dx = margin - rect.left;
        else if (rect.right > vw - margin) dx = vw - margin - rect.right;

        if (rect.top < margin) dy = margin - rect.top;
        else if (rect.bottom > vh - margin) dy = vh - margin - rect.bottom;

        if (dx !== 0 || dy !== 0) {
          // Parse existing transform to add incrementally
          const match = floater.style.transform.match(/translate\(([-\d.]+)px,\s*([-\d.]+)px\)/);
          const prevX = match ? Number.parseFloat(match[1]) : 0;
          const prevY = match ? Number.parseFloat(match[2]) : 0;
          floater.style.transform = `translate(${prevX + dx}px, ${prevY + dy}px)`;
        }
      });
    });

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
    };
  });
}
