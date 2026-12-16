// SttMicLevelIndicator：pending 区开头的收音电平指示。
// 小麦克风 + 三根电平条，条高随 0–1 电平实时变化，
// 明确表示"面试官声音（STT 收音）正在进入"，与本地麦克风开关区分。
import { Mic } from 'lucide-react';
import type React from 'react';

export interface SttMicLevelIndicatorProps {
  /** 0–1 归一化电平（来自 STT 收音遥测）。 */
  level: number;
  /** 无障碍标签：正在聆听（实时 STT 单一状态）。 */
  label: string;
  className?: string;
}

/** 三根条的相对权重：中间最高，模拟简易电平表。 */
const BAR_WEIGHTS = [0.6, 1, 0.75];
/** 条高范围：静音 3px，满电平最高 12px。 */
const BAR_MIN_PX = 3;
const BAR_SPAN_PX = 9;

export const SttMicLevelIndicator: React.FC<SttMicLevelIndicatorProps> = ({
  level,
  label,
  className,
}) => {
  const clamped = Math.max(0, Math.min(1, level));

  return (
    <span
      data-testid="stt-mic-level-indicator"
      data-stt-level={clamped.toFixed(2)}
      aria-label={label}
      title={label}
      className={[
        'inline-flex h-4 shrink-0 items-center gap-1 text-[var(--ui-status-success)]',
        className ?? '',
      ].join(' ')}
    >
      <Mic size={12} aria-hidden="true" />
      <span
        className="inline-flex h-3 items-center gap-[2px]"
        aria-hidden="true"
      >
        {BAR_WEIGHTS.map((weight, index) => (
          <span
            // biome-ignore lint/suspicious/noArrayIndexKey: 条数固定且无重排
            key={index}
            data-stt-level-bar
            style={{
              height: `${BAR_MIN_PX + Math.round(clamped * weight * BAR_SPAN_PX)}px`,
            }}
            className="w-[2px] rounded-full bg-[var(--ui-status-success)] transition-[height] duration-100"
          />
        ))}
      </span>
    </span>
  );
};
