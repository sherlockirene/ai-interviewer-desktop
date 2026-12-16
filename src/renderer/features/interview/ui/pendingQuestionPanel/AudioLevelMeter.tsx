// 中文：只根据采集链传入的归一化电平显示四段音量，不自行制造动画。
/** 中文：一条音频输入的展示参数。 */
export interface AudioLevelMeterProps {
  /** 中文：音频来源的可访问名称。 */
  label: string;
  /** 中文：采集链测得的 0 至 1 电平。 */
  level: number;
  /** 中文：当前来源是否正在采集。 */
  enabled: boolean;
  /** 中文：供验收场景定位各路电平。 */
  testId?: string;
}

export function AudioLevelMeter({
  label,
  level,
  enabled,
  testId,
}: AudioLevelMeterProps) {
  const value =
    enabled && Number.isFinite(level) ? Math.max(0, Math.min(1, level)) : 0;
  return (
    <svg
      aria-label={label}
      data-testid={testId}
      data-level={value}
      role="img"
      width="14"
      height="12"
      viewBox="0 0 14 12"
      className="shrink-0"
    >
      {[0.01, 0.05, 0.12, 0.24].map((threshold, index) => {
        const height = 5 + index * 2;
        return (
          <rect
            key={threshold}
            x={index * 4}
            y={(12 - height) / 2}
            width="2"
            height={height}
            rx="1"
            data-lit={value >= threshold}
            fill={
              value >= threshold ? 'var(--ui-action)' : 'var(--ui-text-subtle)'
            }
            opacity={value >= threshold ? 0.9 : 0.28}
            className="transition-colors duration-75"
          />
        );
      })}
    </svg>
  );
}
