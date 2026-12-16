import { createI18nTextProxy } from 'i18n/proxyText';
import { UI_SURFACE } from 'renderer/shared/ui/shared/ui/surfaceStyles';
import type {
  TeleprompterFontSize,
  TeleprompterLineHeight,
} from './useTeleprompterSettings';

const TELEPROMPTER_SETTINGS_TEXT_FALLBACK = {
  heading: 'Teleprompter Settings',
  description: 'Configure the teleprompter display for optimal reading.',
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
      comfortable: 'Comfortable',
      relaxed: 'Relaxed',
    },
  },
  autoScroll: {
    label: 'Auto Scroll',
  },
  scrollSpeed: {
    label: 'Scroll Speed',
  },
} as const;

export const TELEPROMPTER_SETTINGS_TEXT = createI18nTextProxy(
  'interview',
  'teleprompterSettingsPopup',
  TELEPROMPTER_SETTINGS_TEXT_FALLBACK
);

type TeleprompterSettingsProps = {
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
  className?: string;
};

const fontSizeOptions: { value: TeleprompterFontSize; label: string }[] = [
  { value: 'sm', label: TELEPROMPTER_SETTINGS_TEXT.fontSize.options.sm },
  { value: 'base', label: TELEPROMPTER_SETTINGS_TEXT.fontSize.options.base },
  { value: 'lg', label: TELEPROMPTER_SETTINGS_TEXT.fontSize.options.lg },
];

const lineHeightOptions: { value: TeleprompterLineHeight; label: string }[] = [
  {
    value: 'compact',
    label: TELEPROMPTER_SETTINGS_TEXT.lineHeight.options.compact,
  },
  {
    value: 'comfortable',
    label: TELEPROMPTER_SETTINGS_TEXT.lineHeight.options.comfortable,
  },
  {
    value: 'relaxed',
    label: TELEPROMPTER_SETTINGS_TEXT.lineHeight.options.relaxed,
  },
];

const CARD_CLASS_NAME = [
  'flex flex-col gap-2 rounded-xl px-4 py-3',
  UI_SURFACE.surface1,
  UI_SURFACE.ring,
].join(' ');

/**
 * Settings panel for configuring teleprompter display options.
 */
export function TeleprompterSettings({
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
  className,
}: TeleprompterSettingsProps) {
  return (
    <div className={['space-y-4', className ?? ''].join(' ')}>
      {/* Header */}
      <div>
        <h2 className="select-text text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {TELEPROMPTER_SETTINGS_TEXT.heading}
        </h2>
        <p className="mt-1 select-text text-xs text-muted-foreground">
          {TELEPROMPTER_SETTINGS_TEXT.description}
        </p>
      </div>

      {/* Width Slider */}
      <div className={CARD_CLASS_NAME}>
        <div className="flex items-center justify-between">
          <span className="select-text text-xs font-medium text-muted-foreground">
            {TELEPROMPTER_SETTINGS_TEXT.width.label}
          </span>
          <span className="select-text text-xs text-[var(--ui-text-secondary)]">
            {width}
            {TELEPROMPTER_SETTINGS_TEXT.width.unit}
          </span>
        </div>
        <input
          type="range"
          min={200}
          max={400}
          step={20}
          value={width}
          onChange={event => onWidthChange(Number(event.target.value))}
          className={[
            'w-full appearance-none rounded-lg bg-[var(--ui-surface-raised)] h-2',
            'accent-[var(--ui-action)] cursor-pointer',
          ].join(' ')}
          aria-label={TELEPROMPTER_SETTINGS_TEXT.width.label}
        />
      </div>

      {/* Font Size Buttons */}
      <div className={CARD_CLASS_NAME}>
        <span className="select-text text-xs font-medium text-muted-foreground">
          {TELEPROMPTER_SETTINGS_TEXT.fontSize.label}
        </span>
        <div className="flex gap-2">
          {fontSizeOptions.map(option => (
            <button
              key={option.value}
              type="button"
              onClick={() => onFontSizeChange(option.value)}
              aria-pressed={fontSize === option.value}
              className={[
                'flex-1 rounded-lg px-3 py-2 text-xs font-medium transition',
                'border border-transparent',
                fontSize === option.value
                  ? 'bg-[var(--ui-selected-surface)] text-[var(--ui-action)] border-[var(--ui-selected-border)]'
                  : 'bg-[var(--ui-surface-raised)] text-[var(--ui-text-secondary)] hover:bg-[var(--ui-neutral-hover)]',
              ].join(' ')}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      {/* Line Height Buttons */}
      <div className={CARD_CLASS_NAME}>
        <span className="select-text text-xs font-medium text-muted-foreground">
          {TELEPROMPTER_SETTINGS_TEXT.lineHeight.label}
        </span>
        <div className="flex gap-2">
          {lineHeightOptions.map(option => (
            <button
              key={option.value}
              type="button"
              onClick={() => onLineHeightChange(option.value)}
              aria-pressed={lineHeight === option.value}
              className={[
                'flex-1 rounded-lg px-3 py-2 text-xs font-medium transition',
                'border border-transparent',
                lineHeight === option.value
                  ? 'bg-[var(--ui-selected-surface)] text-[var(--ui-action)] border-[var(--ui-selected-border)]'
                  : 'bg-[var(--ui-surface-raised)] text-[var(--ui-text-secondary)] hover:bg-[var(--ui-neutral-hover)]',
              ].join(' ')}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      {/* Auto Scroll Toggle */}
      <div
        className={[
          'flex items-center justify-between rounded-xl px-4 py-3',
          UI_SURFACE.surface1,
          UI_SURFACE.ring,
        ].join(' ')}
      >
        <span className="select-text text-xs font-medium text-muted-foreground">
          {TELEPROMPTER_SETTINGS_TEXT.autoScroll.label}
        </span>
        <button
          type="button"
          role="switch"
          aria-checked={autoScroll}
          onClick={() => onAutoScrollChange(!autoScroll)}
          className={[
            'relative h-5 w-9 rounded-full transition',
            autoScroll
              ? 'bg-[var(--ui-action)]'
              : 'bg-[var(--ui-surface-raised)]',
          ].join(' ')}
        >
          <span
            className={[
              'absolute top-0.5 h-4 w-4 rounded-full bg-[var(--ui-control-thumb)] transition',
              'shadow-sm',
              autoScroll ? 'left-[calc(100%-1.125rem)]' : 'left-0.5',
            ].join(' ')}
          />
        </button>
      </div>

      {/* Scroll Speed Slider - only when auto scroll is enabled */}
      {autoScroll && (
        <div className={CARD_CLASS_NAME}>
          <div className="flex items-center justify-between">
            <span className="select-text text-xs font-medium text-muted-foreground">
              {TELEPROMPTER_SETTINGS_TEXT.scrollSpeed.label}
            </span>
            <span className="select-text text-xs text-[var(--ui-text-secondary)]">
              {scrollSpeed}
            </span>
          </div>
          <input
            type="range"
            min={1}
            max={10}
            step={1}
            value={scrollSpeed}
            onChange={event => onScrollSpeedChange(Number(event.target.value))}
            className={[
              'w-full appearance-none rounded-lg bg-[var(--ui-surface-raised)] h-2',
              'accent-[var(--ui-action)] cursor-pointer',
            ].join(' ')}
            aria-label={TELEPROMPTER_SETTINGS_TEXT.scrollSpeed.label}
          />
        </div>
      )}
    </div>
  );
}
