import { createI18nTextProxy } from 'i18n/proxyText';
import { GripHorizontal, Settings, X } from 'lucide-react';
// Draggable settings popup for teleprompter
import * as React from 'react';
import { createPortal } from 'react-dom';
import type {
  TeleprompterFontSize,
  TeleprompterLineHeight,
} from './useTeleprompterSettings';

const TELEPROMPTER_SETTINGS_POPUP_TEXT_FALLBACK = {
  heading: 'Teleprompter Settings',
  description: 'Configure the teleprompter display.',
  width: {
    label: 'Panel Width',
    unit: 'px',
  },
  fontSize: {
    label: 'Font Size',
    options: {
      sm: 'Small',
      base: 'Medium',
      lg: 'Large',
    },
  },
  lineHeight: {
    label: 'Line Height',
    options: {
      compact: 'Compact',
      comfortable: 'Normal',
      relaxed: 'Relaxed',
    },
  },
  autoScroll: {
    label: 'Auto Scroll',
  },
  scrollSpeed: {
    label: 'Speed',
  },
  repeatScroll: {
    label: 'Repeat Scroll',
  },
  repeatDelay: {
    label: 'Pause',
    unit: 's',
  },
  openSettings: 'Open Settings',
  closeSettings: 'Close Settings',
} as const;

const TELEPROMPTER_SETTINGS_POPUP_TEXT = createI18nTextProxy(
  'interview',
  'teleprompterSettingsPopup',
  TELEPROMPTER_SETTINGS_POPUP_TEXT_FALLBACK
);

// Export for testing
export { TELEPROMPTER_SETTINGS_POPUP_TEXT };

type TeleprompterSettingsPopupProps = {
  width: number;
  fontSize: TeleprompterFontSize;
  lineHeight: TeleprompterLineHeight;
  autoScroll: boolean;
  scrollSpeed: number;
  onWidthChange: (value: number) => void;
  onFontSizeChange: (value: TeleprompterFontSize) => void;
  onLineHeightChange: (value: TeleprompterLineHeight) => void;
  onAutoScrollChange: (value: boolean) => void;
  onScrollSpeedChange: (value: number) => void;
  repeatScroll: boolean;
  repeatDelay: number;
  onRepeatScrollChange: (value: boolean) => void;
  onRepeatDelayChange: (value: number) => void;
};

const fontSizeOptions: { value: TeleprompterFontSize; label: string }[] = [
  { value: 'sm', label: TELEPROMPTER_SETTINGS_POPUP_TEXT.fontSize.options.sm },
  {
    value: 'base',
    label: TELEPROMPTER_SETTINGS_POPUP_TEXT.fontSize.options.base,
  },
  { value: 'lg', label: TELEPROMPTER_SETTINGS_POPUP_TEXT.fontSize.options.lg },
];

const lineHeightOptions: { value: TeleprompterLineHeight; label: string }[] = [
  {
    value: 'compact',
    label: TELEPROMPTER_SETTINGS_POPUP_TEXT.lineHeight.options.compact,
  },
  {
    value: 'comfortable',
    label: TELEPROMPTER_SETTINGS_POPUP_TEXT.lineHeight.options.comfortable,
  },
  {
    value: 'relaxed',
    label: TELEPROMPTER_SETTINGS_POPUP_TEXT.lineHeight.options.relaxed,
  },
];

const POPUP_WIDTH_PX = 256;
const POPUP_VIEWPORT_PADDING_PX = 8;
const POPUP_OPEN_OFFSET_PX = 8;
const POPUP_FALLBACK_HEIGHT_PX = 320;

// Button option component for font size and line height
function OptionButton<T extends string>({
  value,
  currentValue,
  label,
  onChange,
}: {
  value: T;
  currentValue: T;
  label: string;
  onChange: (value: T) => void;
}) {
  const isSelected = currentValue === value;
  return (
    <button
      type="button"
      onClick={() => onChange(value)}
      aria-pressed={isSelected}
      className={[
        'flex-1 min-w-0 rounded-lg px-2 py-2 text-xs font-medium transition',
        'border border-transparent whitespace-nowrap',
        isSelected
          ? 'bg-[var(--ui-selected-surface)] text-[var(--ui-action)] border-[var(--ui-selected-border)]'
          : 'bg-[var(--ui-surface-raised)] text-[var(--ui-text-secondary)] hover:bg-[var(--ui-neutral-hover)]',
      ].join(' ')}
    >
      {label}
    </button>
  );
}

export function TeleprompterSettingsPopup({
  width,
  fontSize,
  lineHeight,
  autoScroll,
  scrollSpeed,
  onWidthChange,
  onFontSizeChange,
  onLineHeightChange,
  onAutoScrollChange,
  onScrollSpeedChange,
  repeatScroll,
  repeatDelay,
  onRepeatScrollChange,
  onRepeatDelayChange,
}: TeleprompterSettingsPopupProps) {
  const [isOpen, setIsOpen] = React.useState(false);
  // Position is initially null, will be set when popup opens based on button position
  const [position, setPosition] = React.useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = React.useState(false);
  const dragStartRef = React.useRef({ x: 0, y: 0, posX: 0, posY: 0 });
  const popupRef = React.useRef<HTMLDivElement>(null);
  const buttonRef = React.useRef<HTMLButtonElement>(null);
  const clampToViewport = React.useCallback(
    (input: { x: number; y: number }) => {
      if (typeof window === 'undefined') return input;
      const maxX = Math.max(
        POPUP_VIEWPORT_PADDING_PX,
        window.innerWidth - POPUP_WIDTH_PX - POPUP_VIEWPORT_PADDING_PX
      );
      const popupHeight =
        popupRef.current?.offsetHeight ?? POPUP_FALLBACK_HEIGHT_PX;
      const maxY = Math.max(
        POPUP_VIEWPORT_PADDING_PX,
        window.innerHeight - popupHeight - POPUP_VIEWPORT_PADDING_PX
      );
      return {
        x: Math.min(Math.max(input.x, POPUP_VIEWPORT_PADDING_PX), maxX),
        y: Math.min(Math.max(input.y, POPUP_VIEWPORT_PADDING_PX), maxY),
      };
    },
    []
  );

  // Toggle popup - calculate position from button when opening
  const togglePopup = () => {
    if (!isOpen) {
      // Calculate position relative to the button
      if (buttonRef.current) {
        const rect = buttonRef.current.getBoundingClientRect();
        const nextPosition = clampToViewport({
          x: rect.left + rect.width / 2 - POPUP_WIDTH_PX / 2,
          y: rect.bottom + POPUP_OPEN_OFFSET_PX, // Below button with offset
        });
        setPosition(nextPosition);
      }
    }
    setIsOpen(prev => !prev);
  };

  // Close popup
  const closePopup = () => setIsOpen(false);

  // Start dragging
  const handleMouseDown = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest('[data-drag-handle]')) {
      setIsDragging(true);
      dragStartRef.current = {
        x: e.clientX,
        y: e.clientY,
        posX: position.x,
        posY: position.y,
      };
      e.preventDefault();
    }
  };

  // Handle drag
  React.useEffect(() => {
    if (!isDragging) return;

    const handleMouseMove = (e: MouseEvent) => {
      const dx = e.clientX - dragStartRef.current.x;
      const dy = e.clientY - dragStartRef.current.y;
      const nextPosition = clampToViewport({
        x: Math.max(0, dragStartRef.current.posX + dx),
        y: Math.max(0, dragStartRef.current.posY + dy),
      });
      setPosition(nextPosition);
    };

    const handleMouseUp = () => {
      setIsDragging(false);
    };

    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);

    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };
  }, [clampToViewport, isDragging]);

  // Click outside to close
  React.useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        popupRef.current &&
        !popupRef.current.contains(target) &&
        buttonRef.current &&
        !buttonRef.current.contains(target)
      ) {
        closePopup();
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  React.useEffect(() => {
    if (!isOpen) return;
    const syncPosition = () => {
      setPosition(current => {
        const next = clampToViewport(current);
        if (next.x === current.x && next.y === current.y) {
          return current;
        }
        return next;
      });
    };
    syncPosition();
    window.addEventListener('resize', syncPosition);
    return () => window.removeEventListener('resize', syncPosition);
  }, [clampToViewport, isOpen]);

  const popupContent = (
    <div
      ref={popupRef}
      data-teleprompter-settings-popup
      className={[
        'fixed z-[100] w-64',
        'bg-[var(--ui-surface-card)] backdrop-blur-sm',
        'rounded-xl border border-[var(--ui-border)]',
        'shadow-2xl',
        'flex flex-col',
      ].join(' ')}
      style={{
        left: `${position.x}px`,
        top: `${position.y}px`,
      }}
    >
      {/* Header with drag handle */}
      <div
        data-drag-handle
        className={[
          'flex items-center justify-between',
          'px-3 py-2 border-b border-[var(--ui-border)]',
          'cursor-move select-none',
          'bg-[var(--ui-surface-raised)] rounded-t-xl',
        ].join(' ')}
        onMouseDown={handleMouseDown}
      >
        <div className="flex items-center gap-2">
          <GripHorizontal className="h-4 w-4 text-[var(--ui-text-subtle)]" />
          <span className="text-xs font-medium text-[var(--ui-text-primary)]">
            {TELEPROMPTER_SETTINGS_POPUP_TEXT.heading}
          </span>
        </div>
        <button
          type="button"
          onClick={closePopup}
          className="p-1 rounded-lg hover:bg-[var(--ui-neutral-hover)] transition"
          aria-label={TELEPROMPTER_SETTINGS_POPUP_TEXT.closeSettings}
        >
          <X className="h-3.5 w-3.5 text-[var(--ui-text-secondary)]" />
        </button>
      </div>

      {/* Content */}
      <div className="p-3 space-y-3 max-h-80 overflow-y-auto custom-scrollbar minimal">
        {/* Font Size */}
        <div className="space-y-1.5">
          <span className="text-[length:var(--ui-font-size-10px)] font-medium text-[var(--ui-text-subtle)] uppercase tracking-wide">
            {TELEPROMPTER_SETTINGS_POPUP_TEXT.fontSize.label}
          </span>
          <div className="flex gap-1.5">
            {fontSizeOptions.map(option => (
              <OptionButton
                key={option.value}
                value={option.value}
                currentValue={fontSize}
                label={option.label}
                onChange={onFontSizeChange}
              />
            ))}
          </div>
        </div>

        {/* Line Height */}
        <div className="space-y-1.5">
          <span className="text-[length:var(--ui-font-size-10px)] font-medium text-[var(--ui-text-subtle)] uppercase tracking-wide">
            {TELEPROMPTER_SETTINGS_POPUP_TEXT.lineHeight.label}
          </span>
          <div className="flex gap-1.5">
            {lineHeightOptions.map(option => (
              <OptionButton
                key={option.value}
                value={option.value}
                currentValue={lineHeight}
                label={option.label}
                onChange={onLineHeightChange}
              />
            ))}
          </div>
        </div>

        {/* Width Slider */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[length:var(--ui-font-size-10px)] font-medium text-[var(--ui-text-subtle)] uppercase tracking-wide">
              {TELEPROMPTER_SETTINGS_POPUP_TEXT.width.label}
            </span>
            <span className="text-[length:var(--ui-font-size-10px)] text-[var(--ui-text-secondary)]">
              {width}
              {TELEPROMPTER_SETTINGS_POPUP_TEXT.width.unit}
            </span>
          </div>
          <input
            type="range"
            min={200}
            max={400}
            step={20}
            value={width}
            onChange={e => onWidthChange(Number(e.target.value))}
            className="w-full accent-[var(--ui-action)] cursor-pointer"
          />
        </div>

        {/* Auto Scroll Toggle */}
        <div className="flex items-center justify-between py-1">
          <span className="text-[length:var(--ui-font-size-10px)] font-medium text-[var(--ui-text-subtle)] uppercase tracking-wide">
            {TELEPROMPTER_SETTINGS_POPUP_TEXT.autoScroll.label}
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={autoScroll}
            onClick={() => onAutoScrollChange(!autoScroll)}
            className={[
              'relative h-4 w-7 rounded-full transition',
              autoScroll
                ? 'bg-[var(--ui-action)]'
                : 'bg-[var(--ui-surface-raised)]',
            ].join(' ')}
          >
            <span
              className={[
                'absolute top-0.5 h-3 w-3 rounded-full bg-[var(--ui-control-thumb)] transition',
                autoScroll ? 'left-[calc(100%-0.875rem)]' : 'left-0.5',
              ].join(' ')}
            />
          </button>
        </div>

        {/* Scroll Speed - Range 1-20 for finer control */}
        {autoScroll && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[length:var(--ui-font-size-10px)] font-medium text-[var(--ui-text-subtle)] uppercase tracking-wide">
                {TELEPROMPTER_SETTINGS_POPUP_TEXT.scrollSpeed.label}
              </span>
              <span className="text-[length:var(--ui-font-size-10px)] text-[var(--ui-text-secondary)]">
                {scrollSpeed}
              </span>
            </div>
            <input
              type="range"
              min={1}
              max={20}
              step={1}
              value={scrollSpeed}
              onChange={e => onScrollSpeedChange(Number(e.target.value))}
              className="w-full accent-[var(--ui-action)] cursor-pointer"
            />
          </div>
        )}

        {/* Repeat Scroll Toggle */}
        {autoScroll && (
          <div className="flex items-center justify-between py-1">
            <span className="text-[length:var(--ui-font-size-10px)] font-medium text-[var(--ui-text-subtle)] uppercase tracking-wide">
              {TELEPROMPTER_SETTINGS_POPUP_TEXT.repeatScroll.label}
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={repeatScroll}
              onClick={() => onRepeatScrollChange(!repeatScroll)}
              className={[
                'relative h-4 w-7 rounded-full transition',
                repeatScroll
                  ? 'bg-[var(--ui-action)]'
                  : 'bg-[var(--ui-surface-raised)]',
              ].join(' ')}
            >
              <span
                className={[
                  'absolute top-0.5 h-3 w-3 rounded-full bg-[var(--ui-control-thumb)] transition',
                  repeatScroll ? 'left-[calc(100%-0.875rem)]' : 'left-0.5',
                ].join(' ')}
              />
            </button>
          </div>
        )}

        {/* Repeat Delay Slider */}
        {autoScroll && repeatScroll && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[length:var(--ui-font-size-10px)] font-medium text-[var(--ui-text-subtle)] uppercase tracking-wide">
                {TELEPROMPTER_SETTINGS_POPUP_TEXT.repeatDelay.label}
              </span>
              <span className="text-[length:var(--ui-font-size-10px)] text-[var(--ui-text-secondary)]">
                {repeatDelay}
                {TELEPROMPTER_SETTINGS_POPUP_TEXT.repeatDelay.unit}
              </span>
            </div>
            <input
              type="range"
              min={1}
              max={10}
              step={1}
              value={repeatDelay}
              onChange={e => onRepeatDelayChange(Number(e.target.value))}
              className="w-full accent-[var(--ui-action)] cursor-pointer"
            />
          </div>
        )}
      </div>
    </div>
  );

  // Always use document.body for portal so popup can be dragged anywhere on screen
  const portalContainer =
    typeof document !== 'undefined' ? document.body : null;

  return (
    <>
      {/* Settings Button - Icon only */}
      <button
        ref={buttonRef}
        type="button"
        onClick={togglePopup}
        className={[
          'flex items-center justify-center rounded-lg h-8 w-8',
          'text-[var(--ui-text-secondary)]',
          'bg-[var(--ui-surface-raised)] hover:bg-[var(--ui-neutral-hover)]',
          'border border-[var(--ui-border)]',
          'transition',
          isOpen
            ? 'bg-[var(--ui-selected-surface)] text-[var(--ui-action)] border-[var(--ui-selected-border)]'
            : '',
        ].join(' ')}
        aria-expanded={isOpen}
        aria-label={
          isOpen
            ? TELEPROMPTER_SETTINGS_POPUP_TEXT.closeSettings
            : TELEPROMPTER_SETTINGS_POPUP_TEXT.openSettings
        }
        title={
          isOpen
            ? TELEPROMPTER_SETTINGS_POPUP_TEXT.closeSettings
            : TELEPROMPTER_SETTINGS_POPUP_TEXT.openSettings
        }
      >
        <Settings className="h-4 w-4" />
      </button>

      {/* Popup */}
      {isOpen && portalContainer && createPortal(popupContent, portalContainer)}
    </>
  );
}
