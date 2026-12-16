// 面试官出题面板的窗口内拖动，展开和收起共享位置。
import { type MouseEvent, useEffect, useRef, useState } from 'react';

/** 可见窗口中的面板坐标。 */
interface Position {
  x: number;
  y: number;
}

/** 跟踪非交互区域的拖动并在面板尺寸或窗口改变时保持可见。 */
export function useQuestionAssistantDrag() {
  const ref = useRef<HTMLDivElement>(null);
  const cleanup = useRef<(() => void) | undefined>(undefined);
  const [position, setPosition] = useState<Position>();
  useEffect(() => () => cleanup.current?.(), []);
  useEffect(() => {
    const panel = ref.current;
    if (!panel) return;
    const adjust = () => {
      const rect = panel.getBoundingClientRect();
      setPosition(current => {
        if (!current) return current;
        const x = Math.max(
          0,
          Math.min(current.x, window.innerWidth - rect.width)
        );
        const y = Math.max(
          0,
          Math.min(current.y, window.innerHeight - rect.height)
        );
        return x === current.x && y === current.y ? current : { x, y };
      });
    };
    const observer =
      typeof ResizeObserver === 'undefined'
        ? undefined
        : new ResizeObserver(adjust);
    observer?.observe(panel);
    window.addEventListener('resize', adjust);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', adjust);
    };
  }, []);
  const onMouseDown = (event: MouseEvent<HTMLDivElement>) => {
    if (
      event.button !== 0 ||
      !ref.current ||
      (event.target as HTMLElement).closest(
        'button, label, select, input, textarea, a, [contenteditable="true"]'
      )
    )
      return;
    event.preventDefault();
    cleanup.current?.();
    const rect = ref.current.getBoundingClientRect();
    const startX = event.clientX;
    const startY = event.clientY;
    const move = (next: globalThis.MouseEvent) =>
      setPosition({
        x: Math.max(
          0,
          Math.min(
            rect.left + next.clientX - startX,
            window.innerWidth - rect.width
          )
        ),
        y: Math.max(
          0,
          Math.min(
            rect.top + next.clientY - startY,
            window.innerHeight - rect.height
          )
        ),
      });
    const stop = () => {
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mouseup', stop);
      cleanup.current = undefined;
    };
    cleanup.current = stop;
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', stop);
  };
  return { ref, position, onMouseDown };
}
