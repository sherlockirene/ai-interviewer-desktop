import type { CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
// 中文：正式字号比例控件；只提交用户偏好，不持有第二份业务状态。
import {
  DEFAULT_INTERFACE_FONT_SCALE,
  INTERFACE_FONT_SCALE_MARKS,
  INTERFACE_FONT_SCALE_MAX,
  INTERFACE_FONT_SCALE_MIN,
  INTERFACE_FONT_SCALE_STEP,
  type InterfaceFontScale,
} from 'renderer/shared/ui/theme/interfaceTypography';

/** 中文：字号行接收当前百分比和更新动作，由设置 Store 持久化。 */
export interface SettingsFontScaleRowProps {
  /** 中文：当前生效的全局界面字号百分比。 */
  value: InterfaceFontScale;
  /** 中文：用户选择的合法字号百分比。 */
  onChange: (value: InterfaceFontScale) => void;
}

export function SettingsFontScaleRow({
  value,
  onChange,
}: SettingsFontScaleRowProps) {
  const { t } = useTranslation('settings');
  const valueLabel = t('typography.scale.value', { value });
  const sliderStyle = {
    accentColor: 'var(--ui-action)',
    '--settings-range-progress': `${
      ((value - INTERFACE_FONT_SCALE_MIN) /
        (INTERFACE_FONT_SCALE_MAX - INTERFACE_FONT_SCALE_MIN)) *
      100
    }%`,
  } as CSSProperties & { '--settings-range-progress': string };

  return (
    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
      <div className="min-w-0">
        <p
          id="interface-font-scale-label"
          className="text-sm font-medium text-foreground"
        >
          {t('typography.scale.title')}
        </p>
        <p
          id="interface-font-scale-description"
          className="mt-1 text-xs text-muted-foreground"
        >
          {t('typography.scale.description')}
        </p>
      </div>
      <div className="w-full min-w-0 sm:max-w-[360px]">
        <div className="mb-2 flex items-center justify-between gap-3">
          <span className="text-xs text-muted-foreground">
            {t('typography.scale.current')}
          </span>
          <div className="flex items-center gap-2">
            {value !== DEFAULT_INTERFACE_FONT_SCALE ? (
              <button
                className="text-xs text-muted-foreground transition-colors hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ui-action"
                onClick={() => onChange(DEFAULT_INTERFACE_FONT_SCALE)}
                type="button"
              >
                {t('typography.scale.reset')}
              </button>
            ) : null}
            <output
              aria-live="polite"
              aria-label={t('typography.scale.currentValue')}
              className="rounded-md bg-muted px-2.5 py-1 text-sm font-semibold tabular-nums text-foreground"
              data-testid="font-scale-value"
            >
              {valueLabel}
            </output>
          </div>
        </div>
        <input
          aria-describedby="interface-font-scale-description"
          aria-label={t('typography.scale.sliderLabel')}
          aria-valuetext={valueLabel}
          className="h-2 w-full cursor-pointer accent-ui-action focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ui-action"
          data-testid="font-scale-slider"
          data-interface-font-scale-slider="true"
          max={INTERFACE_FONT_SCALE_MAX}
          min={INTERFACE_FONT_SCALE_MIN}
          onChange={event =>
            onChange(Number(event.currentTarget.value) as InterfaceFontScale)
          }
          step={INTERFACE_FONT_SCALE_STEP}
          style={sliderStyle}
          type="range"
          value={value}
        />
        <div
          aria-hidden="true"
          className="mt-1.5 flex justify-between px-0.5 text-[length:var(--ui-font-size-11px)] tabular-nums"
        >
          {INTERFACE_FONT_SCALE_MARKS.map(mark => (
            <span
              key={mark}
              className={
                value === mark
                  ? 'font-medium text-foreground'
                  : 'text-muted-foreground'
              }
            >
              {mark}%
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
