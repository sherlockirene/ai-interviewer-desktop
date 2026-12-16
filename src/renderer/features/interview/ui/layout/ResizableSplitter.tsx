import { useCallback, useEffect, useState } from 'react';

interface ResizableSplitterProps {
  initialWidth?: number; // 百分比 0-100
  minWidth?: number;
  maxWidth?: number;
  onWidthChange?: (widthPercent: number) => void;
}

export const ResizableSplitter: React.FC<ResizableSplitterProps> = ({
  initialWidth = 20,
  minWidth = 15,
  maxWidth = 40,
  onWidthChange,
}) => {
  const [isDragging, setIsDragging] = useState(false);
  const [width, setWidth] = useState(initialWidth);

  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const handleMouseUp = useCallback(() => {
    setIsDragging(false);
  }, []);

  const handleMouseMove = useCallback(
    (e: MouseEvent) => {
      if (!isDragging) return;

      // Calculate width as percentage of viewport
      // This works regardless of zoom level since both values are in the same coordinate space
      const newWidthPercent = (e.clientX / window.innerWidth) * 100;
      const clampedWidth = Math.max(
        minWidth,
        Math.min(maxWidth, newWidthPercent)
      );

      setWidth(clampedWidth);
      onWidthChange?.(clampedWidth);
    },
    [isDragging, minWidth, maxWidth, onWidthChange]
  );

  useEffect(() => {
    if (isDragging) {
      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
      document.body.style.cursor = 'col-resize';
      document.body.style.userSelect = 'none';
    }
    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };
  }, [isDragging, handleMouseMove, handleMouseUp]);

  return (
    <div
      onMouseDown={handleMouseDown}
      className={[
        'relative cursor-col-resize transition-colors',
        'flex items-center justify-center px-2.5',
        isDragging ? 'bg-[var(--ui-surface-raised)]' : 'bg-transparent',
      ].join(' ')}
      style={{
        touchAction: 'none',
        width: '12px', // 更宽的触发区域
        marginLeft: '-6px', // 向两侧延伸
        marginRight: '-6px',
      }}
      data-resizable-splitter
      data-dragging={isDragging}
    >
      {/* 可见的分隔线 */}
      <div
        className={[
          'h-8 w-1 rounded-full',
          isDragging
            ? 'bg-[var(--ui-surface-raised)]'
            : 'bg-[var(--ui-surface-raised)]',
        ].join(' ')}
      />
    </div>
  );
};

export default ResizableSplitter;
