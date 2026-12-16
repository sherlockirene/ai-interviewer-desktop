// Helpers for storing replay-card audio binding metadata.

import type { SttProviderId } from 'shared/stt/types';
import type {
  AudioEvidenceProcessingState,
  AudioParty,
  CapturedAudioSegmentFacts,
} from 'shared/audio/types';
import type { AudioSemanticRole } from '../interviewMode/interviewModeTypes';

// 中文：保留原 Renderer 类型入口，避免现有业务导入在迁移期间失效；权威定义位于 shared/audio。
export type {
  AudioEvidenceProcessingState,
  CapturedAudioSegmentInput,
} from 'shared/audio/types';

/** 音频绑定槽位；按业务语义区分问题来源和候选人回答来源。 */
export type AudioBindingSlot = 'questionSource' | 'candidateAnswerSource';

/** 绑定音频文件转写任务的 UI 可观察状态，不包含音频或转写正文。 */
export type BoundAudioTranscriptionState = {
  /** 当前领域任务生命周期。 */
  status: 'idle' | 'transcribing' | 'error';
  /** 当前任务是首次转写还是用户明确发起的重新转写。 */
  operation?: 'transcribe' | 'retranscribe';
  /** 正在处理的卡片 ID。 */
  cardId?: string;
  /** 正在补齐的问题或回答槽。 */
  slot?: AudioBindingSlot;
  /** 当前 provider 正在处理的片段 ID。 */
  segmentId?: string;
  /** 当前任务已完成的片段数。 */
  completedSegments: number;
  /** 当前任务需要处理的片段总数。 */
  totalSegments: number;
  /** 稳定产品错误码。 */
  errorCode?: string;
};

/** 持久化在单个音频片段上的文件转写事实。 */
export type AudioSegmentTranscription = {
  /** 当前片段转写生命周期。 */
  status: 'transcribing' | 'ready' | 'error';
  /** 本次任务启动时冻结的 provider。 */
  providerId: SttProviderId;
  /** 成功时的片段文本；失败或处理中不存在。 */
  text?: string;
  /** 成功完成时间。 */
  completedAt?: number;
  /** 转写文本已进入对应问题或回答文本区的时间。 */
  textAppliedAt?: number;
  /** 稳定产品错误码；不得保存 provider 原始错误。 */
  errorCode?: string;
};

/** 记录可安全扩充的机器聚合文本，避免覆盖用户后续编辑。 */
export type BoundAudioTextProvenance = {
  /** 聚合所属的问题或回答槽。 */
  slot: AudioBindingSlot;
  /** 已进入当前聚合文本的有序片段 ID。 */
  segmentIds: string[];
  /** 当前机器聚合文本的稳定 hash。 */
  aggregateHash: string;
  /** 最近一次安全同步时间。 */
  updatedAt: number;
};

/** 兼容现有 local 调用方；通用绑定入口会补入 local 物理来源。 */
export type LocalAudioSegmentInput = CapturedAudioSegmentFacts;

/** 单段已采集音频的持久化引用和统计信息。 */
export type AudioBindingSegment = {
  /** 音频片段 ID；用于去重和恢复。 */
  segmentId: string;
  /** 音频物理来源。 */
  audioParty: AudioParty;
  /** 音频业务语义。 */
  semanticRole: AudioSemanticRole;
  /** 原始片段时长，单位秒。 */
  durationSec: number;
  /** VAD 后有效语音时长，单位秒。 */
  effectiveSpeechSec: number;
  /** VAD compact 移除的静音时长，单位毫秒。 */
  removedSilenceMs?: number;
  /** VAD 检测到的语音片段数量。 */
  speechSegmentsCount?: number;
  /** 本地复盘音频实际使用的 VAD 引擎。 */
  vadEngine?: 'energy' | 'silero';
  /** 是否启用 VAD compact 输出。 */
  compactEnabled?: boolean;
  /** 最终输出为 compact 还是 raw fallback。 */
  outputKind?: 'compact' | 'raw_fallback';
  /** 统一音频处理算法版本。 */
  processingVersion?: number;
  /** 音频处理状态；缺失表示旧数据，读取时按 ready 兼容。 */
  processingState?: AudioEvidenceProcessingState;
  /** 底层音频存储引用。 */
  storageRef: string;
  /** 音频捕获时间。 */
  capturedAt: number;
  /** 音频绑定到卡片的时间。 */
  boundAt: number;
  /** 采集配置摘要；不得包含密钥或完整音频内容。 */
  captureConfig: Record<string, string | number | boolean>;
  /** 可独立试听、重试和聚合的文件转写状态。 */
  transcription?: AudioSegmentTranscription;
};

/** 卡片 metadata 中的音频绑定容器。 */
export type CardAudioBindings = {
  /** 问题来源音频片段列表。 */
  questionSource: AudioBindingSegment[];
  /** 候选人回答来源音频片段列表。 */
  candidateAnswerSource: AudioBindingSegment[];
};

/** 暂未绑定到卡片的音频片段；用于后续人工恢复绑定。 */
export type UnboundAudioSegment = {
  /** 音频片段 ID；用于恢复绑定和去重。 */
  segmentId: string;
  /** 音频物理来源。 */
  audioParty: AudioParty;
  /** 当前模式下推导出的业务语义。 */
  semanticRole: AudioSemanticRole;
  /** 未绑定原因。 */
  reason:
    | 'missing_active_card'
    | 'missing_loaded_card'
    | 'binding_persistence_failed';
  /** 原始片段时长，单位秒。 */
  durationSec: number;
  /** VAD 后有效语音时长，单位秒。 */
  effectiveSpeechSec: number;
  /** VAD compact 移除的静音时长，单位毫秒。 */
  removedSilenceMs?: number;
  /** VAD 检测到的语音片段数量。 */
  speechSegmentsCount?: number;
  /** 本地复盘音频实际使用的 VAD 引擎。 */
  vadEngine?: 'energy' | 'silero';
  /** 是否启用 VAD compact 输出。 */
  compactEnabled?: boolean;
  /** 最终输出为 compact 还是 raw fallback。 */
  outputKind?: 'compact' | 'raw_fallback';
  /** 统一音频处理算法版本。 */
  processingVersion?: number;
  /** 音频处理状态；未绑定不代表处理失败。 */
  processingState?: AudioEvidenceProcessingState;
  /** 底层音频存储引用。 */
  storageRef: string;
  /** 音频捕获时间。 */
  capturedAt: number;
  /** 未绑定记录写入时间。 */
  unboundAt: number;
  /** 采集配置摘要；不得包含密钥或完整音频内容。 */
  captureConfig: Record<string, string | number | boolean>;
};

/** 可被统一播放器读取或删除文件的复盘音频引用。 */
export type ReplayAudioSegment = AudioBindingSegment | UnboundAudioSegment;

/** 双方音频绑定结果；用于 UI/日志反馈绑定是否落到具体卡片。 */
export type BindAudioSegmentResult =
  | {
      /** 已绑定到卡片 metadata.audioBindings。 */
      kind: 'bound';
      /** 被写入音频绑定的卡片 ID。 */
      cardId: string;
      /** 实际写入的业务槽位。 */
      slot: AudioBindingSlot;
      /** 当前模式和音频来源对应的业务语义。 */
      semanticRole: AudioSemanticRole;
    }
  | {
      /** 未绑定；通常表示当前没有安全的目标卡片。 */
      kind: 'unbound';
      /** 未绑定原因，便于 UI 和 debug 日志反馈。 */
      reason:
        | 'missing_active_card'
        | 'missing_loaded_card'
        | 'binding_persistence_failed';
      /** 当前模式和音频来源原本对应的业务语义。 */
      semanticRole: AudioSemanticRole;
    };

/** 兼容现有 local 绑定调用方的结果别名。 */
export type BindLocalAudioSegmentResult = BindAudioSegmentResult;

const EMPTY_BINDINGS: CardAudioBindings = {
  questionSource: [],
  candidateAnswerSource: [],
};

export const readAudioBindings = (
  metadata: Record<string, unknown> | undefined
): CardAudioBindings => {
  const raw = metadata?.audioBindings;
  if (!raw || typeof raw !== 'object') {
    return { ...EMPTY_BINDINGS };
  }
  const record = raw as Partial<CardAudioBindings>;
  return {
    questionSource: Array.isArray(record.questionSource)
      ? record.questionSource
      : [],
    candidateAnswerSource: Array.isArray(record.candidateAnswerSource)
      ? record.candidateAnswerSource
      : [],
  };
};

export const mergeAudioBinding = (
  /** 当前卡片 metadata；缺失时按空对象处理。 */
  metadata: Record<string, unknown> | undefined,
  /** 片段所属的问题或回答槽位。 */
  slot: AudioBindingSlot,
  /** 需要新增或原位更新的音频片段。 */
  segment: AudioBindingSegment
): Record<string, unknown> => {
  const bindings = readAudioBindings(metadata);
  const existingIndex = bindings[slot].findIndex(
    item => item.segmentId === segment.segmentId
  );
  const nextSegments =
    existingIndex < 0
      ? [...bindings[slot], segment]
      : bindings[slot].map((item, index) =>
          index === existingIndex ? segment : item
        );
  return {
    ...(metadata ?? {}),
    audioBindings: {
      ...bindings,
      [slot]: nextSegments,
    },
  };
};

export const removeAudioBindingSegment = (
  metadata: Record<string, unknown> | undefined,
  slot: AudioBindingSlot,
  segmentId: string
): Record<string, unknown> => {
  const bindings = readAudioBindings(metadata);
  return {
    ...(metadata ?? {}),
    audioBindings: {
      ...bindings,
      [slot]: bindings[slot].filter(segment => segment.segmentId !== segmentId),
    },
  };
};

export const readUnboundAudioSegments = (
  metadata: Record<string, unknown> | undefined
): UnboundAudioSegment[] => {
  const raw = metadata?.unboundAudioSegments;
  return Array.isArray(raw) ? (raw as UnboundAudioSegment[]) : [];
};

export const mergeUnboundAudioSegment = (
  metadata: Record<string, unknown> | undefined,
  segment: UnboundAudioSegment
): Record<string, unknown> => ({
  ...(metadata ?? {}),
  unboundAudioSegments: [
    ...readUnboundAudioSegments(metadata).filter(
      item => item.segmentId !== segment.segmentId
    ),
    segment,
  ],
});

/** 从 session metadata 移除一条已恢复绑定的音频片段。 */
export const removeUnboundAudioSegment = (
  metadata: Record<string, unknown> | undefined,
  segmentId: string
): Record<string, unknown> => ({
  ...(metadata ?? {}),
  unboundAudioSegments: readUnboundAudioSegments(metadata).filter(
    segment => segment.segmentId !== segmentId
  ),
});

/** 将未绑定片段转换为可写入卡片的音频事实。 */
export const bindUnboundAudioSegment = (
  segment: UnboundAudioSegment,
  boundAt: number
): AudioBindingSegment => ({
  segmentId: segment.segmentId,
  audioParty: segment.audioParty,
  semanticRole: segment.semanticRole,
  durationSec: segment.durationSec,
  effectiveSpeechSec: segment.effectiveSpeechSec,
  removedSilenceMs: segment.removedSilenceMs,
  speechSegmentsCount: segment.speechSegmentsCount,
  vadEngine: segment.vadEngine,
  compactEnabled: segment.compactEnabled,
  outputKind: segment.outputKind,
  processingVersion: segment.processingVersion,
  processingState: segment.processingState,
  storageRef: segment.storageRef,
  capturedAt: segment.capturedAt,
  boundAt,
  captureConfig: segment.captureConfig,
});

export const resolveAudioBindingSlot = (
  semanticRole: AudioSemanticRole
): AudioBindingSlot =>
  semanticRole === 'question_source'
    ? 'questionSource'
    : 'candidateAnswerSource';

/** 读取新旧音频证据的统一处理状态。 */
export const resolveAudioEvidenceProcessingState = (
  /** 已绑定、未绑定或刚捕获的音频事实。 */
  segment: Pick<
    CapturedAudioSegmentFacts,
    'segmentId' | 'outputKind' | 'processingVersion' | 'processingState'
  >
): AudioEvidenceProcessingState => {
  if (segment.processingState) {
    return segment.processingState;
  }
  if (segment.outputKind === 'raw_fallback') {
    return {
      status: 'raw_fallback',
      ...(segment.processingVersion === undefined
        ? {}
        : { version: segment.processingVersion }),
    };
  }
  return { status: 'ready' };
};

export const buildAudioBindingSegment = (input: {
  audioParty: AudioParty;
  semanticRole: AudioSemanticRole;
  segment: LocalAudioSegmentInput;
  boundAt: number;
}): AudioBindingSegment => ({
  segmentId: input.segment.segmentId,
  audioParty: input.audioParty,
  semanticRole: input.semanticRole,
  durationSec: input.segment.durationSec,
  effectiveSpeechSec: input.segment.effectiveSpeechSec,
  removedSilenceMs: input.segment.removedSilenceMs,
  speechSegmentsCount: input.segment.speechSegmentsCount,
  vadEngine: input.segment.vadEngine,
  compactEnabled: input.segment.compactEnabled,
  outputKind: input.segment.outputKind,
  processingVersion: input.segment.processingVersion,
  processingState: input.segment.processingState,
  storageRef: input.segment.storageRef,
  capturedAt: input.segment.capturedAt,
  boundAt: input.boundAt,
  captureConfig: input.segment.captureConfig,
});

export const buildUnboundAudioSegment = (input: {
  audioParty: AudioParty;
  semanticRole: AudioSemanticRole;
  reason: UnboundAudioSegment['reason'];
  segment: LocalAudioSegmentInput;
  unboundAt: number;
}): UnboundAudioSegment => ({
  segmentId: input.segment.segmentId,
  audioParty: input.audioParty,
  semanticRole: input.semanticRole,
  reason: input.reason,
  durationSec: input.segment.durationSec,
  effectiveSpeechSec: input.segment.effectiveSpeechSec,
  removedSilenceMs: input.segment.removedSilenceMs,
  speechSegmentsCount: input.segment.speechSegmentsCount,
  vadEngine: input.segment.vadEngine,
  compactEnabled: input.segment.compactEnabled,
  outputKind: input.segment.outputKind,
  processingVersion: input.segment.processingVersion,
  processingState: input.segment.processingState,
  storageRef: input.segment.storageRef,
  capturedAt: input.segment.capturedAt,
  unboundAt: input.unboundAt,
  captureConfig: input.segment.captureConfig,
});
