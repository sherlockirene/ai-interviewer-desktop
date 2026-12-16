// 管理任意音频来源的公共证据片段生命周期；不依赖 Provider、preload 或业务卡片。

import type {
  ReplayEvidenceFallbackStats,
  ReplayEvidenceProcessResult,
} from './ReplayEvidenceProcessor';
import type {
  ReplayEvidenceSampleStore,
  ReplayEvidenceSession,
} from './ReplayEvidenceSession';
import type { ReplayEvidenceAudioProcessingEngine } from './SpeechAudioProcessingEngine';
import type {
  AudioParty,
  CapturedAudioSegmentInput,
} from 'shared/audio/types';

/** 捕获层只依赖统一 Engine 创建增量证据 session 的最小接口。 */
export type AudioEvidenceCaptureEngine = Pick<
  ReplayEvidenceAudioProcessingEngine,
  'createReplayEvidenceSession'
>;

/** 创建公共音频证据会话所需的文件、引擎和持久化依赖。 */
export type AudioEvidenceCaptureSessionDeps = {
  /** 为指定业务片段创建独占的外部 PCM store。 */
  createStore: (
    /** 新片段的稳定 ID。 */
    segmentId: string
  ) => ReplayEvidenceSampleStore;
  /** 为每个片段创建隔离的统一证据 Engine。 */
  createEngine: () => AudioEvidenceCaptureEngine;
  /** 生成下一业务片段的稳定 ID。 */
  nextSegmentId: () => string;
  /** 将统一处理结果写入最终音频存储并返回引用。 */
  persistResult: (
    /** 已完成处理的片段 ID。 */
    segmentId: string,
    /** 统一 Engine 输出的音频和统计。 */
    result: ReplayEvidenceProcessResult
  ) => Promise<string>;
  /** 当前时间函数；用于生成稳定 capturedAt。 */
  now: () => number;
};

/** 启动一条物理音频捕获所需的中性来源摘要。 */
export type AudioEvidenceCaptureStartInput = {
  /** 当前捕获属于面试对方还是己方伴随音频。 */
  audioParty: AudioParty;
  /** 不含密钥、卡片状态和音频正文的采集配置。 */
  captureConfig: Record<string, string | number | boolean>;
};

/** 当前正在接收 PCM 的独占业务片段。 */
type ActiveAudioEvidenceCapture = {
  /** 当前业务片段的稳定 ID。 */
  segmentId: string;
  /** 当前片段的物理来源和采集配置快照。 */
  startInput: AudioEvidenceCaptureStartInput;
  /** 当前片段独占的外部 PCM store。 */
  store: ReplayEvidenceSampleStore;
  /** 当前片段独占的统一 Engine session。 */
  processingSession: ReplayEvidenceSession;
};

/** 管理单路可旋转音频证据捕获，不读取 Provider、模式或卡片状态。 */
export class AudioEvidenceCaptureSession {
  private active: ActiveAudioEvidenceCapture | null = null;

  public constructor(
    /** 文件 store、统一 Engine、持久化和时间依赖。 */
    private readonly deps: AudioEvidenceCaptureSessionDeps
  ) {}

  public start(
    /** 当前物理来源和采集配置快照。 */
    input: AudioEvidenceCaptureStartInput
  ): void {
    if (this.active) {
      throw new Error('audio evidence capture 已启动');
    }
    this.active = this.createActive(input);
  }

  public appendChunk(
    /** 当前捕获流归一化后的 PCM16 chunk。 */
    samples: Int16Array
  ): void {
    if (!this.active) {
      throw new Error('audio evidence capture 尚未启动');
    }
    this.active.processingSession.appendChunk(samples);
  }

  /** 同步切换到下一片段，再异步处理旧片段，避免提交期间出现录音空洞。 */
  public finalizeAndRotate(
    /** 当前片段的可选原始语音统计。 */
    fallbackStats?: ReplayEvidenceFallbackStats
  ): Promise<CapturedAudioSegmentInput | null> {
    const previous = this.active;
    if (!previous) {
      return Promise.resolve(null);
    }
    this.active = this.createActive(previous.startInput);
    return this.finalize(previous, fallbackStats);
  }

  /** 停止接收新 PCM，并封存最后一个业务片段。 */
  public stop(
    /** 采集阶段形成的原始统计，用于统一处理链安全回退。 */
    fallbackStats?: ReplayEvidenceFallbackStats
  ): Promise<CapturedAudioSegmentInput | null> {
    const previous = this.active;
    this.active = null;
    return previous
      ? this.finalize(previous, fallbackStats)
      : Promise.resolve(null);
  }

  private createActive(
    /** 新片段继承的物理来源和采集配置。 */
    input: AudioEvidenceCaptureStartInput
  ): ActiveAudioEvidenceCapture {
    const segmentId = this.deps.nextSegmentId();
    const store = this.deps.createStore(segmentId);
    const engine = this.deps.createEngine();
    return {
      segmentId,
      startInput: {
        audioParty: input.audioParty,
        captureConfig: { ...input.captureConfig },
      },
      store,
      processingSession: engine.createReplayEvidenceSession({ store }),
    };
  }

  private async finalize(
    /** 已从活动捕获中原子移除的旧片段。 */
    capture: ActiveAudioEvidenceCapture,
    /** 当前片段的原始语音统计。 */
    fallbackStats?: ReplayEvidenceFallbackStats
  ): Promise<CapturedAudioSegmentInput | null> {
    try {
      const result = await capture.processingSession.finalize({
        fallbackStats,
      });
      if (result.stats.outputKind === 'empty_audio') {
        return null;
      }
      const storageRef = await this.deps.persistResult(capture.segmentId, result);
      return {
        segmentId: capture.segmentId,
        audioParty: capture.startInput.audioParty,
        durationSec: result.stats.durationSec,
        effectiveSpeechSec: result.stats.effectiveSpeechSec,
        removedSilenceMs: result.stats.removedSilenceMs,
        speechSegmentsCount: result.stats.speechSegmentsCount,
        vadEngine: result.stats.vadEngine,
        compactEnabled: result.stats.compactEnabled,
        outputKind: result.stats.outputKind,
        processingVersion: result.stats.processingVersion,
        storageRef,
        capturedAt: this.deps.now(),
        captureConfig: { ...capture.startInput.captureConfig },
      };
    } finally {
      // 无论 VAD 处理、空音频判断还是最终写入如何结束，都清理当前片段的临时 PCM。
      await capture.store.reset();
    }
  }
}
