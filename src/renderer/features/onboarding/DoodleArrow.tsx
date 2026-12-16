import { useEffect, useState } from 'react';

/**
 * Hand-drawn doodle arrow that points to the tour restart button.
 * Renders inline (no portal) so it stays inside <main>'s CSS zoom context,
 * sharing the same coordinate system as the restart button.
 */
export function DoodleArrow() {
  const ORIG_MAIN =
    'M 110 110 C 230 105, 340 150, 395 275 C 425 345, 360 355, 350 315 C 342 280, 392 275, 420 315 C 450 355, 465 400, 470 440';
  const ORIG_HEAD = 'M 445 405 L 470 440 L 488 365';

  const SCALE = 0.333;
  const STROKE_W = 4;
  const COLOR = 'var(--ui-action)';

  const sc = (d: string) =>
    d.replace(/-?\d+\.?\d*/g, m => (Number.parseFloat(m) * SCALE).toFixed(1));
  const mainD = sc(ORIG_MAIN);
  const headD = sc(ORIG_HEAD);

  const pad = 20;
  const svgW = Math.ceil((488 - 110) * SCALE + pad * 2);
  const svgH = Math.ceil((440 - 110) * SCALE + pad * 2);
  const tipLocalX = (470 - 110) * SCALE + pad;
  const tipLocalY = (440 - 110) * SCALE + pad;

  const [offset, setOffset] = useState<{ x: number; y: number } | null>(null);

  useEffect(() => {
    let rafId: number;

    function tryMeasure() {
      const btn = document.querySelector(
        '[data-testid="tour-restart-button"]'
      ) as HTMLElement | null;
      const main = document.querySelector('main') as HTMLElement | null;
      if (btn && main) {
        const rect = btn.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          const zoom =
            Number.parseFloat(window.getComputedStyle(main).zoom) || 1;
          setOffset({
            x: rect.left / zoom - tipLocalX,
            y: rect.top / zoom - tipLocalY,
          });
          return;
        }
      }
      rafId = requestAnimationFrame(tryMeasure);
    }

    tryMeasure();
    const timeoutId = setTimeout(() => cancelAnimationFrame(rafId), 5000);

    return () => {
      cancelAnimationFrame(rafId);
      clearTimeout(timeoutId);
    };
  }, [tipLocalX, tipLocalY]);

  if (!offset) return null;

  return (
    <svg
      data-testid="doodle-arrow"
      viewBox={`${110 * SCALE - pad} ${110 * SCALE - pad} ${svgW} ${svgH}`}
      width={svgW}
      height={svgH}
      style={{
        position: 'fixed',
        left: offset.x,
        top: offset.y,
        zIndex: 10004,
        pointerEvents: 'none',
        overflow: 'visible',
      }}
    >
      <path
        d={mainD}
        fill="none"
        stroke={COLOR}
        strokeWidth={STROKE_W}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d={headD}
        fill="none"
        stroke={COLOR}
        strokeWidth={STROKE_W}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
