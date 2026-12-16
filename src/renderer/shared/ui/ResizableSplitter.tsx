import * as React from 'react';

export interface ResizableSplitterProps {
  /** 当前左侧宽度百分比 (50-80) */
  leftWidthPercent: number;
  /** 拖拽时回调 */
  onResize: (leftWidthPercent: number) => void;
  /** 拖拽结束回调 */
  onResizeEnd?: () => void;
  /** 最小左侧百分比 (默认 50%) */
  minLeftPercent?: number;
  /** 最大左侧百分比 (默认 80%) */
  maxLeftPercent?: number;
  /** 计算拖动比例时使用的完整分栏容器。 */
  measurementRootRef?: React.RefObject<HTMLElement | null>;
  /** 调用方补充的间距或命中区样式。 */
  className?: string;
}

export const ResizableSplitter = React.memo(function ResizableSplitter({
  leftWidthPercent,
  onResize,
  onResizeEnd,
  minLeftPercent = 50,
  maxLeftPercent = 80,
  measurementRootRef,
  className,
}: ResizableSplitterProps) {
  const [isDragging, setIsDragging] = React.useState(false);
  const startXRef = React.useRef<number>(0);
  const startLeftPercentRef = React.useRef<number>(leftWidthPercent);
  const containerRef = React.useRef<HTMLDivElement>(null);
  const rafIdRef = React.useRef<number | null>(null);
  const pendingPercentRef = React.useRef<number | null>(null);

  const handleMouseDown = React.useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      setIsDragging(true);
      startXRef.current = e.clientX;
      startLeftPercentRef.current = leftWidthPercent;

      // 防止文本选中
      document.body.style.userSelect = 'none';
      document.body.style.cursor = 'col-resize';
    },
    [leftWidthPercent]
  );

  const handleMouseMove = React.useCallback(
    (e: MouseEvent) => {
      if (!isDragging) return;

      // 如果已经有待执行的 RAF，取消它
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
      }

      // 计算新的百分比
      const deltaX = e.clientX - startXRef.current;
      const containerWidth =
        measurementRootRef?.current?.offsetWidth ||
        containerRef.current?.parentElement?.offsetWidth ||
        window.innerWidth;
      const deltaPercent = (deltaX / containerWidth) * 100;

      const newLeftPercent = Math.max(
        minLeftPercent,
        Math.min(maxLeftPercent, startLeftPercentRef.current + deltaPercent)
      );

      // 如果值没变，跳过更新
      if (newLeftPercent === pendingPercentRef.current) return;
      pendingPercentRef.current = newLeftPercent;

      // 使用 RAF 节流
      rafIdRef.current = requestAnimationFrame(() => {
        onResize(newLeftPercent);
        rafIdRef.current = null;
      });
    },
    [isDragging, maxLeftPercent, measurementRootRef, minLeftPercent, onResize]
  );

  const handleMouseUp = React.useCallback(() => {
    if (!isDragging) return;

    // 清理待执行的 RAF
    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    pendingPercentRef.current = null;

    setIsDragging(false);
    document.body.style.userSelect = '';
    document.body.style.cursor = '';
    onResizeEnd?.();
  }, [isDragging, onResizeEnd]);

  React.useEffect(() => {
    if (isDragging) {
      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
    }

    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
      // 清理 RAF
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
    };
  }, [isDragging, handleMouseMove, handleMouseUp]);

  return (
    <div
      ref={containerRef}
      data-resizable-splitter
      data-dragging={isDragging}
      data-left-width-percent={leftWidthPercent}
      className={[
        'w-[2px]',
        'cursor-col-resize',
        'transition-colors duration-150',
        'hover:bg-[var(--ui-neutral-hover)]',
        isDragging ? 'bg-[var(--chart-3)]' : 'bg-[var(--ui-surface-raised)]',
        className ?? '',
      ].join(' ')}
      onMouseDown={handleMouseDown}
      style={{
        willChange: isDragging ? 'transform' : 'auto',
      }}
    />
  );
});
