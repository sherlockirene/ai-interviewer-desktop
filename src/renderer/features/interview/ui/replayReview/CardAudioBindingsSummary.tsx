import { createI18nTextProxy } from 'i18n/proxyText';
// Displays replay-card audio binding evidence without exposing raw audio data.
import {
  ChevronDown,
  ChevronRight,
  FileText,
  Pause,
  Play,
  RefreshCw,
  Trash2,
  Volume2,
} from 'lucide-react';
import { useState } from 'react';

import type {
  AudioBindingSegment,
  AudioBindingSlot,
  BoundAudioTranscriptionState,
  CardAudioBindings,
} from 'renderer/application/domain/replay/audioBindings';
import { resolveAudioEvidenceProcessingState } from 'renderer/application/domain/replay/audioBindings';
import { AudioEvidenceCapsule } from 'renderer/shared/ui/primitives/audio/AudioEvidenceCapsule';
import { UI_SURFACE } from 'renderer/shared/ui/shared/ui/surfaceStyles';

export type CardAudioBindingPlaybackState = {
  /** 当前音频片段播放状态；用于决定进度和暂停按钮可用性。 */
  status: 'idle' | 'playing' | 'paused';
  /** 当前音频片段播放进度，取值范围 0 到 1。 */
  progress: number;
};

export interface CardAudioBindingsSummaryProps {
  /** 当前卡片绑定的音频证据；缺失或为空时组件不渲染。 */
  bindings?: CardAudioBindings;
  /** 只渲染指定业务槽位；缺失时兼容展示全部音频证据。 */
  slot?: AudioBindingSlot;
  /** 紧凑展示；适合嵌入问题文本上方。 */
  compact?: boolean;
  /** 是否默认折叠明细；适合不应抢占阅读空间的问题音频。 */
  collapsedByDefault?: boolean;
  /** 按音频片段 ID 索引的播放状态；缺失时按未播放渲染。 */
  playbackStateBySegmentId?: Record<string, CardAudioBindingPlaybackState>;
  /** 播放已绑定音频片段；只传递存储引用，不暴露原始音频内容。 */
  onPlayAudioBinding?: (segment: AudioBindingSegment) => void;
  /** 暂停当前播放片段；只传递音频片段引用。 */
  onPauseAudioBinding?: (segment: AudioBindingSegment) => void;
  /** 删除已绑定音频片段；调用方负责二次确认和删除文件。 */
  onDeleteAudioBinding?: (
    slot: AudioBindingSlot,
    segment: AudioBindingSegment
  ) => void;
  /** 转写用户明确选择的一段音频。 */
  onTranscribeAudioBinding?: (
    /** 当前片段所属业务槽。 */
    slot: AudioBindingSlot,
    /** 当前片段持久化引用。 */
    segment: AudioBindingSegment
  ) => void;
  /** 忽略已有缓存，重新调用当前 provider 转写用户选择的一段音频。 */
  onRetranscribeAudioBinding?: (
    /** 当前片段所属业务槽。 */
    slot: AudioBindingSlot,
    /** 当前片段持久化引用。 */
    segment: AudioBindingSegment
  ) => void;
  /** 串行转写指定组内尚未成功的全部片段。 */
  onTranscribePendingAudioBindings?: (
    /** 需要批量处理的业务槽。 */
    slot: AudioBindingSlot
  ) => void;
  /** 真正取消当前原生 task 或云端请求。 */
  onCancelTranscription?: () => void;
  /** 实时 STT 生命周期；非 idle 时文件转写不可用。 */
  sttStatus?: 'idle' | 'starting' | 'listening' | 'stopping';
  /** 当前卡片绑定音频任务状态；有任务时禁止重入。 */
  transcriptionState?: BoundAudioTranscriptionState;
}

const CARD_AUDIO_BINDINGS_TEXT_FALLBACK = {
  title: '音频证据',
  questionTitle: '问题音频证据',
  answerTitle: '回答音频证据',
  questionAudio: '问题音频',
  answerAudio: '回答音频',
  effective: '有效',
  removedSilence: '移除静音',
  vad: '语音活动检测：',
  vadEngine: {
    energy: '能量法',
    silero: 'Silero',
  },
  segmentUnit: '段',
  play: '播放',
  pause: '暂停',
  delete: '删除',
  expand: '展开',
  collapse: '折叠',
  transcribeQuestionSegment: '转写这段问题音频',
  transcribeAnswerSegment: '转写这段回答音频',
  applyQuestionSegment: '写入这段问题文本',
  applyAnswerSegment: '写入这段回答文本',
  restoreQuestionSegment: '恢复这段问题文本',
  restoreAnswerSegment: '恢复这段回答文本',
  retranscribeSegment: '重新调用语音识别',
  transcribeAllQuestions: '一键转写全部问题音频',
  transcribeAllAnswers: '一键转写全部回答音频',
  segmentTranscribed: '该片段已转写',
  allSegmentsTranscribed: '全部片段已转写',
  segmentApplied: '该片段已写入文本区',
  allSegmentsApplied: '全部片段已写入文本区',
  stopSttFirst: '请先停止实时语音识别',
  audioStillProcessing: '音频仍在处理中',
  transcriptionInProgress: '已有音频正在转写',
  cancelTranscription: '取消音频转写',
  transcribing: '转写中',
  retranscribing: '重新转写中',
  transcriptionFailed: '转写失败',
  transcriptionProviderMissing: '未配置可用的音频文件转写服务',
  retranscriptionFailed: '重新转写失败',
  transcriptionInterrupted: '转写已中断',
  transcriptPendingApply: '待写入',
  transcriptApplied: '已写入',
  generatedVoice: 'AI 朗读',
  partyLabel: {
    local: '本机',
    remote: '对方',
  },
  processingStatus: {
    processing: '处理中',
    ready: '已就绪',
    raw_fallback: '原始音频',
    error: '处理失败',
  },
} as const;

const TEXT = createI18nTextProxy(
  'interview',
  'replayAudioEvidence',
  CARD_AUDIO_BINDINGS_TEXT_FALLBACK
);

const sumEffectiveSpeechSec = (
  segments: CardAudioBindings[keyof CardAudioBindings]
): number =>
  Math.round(
    segments.reduce((total, segment) => total + segment.effectiveSpeechSec, 0)
  );

const sumRemovedSilenceSec = (
  segments: CardAudioBindings[keyof CardAudioBindings]
): number =>
  Math.round(
    segments.reduce(
      (total, segment) => total + (segment.removedSilenceMs ?? 0),
      0
    ) / 1_000
  );

const resolveVadEngineLabel = (
  segments: CardAudioBindings[keyof CardAudioBindings]
): string | null => {
  const engine = segments.find(segment => segment.vadEngine)?.vadEngine;
  return engine ? `${TEXT.vad}${TEXT.vadEngine[engine]}` : null;
};

const buildGroupSummaryText = (
  label: string,
  segments: CardAudioBindings[keyof CardAudioBindings]
): string => {
  const parts = [
    `${label} ${segments.length} ${TEXT.segmentUnit}`,
    `${TEXT.effective} ${sumEffectiveSpeechSec(segments)}s`,
  ];
  const removedSilenceSec = sumRemovedSilenceSec(segments);
  if (removedSilenceSec > 0) {
    parts.push(`${TEXT.removedSilence} ${removedSilenceSec}s`);
  }
  const vadEngineLabel = resolveVadEngineLabel(segments);
  if (vadEngineLabel) {
    parts.push(vadEngineLabel);
  }
  return parts.join(' · ');
};

type AudioCapsuleStatus = {
  /** 胶囊现有状态位展示的本地化文本。 */
  text: string;
  /** 状态色只表达处理、待处理、成功或失败，不增加独立徽标。 */
  tone: 'processing' | 'pending' | 'ready' | 'error';
};

const resolveAudioCapsuleStatus = (
  /** 当前胶囊所属业务槽位。 */
  slot: AudioBindingSlot,
  /** 当前胶囊代表的持久化音频片段。 */
  segment: AudioBindingSegment,
  /** 全局绑定音频任务，用于覆盖当前片段的瞬时处理状态。 */
  transcriptionState: CardAudioBindingsSummaryProps['transcriptionState']
): AudioCapsuleStatus => {
  const isCurrentTask =
    transcriptionState?.slot === slot &&
    transcriptionState.segmentId === segment.segmentId;
  if (isCurrentTask && transcriptionState.status === 'error') {
    return {
      text:
        transcriptionState.operation === 'retranscribe'
          ? TEXT.retranscriptionFailed
          : TEXT.transcriptionFailed,
      tone: 'error',
    };
  }
  if (isCurrentTask && transcriptionState.status === 'transcribing') {
    return {
      text:
        isCurrentTask && transcriptionState?.operation === 'retranscribe'
          ? TEXT.retranscribing
          : TEXT.transcribing,
      tone: 'processing',
    };
  }
  if (segment.transcription?.status === 'transcribing') {
    return { text: TEXT.transcriptionInterrupted, tone: 'error' };
  }
  if (segment.transcription?.status === 'error') {
    return { text: TEXT.transcriptionFailed, tone: 'error' };
  }
  if (segment.transcription?.status === 'ready') {
    if (!segment.transcription.text?.trim()) {
      return { text: TEXT.transcriptionFailed, tone: 'error' };
    }
    return segment.transcription.textAppliedAt === undefined
      ? { text: TEXT.transcriptPendingApply, tone: 'pending' }
      : { text: TEXT.transcriptApplied, tone: 'ready' };
  }
  const processingState = resolveAudioEvidenceProcessingState(segment);
  return {
    text: TEXT.processingStatus[processingState.status],
    tone:
      processingState.status === 'error'
        ? 'error'
        : processingState.status === 'processing'
          ? 'processing'
          : processingState.status === 'raw_fallback'
            ? 'pending'
            : 'ready',
  };
};

export const CardAudioBindingsSummary = ({
  bindings,
  slot,
  compact = false,
  collapsedByDefault = false,
  playbackStateBySegmentId,
  onPlayAudioBinding,
  onPauseAudioBinding,
  onDeleteAudioBinding,
  onTranscribeAudioBinding,
  onRetranscribeAudioBinding,
  onTranscribePendingAudioBindings,
  onCancelTranscription,
  sttStatus = 'idle',
  transcriptionState = {
    status: 'idle',
    completedSegments: 0,
    totalSegments: 0,
  },
}: CardAudioBindingsSummaryProps) => {
  const [isCollapsed, setIsCollapsed] = useState(collapsedByDefault);

  if (!bindings) {
    return null;
  }

  const groups = [
    {
      label: TEXT.questionAudio,
      slot: 'questionSource' as const,
      segments: bindings.questionSource,
    },
    {
      label: TEXT.answerAudio,
      slot: 'candidateAnswerSource' as const,
      segments: bindings.candidateAnswerSource,
    },
  ].filter(
    group => (!slot || group.slot === slot) && group.segments.length > 0
  );

  if (groups.length === 0) {
    return null;
  }

  const title =
    slot === 'questionSource'
      ? TEXT.questionTitle
      : slot === 'candidateAnswerSource'
        ? TEXT.answerTitle
        : TEXT.title;
  const testId = slot
    ? `card-audio-bindings-summary-${slot}`
    : 'card-audio-bindings-summary';
  const containerClassName = [
    'text-[length:var(--ui-font-size-11px)]',
    UI_SURFACE.textSecondary,
  ].join(' ');

  return (
    <section
      data-testid={testId}
      data-audio-binding-slot={slot}
      className={containerClassName}
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <button
          type="button"
          aria-label={`${isCollapsed ? TEXT.expand : TEXT.collapse}${title}`}
          aria-expanded={!isCollapsed}
          onClick={() => setIsCollapsed(!isCollapsed)}
          className="inline-flex items-center gap-1.5 text-[var(--ui-text-secondary)] hover:text-[var(--ui-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--ui-action)]"
        >
          <Volume2 size={12} aria-hidden="true" />
          <span>{title}</span>
          {isCollapsed ? (
            <ChevronRight size={12} aria-hidden="true" />
          ) : (
            <ChevronDown size={12} aria-hidden="true" />
          )}
        </button>
        {!isCollapsed &&
          groups.map(group => {
            const batchLabel =
              group.slot === 'questionSource'
                ? TEXT.transcribeAllQuestions
                : TEXT.transcribeAllAnswers;
            const hasPending = group.segments.some(
              segment =>
                segment.transcription?.status !== 'ready' ||
                segment.transcription.textAppliedAt === undefined
            );
            const isTranscribing = transcriptionState.status === 'transcribing';
            const batchDisabledReason =
              sttStatus !== 'idle'
                ? TEXT.stopSttFirst
                : isTranscribing
                  ? TEXT.transcriptionInProgress
                  : !hasPending
                    ? TEXT.allSegmentsApplied
                    : batchLabel;
            return (
              <span
                key={group.label}
                className="inline-flex items-center gap-1.5"
              >
                <span>
                  {buildGroupSummaryText(group.label, group.segments)}
                </span>
                {!isCollapsed && onTranscribePendingAudioBindings ? (
                  <button
                    type="button"
                    aria-label={batchLabel}
                    title={batchDisabledReason}
                    disabled={batchDisabledReason !== batchLabel}
                    onClick={() => onTranscribePendingAudioBindings(group.slot)}
                    className="inline-flex h-5 items-center gap-1 rounded px-1.5 text-[length:var(--ui-font-size-10px)] text-[var(--ui-text-primary)] ring-1 ring-[var(--ui-border)] hover:bg-[var(--ui-neutral-hover)] disabled:text-[var(--ui-text-subtle)] focus:outline-none focus:ring-2 focus:ring-[var(--ui-action)]"
                  >
                    <FileText size={11} aria-hidden="true" />
                    <span>{batchLabel}</span>
                  </button>
                ) : null}
                {!isCollapsed && isTranscribing && onCancelTranscription ? (
                  <button
                    type="button"
                    aria-label={TEXT.cancelTranscription}
                    title={TEXT.cancelTranscription}
                    onClick={onCancelTranscription}
                    className="inline-flex h-5 items-center rounded px-1.5 text-[length:var(--ui-font-size-10px)] text-[var(--ui-text-primary)] ring-1 ring-[var(--ui-border)] hover:bg-[var(--ui-neutral-hover)] focus:outline-none focus:ring-2 focus:ring-[var(--ui-action)]"
                  >
                    {TEXT.cancelTranscription}
                  </button>
                ) : null}
              </span>
            );
          })}
      </div>
      {!isCollapsed &&
      sttStatus !== 'idle' &&
      onTranscribePendingAudioBindings ? (
        <p
          className="text-[length:var(--ui-font-size-10px)] text-[var(--ui-text-secondary)]"
          role="status"
        >
          {TEXT.stopSttFirst}
        </p>
      ) : null}
      {!isCollapsed &&
      transcriptionState.status === 'error' &&
      transcriptionState.errorCode === 'provider_not_configured' ? (
        <p
          className="text-[length:var(--ui-font-size-10px)] text-[var(--ui-status-error)]"
          role="alert"
        >
          {TEXT.transcriptionProviderMissing}
        </p>
      ) : null}
      {!isCollapsed &&
      (onPlayAudioBinding ||
        onTranscribeAudioBinding ||
        onRetranscribeAudioBinding) ? (
        <div
          className={
            compact ? 'mt-1 flex flex-wrap gap-1' : 'mt-2 flex flex-wrap gap-2'
          }
        >
          {groups.flatMap(group =>
            group.segments.map((segment, index) => {
              const processingState =
                resolveAudioEvidenceProcessingState(segment);
              const capsuleStatus = resolveAudioCapsuleStatus(
                group.slot,
                segment,
                transcriptionState
              );
              const playbackState = playbackStateBySegmentId?.[
                segment.segmentId
              ] ?? {
                status: 'idle' as const,
                progress: 0,
              };
              const progressPercent = Math.round(
                Math.min(1, Math.max(0, playbackState.progress)) * 100
              );
              const labelText = `${group.label} ${index + 1}`;
              return (
                <AudioEvidenceCapsule
                  actions={
                    <>
                      {onPlayAudioBinding ? (
                        <button
                          type="button"
                          aria-label={`${TEXT.play}${labelText}`}
                          onClick={() => onPlayAudioBinding(segment)}
                          className="inline-flex h-5 w-5 items-center justify-center rounded text-[var(--ui-text-primary)] hover:bg-[var(--ui-neutral-hover)] focus:outline-none focus:ring-2 focus:ring-[var(--ui-action)]"
                        >
                          <Play size={12} aria-hidden="true" />
                        </button>
                      ) : null}
                      {onPauseAudioBinding ? (
                        <button
                          type="button"
                          aria-label={`${TEXT.pause}${labelText}`}
                          onClick={() => onPauseAudioBinding(segment)}
                          disabled={playbackState.status !== 'playing'}
                          className="inline-flex h-5 w-5 items-center justify-center rounded text-[var(--ui-text-primary)] hover:bg-[var(--ui-neutral-hover)] disabled:text-[var(--ui-text-subtle)] focus:outline-none focus:ring-2 focus:ring-[var(--ui-action)]"
                        >
                          <Pause size={12} aria-hidden="true" />
                        </button>
                      ) : null}
                      {onDeleteAudioBinding ? (
                        <button
                          type="button"
                          aria-label={`${TEXT.delete}${labelText}`}
                          onClick={() =>
                            onDeleteAudioBinding(group.slot, segment)
                          }
                          className="inline-flex h-5 w-5 items-center justify-center rounded text-[var(--ui-text-primary)] hover:bg-[var(--ui-status-error-surface)] hover:text-[var(--ui-status-error)] focus:outline-none focus:ring-2 focus:ring-[var(--ui-action)]"
                        >
                          <Trash2 size={12} aria-hidden="true" />
                        </button>
                      ) : null}
                      {onTranscribeAudioBinding
                        ? (() => {
                            const transcribeLabel =
                              group.slot === 'questionSource'
                                ? TEXT.transcribeQuestionSegment
                                : TEXT.transcribeAnswerSegment;
                            const applyLabel =
                              group.slot === 'questionSource'
                                ? TEXT.applyQuestionSegment
                                : TEXT.applyAnswerSegment;
                            const restoreLabel =
                              group.slot === 'questionSource'
                                ? TEXT.restoreQuestionSegment
                                : TEXT.restoreAnswerSegment;
                            const hasUsableTranscript =
                              segment.transcription?.status === 'ready' &&
                              Boolean(segment.transcription?.text?.trim());
                            const actionLabel = hasUsableTranscript
                              ? segment.transcription?.textAppliedAt !==
                                undefined
                                ? restoreLabel
                                : applyLabel
                              : transcribeLabel;
                            const disabledReason =
                              sttStatus !== 'idle'
                                ? TEXT.stopSttFirst
                                : processingState.status === 'processing'
                                  ? TEXT.audioStillProcessing
                                  : transcriptionState.status === 'transcribing'
                                    ? TEXT.transcriptionInProgress
                                    : actionLabel;
                            return (
                              <button
                                type="button"
                                aria-label={disabledReason}
                                title={disabledReason}
                                disabled={disabledReason !== actionLabel}
                                onClick={() =>
                                  onTranscribeAudioBinding(group.slot, segment)
                                }
                                className="inline-flex h-5 w-5 items-center justify-center rounded text-[var(--ui-text-primary)] hover:bg-[var(--ui-neutral-hover)] disabled:text-[var(--ui-text-subtle)] focus:outline-none focus:ring-2 focus:ring-[var(--ui-action)]"
                              >
                                <FileText size={12} aria-hidden="true" />
                              </button>
                            );
                          })()
                        : null}
                      {onRetranscribeAudioBinding &&
                      segment.transcription?.status === 'ready' ? (
                        <button
                          type="button"
                          aria-label={TEXT.retranscribeSegment}
                          title={TEXT.retranscribeSegment}
                          disabled={
                            sttStatus !== 'idle' ||
                            transcriptionState.status === 'transcribing'
                          }
                          onClick={() =>
                            onRetranscribeAudioBinding(group.slot, segment)
                          }
                          className="inline-flex h-5 w-5 items-center justify-center rounded text-[var(--ui-text-primary)] hover:bg-[var(--ui-neutral-hover)] disabled:text-[var(--ui-text-subtle)] focus:outline-none focus:ring-2 focus:ring-[var(--ui-action)]"
                        >
                          <RefreshCw size={12} aria-hidden="true" />
                        </button>
                      ) : null}
                    </>
                  }
                  detail={index + 1}
                  key={segment.segmentId}
                  label={group.label}
                  metadata={
                    segment.captureConfig.source === 'generated_tts'
                      ? TEXT.generatedVoice
                      : TEXT.partyLabel[segment.audioParty]
                  }
                  progressPercent={progressPercent}
                  segmentId={segment.segmentId}
                  statusText={capsuleStatus.text}
                  tone={capsuleStatus.tone}
                />
              );
            })
          )}
        </div>
      ) : null}
    </section>
  );
};
