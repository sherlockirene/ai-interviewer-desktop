// 面试与复习共用的音频证据胶囊展示原语。
import type { ReactNode } from 'react';

/** 音频证据胶囊状态色。 */
export type AudioEvidenceCapsuleTone =
  | 'processing'
  | 'pending'
  | 'ready'
  | 'error';

/** 音频证据胶囊参数。 */
export interface AudioEvidenceCapsuleProps {
  /** 当前音频片段稳定标识。 */
  segmentId: string;
  /** 音频归属或业务名称。 */
  label: string;
  /** 同组音频的顺序或时长等主要补充信息。 */
  detail: ReactNode;
  /** 设备、说话方等次要信息。 */
  metadata?: ReactNode;
  /** 处理、转写或可播放状态文本。 */
  statusText: string;
  /** 状态文本使用的语义颜色。 */
  tone: AudioEvidenceCapsuleTone;
  /** 播放进度百分比，取值限制在 0 到 100。 */
  progressPercent?: number;
  /** 悬停或聚焦胶囊后显示的动作。 */
  actions?: ReactNode;
}

const TONE_CLASS: Record<AudioEvidenceCapsuleTone, string> = {
  processing: 'text-[var(--ui-status-info)]',
  pending: 'text-[var(--ui-status-warning)]',
  ready: 'text-[var(--ui-status-success)]',
  error: 'text-[var(--ui-status-error)]',
};

/** 统一音频证据的进度、状态和动作布局。 */
export const AudioEvidenceCapsule = (
  /** 当前片段的纯展示信息和调用方提供的动作。 */ {
    segmentId,
    label,
    detail,
    metadata,
    statusText,
    tone,
    progressPercent = 0,
    actions,
  }: AudioEvidenceCapsuleProps
) => (
  <span className="group relative inline-flex h-7 items-center overflow-hidden rounded-md bg-[var(--ui-surface-raised)] text-[length:var(--ui-font-size-11px)] text-[var(--ui-text-primary)] ring-1 ring-[var(--ui-border)]">
    <span
      aria-hidden="true"
      className="absolute inset-y-0 left-0 bg-[var(--ui-status-info-surface)]"
      data-testid={`audio-progress-${segmentId}`}
      style={{ width: `${Math.min(100, Math.max(0, progressPercent))}%` }}
    />
    <span className="relative z-10 inline-flex h-full items-center gap-1 px-2">
      <span>{label}</span>
      <span>{detail}</span>
      {metadata ? (
        <span className="text-[var(--ui-text-secondary)]">{metadata}</span>
      ) : null}
      <span
        className={TONE_CLASS[tone]}
        data-testid={`audio-processing-${segmentId}`}
      >
        {statusText}
      </span>
    </span>
    {actions ? (
      <span
        className="relative z-10 ml-1 hidden h-full items-center gap-0.5 bg-[var(--ui-surface-card)] px-1 group-hover:inline-flex group-focus-within:inline-flex"
        data-testid={`audio-actions-${segmentId}`}
      >
        {actions}
      </span>
    ) : null}
  </span>
);
