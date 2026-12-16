import { useEffect } from 'react';

const BASELINE_HEIGHT = 1440; // UI 设计基准为 1440p 物理像素高度

export function calcScale(): number {
  const cssHeight = window.screen.height;
  if (!Number.isFinite(cssHeight) || cssHeight <= 0) return 1;
  const dpr = window.devicePixelRatio || 1;
  // return (cssHeight * dpr) / BASELINE_HEIGHT;
  return Math.max(1, cssHeight / BASELINE_HEIGHT); 
}

export function useResolutionScale(): void {
  useEffect(() => {
    const apply = () => {
      const scale = calcScale();
      document.documentElement.style.setProperty(
        '--scale-factor',
        String(scale),
      );
    };
    apply();

    // 窗口移动/缩放时重新计算
    window.addEventListener('resize', apply);
    return () => window.removeEventListener('resize', apply);
  }, []);
}
