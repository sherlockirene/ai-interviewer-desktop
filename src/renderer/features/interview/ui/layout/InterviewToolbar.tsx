// 中文：面试工具栏复用现有窗口和通知操作，透明度按需展开。
import { Blend, Pin, PinOff } from 'lucide-react';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { QUICK_CONTROLS_TEXT } from 'renderer/features/stt';

interface InterviewToolbarProps {
  /** 中文：当前窗口透明度百分比。 */
  opacityPercent: number;
  /** 中文：窗口是否置顶。 */
  isAlwaysOnTop: boolean;
  /** 中文：透明度变更使用现有窗口操作。 */
  onOpacityChange: (value: number) => void;
  /** 中文：切换现有窗口置顶状态。 */
  onToggleAlwaysOnTop: () => void;
  /** 中文：现有通知中心入口。 */
  notification: ReactNode;
  /** 中文：当前会话名称或首页名称。 */
  title?: ReactNode;
}

export function InterviewToolbar({
  opacityPercent,
  isAlwaysOnTop,
  onOpacityChange,
  onToggleAlwaysOnTop,
  notification,
  title,
}: InterviewToolbarProps) {
  const [open, setOpen] = useState(false);
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const keyboard = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !host.current?.contains(event.target))
        setOpen(false);
    };
    window.addEventListener('keydown', keyboard);
    window.addEventListener('pointerdown', outside);
    return () => {
      window.removeEventListener('keydown', keyboard);
      window.removeEventListener('pointerdown', outside);
    };
  }, [open]);
  const pinLabel = isAlwaysOnTop
    ? QUICK_CONTROLS_TEXT.aria.pinOn
    : QUICK_CONTROLS_TEXT.aria.pinOff;
  return (
    <div className="interview-toolbar app-no-drag" data-testid="quick-controls">
      <div className="interview-toolbar__title">{title}</div>
      <div className="interview-toolbar__actions">
        {notification}
        <button
          type="button"
          aria-label={pinLabel}
          title={QUICK_CONTROLS_TEXT.tooltip.pin}
          aria-pressed={isAlwaysOnTop}
          onClick={onToggleAlwaysOnTop}
          data-testid="always-on-top-toggle"
        >
          {isAlwaysOnTop ? <Pin size={16} /> : <PinOff size={16} />}
        </button>
        <div className="interview-toolbar__appearance" ref={host}>
          <button
            type="button"
            data-testid="opacity-toggle"
            aria-label={QUICK_CONTROLS_TEXT.tooltip.transparency}
            title={QUICK_CONTROLS_TEXT.tooltip.transparency}
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            <Blend size={16} />
          </button>
          {open && (
            <div className="interview-toolbar__popover">
              <div>
                <span>{QUICK_CONTROLS_TEXT.tooltip.transparency}</span>
                <span>{opacityPercent}%</span>
              </div>
              <input
                type="range"
                min={60}
                max={100}
                step={1}
                value={opacityPercent}
                aria-label={QUICK_CONTROLS_TEXT.aria.transparency}
                data-testid="opacity-slider"
                onChange={event => onOpacityChange(Number(event.target.value))}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
