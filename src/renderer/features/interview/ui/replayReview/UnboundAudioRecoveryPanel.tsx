// UnboundAudioRecoveryPanel exposes explicit recovery for local audio evidence.
import { createI18nTextProxy } from 'i18n/proxyText';
import { Pause, Play, Trash2 } from 'lucide-react';
import {
  type UnboundAudioSegment,
  resolveAudioEvidenceProcessingState,
} from 'renderer/application/domain/replay/audioBindings';
import type { InterviewUserAction } from 'renderer/application/types/InterviewApplicationTypes';
import type { CardAudioBindingPlaybackState } from './CardAudioBindingsSummary';

const UNBOUND_AUDIO_TEXT = createI18nTextProxy(
  'interview',
  'replayReview.audioRecovery',
  {
    title: '待恢复音频',
    bind: '绑定到当前卡片',
    play: '播放待恢复音频',
    pause: '暂停待恢复音频',
    delete: '删除待恢复音频',
    question: '问题来源',
    candidateAnswer: '候选人回答来源',
    effectiveDuration: '有效',
    originalDuration: '原始',
    processingStatus: {
      processing: '处理中',
      ready: '已就绪',
      raw_fallback: '原始音频',
      error: '处理失败',
    },
  }
);

/**
 * 格式化用户实际可播放的秒数。
 * @param seconds compact 音频的有效秒数；不足一秒时保留一位小数。
 */
const formatPlayableDuration = (seconds: number): string => {
  const normalized = Math.max(0, seconds);
  return normalized < 1
    ? `${normalized.toFixed(1)}s`
    : `${Math.round(normalized)}s`;
};

export interface UnboundAudioRecoveryPanelProps {
  /** 用户当前明确选择的目标卡片。 */
  cardId: string;
  /** 当前 session 中尚未归属到卡片的音频事实。 */
  segments: UnboundAudioSegment[];
  /** 按片段 ID 索引的统一播放状态。 */
  playbackStateBySegmentId?: Record<string, CardAudioBindingPlaybackState>;
  /** 复盘动作入口；实际持久化由 application service 完成。 */
  onOverlayAction: (action: InterviewUserAction) => void;
}

export const UnboundAudioRecoveryPanel = ({
  cardId,
  segments,
  playbackStateBySegmentId,
  onOverlayAction,
}: UnboundAudioRecoveryPanelProps) => {
  if (segments.length === 0) {
    return null;
  }

  return (
    <section
      data-unbound-audio-recovery
      className="rounded-md border border-[var(--ui-status-warning-border)] bg-[var(--ui-surface-card)] p-2"
    >
      <h3 className="text-xs font-medium text-[var(--ui-text-primary)]">
        {UNBOUND_AUDIO_TEXT.title}
      </h3>
      <div className="mt-2 space-y-1.5">
        {segments.map(segment => {
          const processingState = resolveAudioEvidenceProcessingState(segment);
          const playbackState = playbackStateBySegmentId?.[
            segment.segmentId
          ] ?? { status: 'idle' as const, progress: 0 };
          const progressPercent = Math.round(
            Math.min(1, Math.max(0, playbackState.progress)) * 100
          );
          return (
            <div
              key={segment.segmentId}
              data-unbound-audio-segment-id={segment.segmentId}
              className="relative flex items-center justify-between gap-3 overflow-hidden rounded text-xs"
            >
              <span
                data-unbound-audio-progress
                aria-hidden="true"
                className="absolute inset-y-0 left-0 bg-[var(--ui-status-info-surface)]"
                style={{ width: `${progressPercent}%` }}
              />
              <span className="relative min-w-0 truncate text-[var(--ui-text-secondary)]">
                {segment.semanticRole === 'question_source'
                  ? UNBOUND_AUDIO_TEXT.question
                  : UNBOUND_AUDIO_TEXT.candidateAnswer}
                {' · '}
                {UNBOUND_AUDIO_TEXT.effectiveDuration}{' '}
                {formatPlayableDuration(segment.effectiveSpeechSec)}
                {' · '}
                {UNBOUND_AUDIO_TEXT.originalDuration}{' '}
                {Math.round(segment.durationSec)}s{' · '}
                {UNBOUND_AUDIO_TEXT.processingStatus[processingState.status]}
              </span>
              <div className="relative flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  aria-label={UNBOUND_AUDIO_TEXT.play}
                  className="rounded p-1 text-[var(--ui-text-primary)] hover:bg-[var(--ui-neutral-hover)]"
                  onClick={() =>
                    onOverlayAction({ type: 'PLAY_AUDIO_BINDING', segment })
                  }
                >
                  <Play size={13} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label={UNBOUND_AUDIO_TEXT.pause}
                  disabled={playbackState.status !== 'playing'}
                  className="rounded p-1 text-[var(--ui-text-primary)] hover:bg-[var(--ui-neutral-hover)] disabled:text-[var(--ui-text-subtle)]"
                  onClick={() =>
                    onOverlayAction({ type: 'PAUSE_AUDIO_BINDING', segment })
                  }
                >
                  <Pause size={13} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="rounded border border-[var(--ui-border)] px-2 py-1 text-[var(--ui-text-primary)] hover:bg-[var(--ui-neutral-hover)]"
                  onClick={() =>
                    onOverlayAction({
                      type: 'REBIND_UNBOUND_AUDIO_SEGMENT',
                      cardId,
                      segmentId: segment.segmentId,
                    })
                  }
                >
                  {UNBOUND_AUDIO_TEXT.bind}
                </button>
                <button
                  type="button"
                  aria-label={UNBOUND_AUDIO_TEXT.delete}
                  className="rounded p-1 text-[var(--ui-text-primary)] hover:bg-[var(--ui-status-error-surface)] hover:text-[var(--ui-status-error)]"
                  onClick={() =>
                    onOverlayAction({
                      type: 'DELETE_UNBOUND_AUDIO_SEGMENT',
                      segment,
                    })
                  }
                >
                  <Trash2 size={13} aria-hidden="true" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
