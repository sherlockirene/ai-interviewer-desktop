// 中文：仅在官网宣传 Story 内展示的指针与点击反馈。
import { MousePointer2 } from 'lucide-react';

export interface ProductStageCursorProps {
  x: number;
  y: number;
  visible: boolean;
  pressing: boolean;
}

export function ProductStageCursor({
  x,
  y,
  visible,
  pressing,
}: ProductStageCursorProps) {
  if (!visible) return null;
  return (
    <div
      aria-hidden="true"
      className="marketing-guide-cursor"
      data-marketing-guide-cursor
      data-pressing={pressing ? 'true' : 'false'}
      style={{ transform: `translate3d(${x}px, ${y}px, 0)` }}
    >
      <span className="marketing-guide-cursor__icon">
        <MousePointer2 size={22} strokeWidth={2.4} />
      </span>
      <span className="marketing-guide-cursor__label">导览</span>
    </div>
  );
}
