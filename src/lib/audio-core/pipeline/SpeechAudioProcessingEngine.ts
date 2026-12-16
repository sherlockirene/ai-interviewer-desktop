// 统一语音音频处理引擎入口；不同 profile 使用隔离的运行时实例。

import {
  type ReplayEvidenceProcessInput,
  type ReplayEvidenceProcessResult,
  processReplayEvidence,
} from './ReplayEvidenceProcessor';
import {
  type ReplayEvidenceSampleStore,
  type ReplayEvidenceSession,
  createReplayEvidenceSession,
} from './ReplayEvidenceSession';
import {
  type SpeechSegmentTrack,
  createSpeechSegmentTrack,
} from './SpeechSegmentTrack';
import {
  type SpeechVadConfig,
  type SpeechVadStateMachine,
  createSpeechVadStateMachine,
} from './SpeechVadStateMachine';
import type {
  SpeechAudioProcessingEngineInput,
  SpeechAudioProcessingPolicy,
} from './speechAudioProcessingTypes';

const normalizeNonNegativeInteger = (value: number): number => {
  if (!Number.isFinite(value)) {
    return 0;
  }
  return Math.max(0, Math.floor(value));
};

const normalizePolicy = (
  input: SpeechAudioProcessingEngineInput
): SpeechAudioProcessingPolicy => {
  if (
    input.profile === 'replay_evidence' &&
    input.policy.maxBufferedSeconds !== undefined
  ) {
    throw new Error('replay_evidence 不允许配置滚动窗口');
  }

  const maxBufferedSeconds = input.policy.maxBufferedSeconds;
  return {
    profile: input.profile,
    ...(input.profile === 'stt_online'
      ? {
          maxBufferedSeconds:
            Number.isFinite(maxBufferedSeconds) && (maxBufferedSeconds ?? 0) > 0
              ? maxBufferedSeconds
              : 1,
        }
      : {}),
    sileroRefineEnabled: input.policy.sileroRefineEnabled,
    paddingMs: normalizeNonNegativeInteger(input.policy.paddingMs),
    minSpeechMs: normalizeNonNegativeInteger(input.policy.minSpeechMs),
    mergeGapMs: normalizeNonNegativeInteger(input.policy.mergeGapMs),
  };
};

/** 统一引擎的公共运行时契约。 */
export type SpeechAudioProcessingEngine = {
  /** 在线 profile 的滚动轨道；复盘 profile 为 null。 */
  onlineTrack: SpeechSegmentTrack | null;
  /** 根据在线时序参数创建隔离的 VAD 状态机。 */
  createOnlineVadStateMachine: (
    config: SpeechVadConfig
  ) => SpeechVadStateMachine;
  /** 将 replay profile 的完整 PCM 生成为复盘证据。 */
  processReplayEvidence: (
    replayInput: ReplayEvidenceProcessInput
  ) => Promise<ReplayEvidenceProcessResult>;
  /** 使用外部 sample store 创建可复用的增量复盘 session。 */
  createReplayEvidenceSession: (input: {
    /** 不由 Engine 持有的 PCM 存储端口。 */
    store: ReplayEvidenceSampleStore;
  }) => ReplayEvidenceSession;
  /** 返回当前实例的只读策略快照。 */
  getPolicy: () => SpeechAudioProcessingPolicy;
};

/** 在线 profile 的类型安全引擎契约。 */
export type SpeechOnlineAudioProcessingEngine = Omit<
  SpeechAudioProcessingEngine,
  'onlineTrack'
> & {
  /** 当前在线实例独享的滚动语音轨道。 */
  onlineTrack: SpeechSegmentTrack;
};

/** 复盘 profile 的类型安全引擎契约。 */
export type ReplayEvidenceAudioProcessingEngine = Omit<
  SpeechAudioProcessingEngine,
  'onlineTrack'
> & {
  /** 复盘实例禁止使用滚动轨道。 */
  onlineTrack: null;
};

export function createSpeechAudioProcessingEngine(
  input: SpeechAudioProcessingEngineInput & { profile: 'stt_online' }
): SpeechOnlineAudioProcessingEngine;
export function createSpeechAudioProcessingEngine(
  input: SpeechAudioProcessingEngineInput & { profile: 'replay_evidence' }
): ReplayEvidenceAudioProcessingEngine;
export function createSpeechAudioProcessingEngine(
  input: SpeechAudioProcessingEngineInput
): SpeechAudioProcessingEngine;
/**
 * 创建隔离的统一音频处理实例。
 * @param input profile、音频格式、来源和处理策略；不得包含卡片或 UI 状态。
 */
export function createSpeechAudioProcessingEngine(
  input: SpeechAudioProcessingEngineInput
): SpeechAudioProcessingEngine {
  const policy = normalizePolicy(input);
  const onlineTrack =
    policy.profile === 'stt_online'
      ? createSpeechSegmentTrack({
          maxSeconds: policy.maxBufferedSeconds ?? 1,
          format: input.format,
          source: input.source,
        })
      : null;

  return {
    /** 当前在线实例的滚动语音轨道；复盘 profile 始终为 null。 */
    onlineTrack,
    /**
     * 创建属于当前在线实例的 VAD 状态机。
     * @param config 在线语音帧的时序判定参数。
     */
    createOnlineVadStateMachine: (config: SpeechVadConfig) => {
      if (policy.profile !== 'stt_online') {
        throw new Error('replay_evidence 不提供在线 VAD 状态机');
      }
      return createSpeechVadStateMachine(config);
    },
    /**
     * 将当前 replay_evidence 实例的完整 PCM 生成为 compact WAV。
     * @param replayInput 完整 PCM 及 raw fallback 使用的可选统计。
     */
    processReplayEvidence: (replayInput: ReplayEvidenceProcessInput) => {
      if (policy.profile !== 'replay_evidence') {
        throw new Error('stt_online 不提供复盘证据 finalize');
      }
      return processReplayEvidence(
        {
          format: input.format,
          source: input.source,
          policy,
          vadProviders: input.vadProviders,
        },
        replayInput
      );
    },
    /**
     * 创建当前 replay profile 的增量处理 session。
     * @param sessionInput 必填的外部 PCM sample store。
     */
    createReplayEvidenceSession: sessionInput => {
      if (policy.profile !== 'replay_evidence') {
        throw new Error('stt_online 不提供复盘证据 session');
      }
      if (!sessionInput?.store) {
        throw new Error('replay evidence session 必须提供 sample store');
      }
      return createReplayEvidenceSession({
        store: sessionInput.store,
        process: replayInput =>
          processReplayEvidence(
            {
              format: input.format,
              source: input.source,
              policy,
              vadProviders: input.vadProviders,
            },
            replayInput
          ),
      });
    },
    /** 返回当前实例的只读策略快照，避免调用方共享可变配置。 */
    getPolicy: (): SpeechAudioProcessingPolicy => ({ ...policy }),
  };
}

export type { SpeechAudioProcessingEngineInput };
export type {
  SpeechAudioProcessingPolicy,
  SpeechAudioProcessingProfile,
} from './speechAudioProcessingTypes';
