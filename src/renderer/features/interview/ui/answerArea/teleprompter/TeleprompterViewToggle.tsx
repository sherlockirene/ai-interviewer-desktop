import { createI18nTextProxy } from 'i18n/proxyText';
import { Focus, LayoutTemplate, PanelRight } from 'lucide-react';
// TeleprompterViewToggle - Icon-only view mode toggle with tooltips for the answer area header.
import type * as React from 'react';
import { memo } from 'react';
import { useTranslation } from 'react-i18next';

const TELEPROMPTER_VIEW_TOGGLE_TEXT_FALLBACK = {
  title: 'View Mode',
  viewModes: {
    standard: 'Standard',
    teleprompter: 'Teleprompter',
    focus: 'Focus',
  },
  shortcutHint: 'Ctrl+Shift+V',
} as const;

export const TELEPROMPTER_VIEW_TOGGLE_TEXT = createI18nTextProxy(
  'interview',
  'teleprompterViewToggle',
  TELEPROMPTER_VIEW_TOGGLE_TEXT_FALLBACK
);

export type TeleprompterViewMode = 'standard' | 'teleprompter' | 'focus';

type TeleprompterViewToggleProps = {
  /** 中文：当前提词器显示模式。 */
  viewMode: TeleprompterViewMode;
  /** 中文：用户切换显示模式时的回调。 */
  onViewModeChange: (mode: TeleprompterViewMode) => void;
  /** 中文：可选的附加样式类名。 */
  className?: string;
};

/**
 * Icon-only view mode toggle for the answer area header.
 * Shows tooltip on hover with the mode name.
 */
function TeleprompterViewToggleComponent({
  viewMode,
  onViewModeChange,
  className,
}: TeleprompterViewToggleProps) {
  const { t } = useTranslation('interview');
  const text = {
    title: t('teleprompterViewToggle.title', {
      defaultValue: TELEPROMPTER_VIEW_TOGGLE_TEXT_FALLBACK.title,
    }),
    shortcutHint: t('teleprompterViewToggle.shortcutHint', {
      defaultValue: TELEPROMPTER_VIEW_TOGGLE_TEXT_FALLBACK.shortcutHint,
    }),
    viewModes: {
      standard: t('teleprompterViewToggle.viewModes.standard', {
        defaultValue: TELEPROMPTER_VIEW_TOGGLE_TEXT_FALLBACK.viewModes.standard,
      }),
      teleprompter: t('teleprompterViewToggle.viewModes.teleprompter', {
        defaultValue:
          TELEPROMPTER_VIEW_TOGGLE_TEXT_FALLBACK.viewModes.teleprompter,
      }),
      focus: t('teleprompterViewToggle.viewModes.focus', {
        defaultValue: TELEPROMPTER_VIEW_TOGGLE_TEXT_FALLBACK.viewModes.focus,
      }),
    },
  };
  const viewModeConfig: Record<
    TeleprompterViewMode,
    { icon: React.ReactNode; label: string; title: string }
  > = {
    standard: {
      icon: <LayoutTemplate className="h-4 w-4" />,
      label: text.viewModes.standard,
      title: `${text.viewModes.standard} (${text.shortcutHint})`,
    },
    teleprompter: {
      icon: <PanelRight className="h-4 w-4" />,
      label: text.viewModes.teleprompter,
      title: `${text.viewModes.teleprompter} (${text.shortcutHint})`,
    },
    focus: {
      icon: <Focus className="h-4 w-4" />,
      label: text.viewModes.focus,
      title: `${text.viewModes.focus} (${text.shortcutHint})`,
    },
  };

  return (
    <fieldset
      data-testid="view-mode-toggle"
      aria-label={text.title}
      className={[
        'inline-flex items-center gap-0.5 rounded-lg border border-[var(--ui-border)]',
        'bg-[var(--ui-surface-raised)] p-0.5',
        className ?? '',
      ].join(' ')}
    >
      {(Object.keys(viewModeConfig) as TeleprompterViewMode[]).map(mode => {
        const config = viewModeConfig[mode];
        const isSelected = viewMode === mode;

        return (
          <button
            key={mode}
            type="button"
            data-testid={`view-mode-${mode}-btn`}
            onClick={() => onViewModeChange(mode)}
            aria-pressed={isSelected}
            title={config.title}
            className={[
              'flex items-center justify-center',
              'h-7 w-7 rounded-md transition-colors',
              isSelected
                ? 'bg-[var(--ui-selected-surface)] text-[var(--ui-action)]'
                : 'text-[var(--ui-text-secondary)] hover:bg-[var(--ui-neutral-hover)] hover:text-[var(--ui-text-primary)]',
            ].join(' ')}
          >
            {config.icon}
          </button>
        );
      })}
    </fieldset>
  );
}

/** 中文：QA 流式更新不改变显示模式，跳过无关父级重渲染。 */
export const TeleprompterViewToggle = memo(TeleprompterViewToggleComponent);
