// 录音业务边界：把本地伴随音频接入统一公共证据捕获、VAD 和持久化管道。
import type {
  AudioCaptureConfig,
  AudioChunk,
  AudioFormat,
} from 'shared/audio/types';
import type {
  AudioEvidenceFailureListener,
  AudioEvidenceFailureStage,
} from 'shared/audio/audioEvidenceError';

import {
  createAudioEvidenceCapture,
  type AudioEvidenceCapture,
} from 'lib/audio-core/pipeline/AudioEvidenceCapture';
import {
  AudioEvidenceCaptureSession,
  type AudioEvidenceCaptureEngine,
} from 'lib/audio-core/pipeline/AudioEvidenceCaptureSession';
import { InMemoryPcm16SampleStore } from 'lib/audio-core/pipeline/InMemoryPcm16SampleStore';
import { createSpeechAudioProcessingEngine } from 'lib/audio-core/pipeline/SpeechAudioProcessingEngine';
import { createReplayEvidencePolicy } from 'lib/audio-core/pipeline/speechAudioProcessingTypes';
import { AudioCaptureSession } from '../capture/AudioCaptureSession';
import type { AudioDataListener, AudioInput } from '../capture/AudioInput';
import {
  type AudioSpeechStats,
  createAudioSpeechStatsTracker,
} from '../speech/audioSpeechActivity';
import type { AudioFileWriter } from './AudioFileWriter';

export type RecordingOptions = {
  path: string;
  captureConfig?: AudioCaptureConfig;
};

/** 宿主为当前 PCM 格式和来源创建统一证据 Engine 的参数。 */
export type AudioRecordingEngineFactoryInput = {
  /** 当前录音锁定的 PCM 格式。 */
  format: AudioFormat;
  /** 当前录音锁定的物理音频来源。 */
  source: AudioChunk['source'];
};

/** 伴随录音只依赖 Engine 工厂，不依赖具体 VAD 或 Provider。 */
export type AudioRecordingEngineFactory = (
  /** 当前录音生命周期的固定格式和来源。 */
  input: AudioRecordingEngineFactoryInput
) => AudioEvidenceCaptureEngine;

/** 将采集配置转换成可落证据元数据的无敏感摘要。 */
const toEvidenceCaptureConfig = (
  config: AudioCaptureConfig
): Record<string, string | number | boolean> => {
  const summary: Record<string, string | number | boolean> = {};
  for (const [key, value] of Object.entries(config)) {
    if (value !== undefined) {
      summary[key] = value;
    }
  }
  return summary;
};

const isSameFormat = (left: AudioFormat, right: AudioFormat): boolean =>
  left.sampleRate === right.sampleRate &&
  left.channels === right.channels &&
  left.bitDepth === right.bitDepth;

/** 创建默认的 energy VAD 证据 Engine；生产宿主可注入其他 VAD provider。 */
const createDefaultRecordingEngine: AudioRecordingEngineFactory = ({
  format,
  source,
}) =>
  createSpeechAudioProcessingEngine({
    profile: 'replay_evidence',
    format,
    source,
    policy: createReplayEvidencePolicy({
      sileroRefineEnabled: false,
    }),
  });

export class AudioRecordingSession {
  private readonly captureSession: AudioCaptureSession;
  private readonly fileWriter: AudioFileWriter;
  private evidenceCapture: AudioEvidenceCapture | null = null;
  private onChunk: AudioDataListener | null = null;
  private outputPath: string | null = null;
  private captureConfig: Record<string, string | number | boolean> = {};
  private format: AudioFormat | null = null;
  private source: AudioChunk['source'] | null = null;
  private readonly speechStats = createAudioSpeechStatsTracker();
  private segmentSequence = 0;
  private readonly reportedEvidenceFailures = new Set<AudioEvidenceFailureStage>();

  constructor(
    input: AudioInput,
    fileWriter: AudioFileWriter,
    /** 可注入的统一证据 Engine 工厂；生产环境可由宿主替换 VAD provider。 */
    private readonly createEngine: AudioRecordingEngineFactory =
      createDefaultRecordingEngine,
    /** 中文：把己方音频公共证据失败交给 preload 统一归一化和 UI 交付。 */
    private readonly onEvidenceError?: AudioEvidenceFailureListener
  ) {
    this.captureSession = new AudioCaptureSession(input);
    this.fileWriter = fileWriter;
  }

  getState() {
    return this.captureSession.getState();
  }

  onData(listener: AudioDataListener) {
    this.captureSession.onData(listener);
  }

  offData(listener: AudioDataListener) {
    this.captureSession.offData(listener);
  }

  async start(options: RecordingOptions) {
    if (this.evidenceCapture || this.onChunk) {
      throw new Error('Recording already running');
    }

    this.outputPath = options.path;
    this.captureConfig = toEvidenceCaptureConfig(options.captureConfig ?? {});
    this.format = null;
    this.source = null;
    this.speechStats.reset();
    this.reportedEvidenceFailures.clear();
    this.onChunk = chunk => this.handleChunk(chunk);
    this.captureSession.onData(this.onChunk);

    try {
      await this.captureSession.start(options.captureConfig ?? {});
    } catch (error) {
      this.captureSession.offData(this.onChunk);
      this.resetRecordingState();
      this.reportEvidenceFailure('start', error);
      throw error;
    }
  }

  async stop(): Promise<
    | { captured: false }
    | ({
        captured: true;
        /** VAD compact 移除的静音时长，单位毫秒。 */
        removedSilenceMs?: number;
        /** 检测到的语音片段数量。 */
        speechSegmentsCount?: number;
        /** 实际用于本地复盘音频处理的 VAD 引擎。 */
        vadEngine?: 'energy' | 'silero';
        /** 是否启用片段压缩。 */
        compactEnabled?: boolean;
        /** 最终输出是 compact 还是 raw fallback。 */
        outputKind?: 'compact' | 'raw_fallback';
        /** 统一处理算法版本。 */
        processingVersion?: number;
      } & AudioSpeechStats)
  > {
    const currentEvidenceCapture = this.evidenceCapture;
    const listener = this.onChunk;
    if (!listener || !this.outputPath) {
      return { captured: false };
    }

    try {
      await this.captureSession.stop();
      this.captureSession.offData(listener);

      if (!currentEvidenceCapture) {
        return { captured: false };
      }

      const segment = await currentEvidenceCapture.stop(
        this.speechStats.getStats()
      );
      if (!segment) {
        return { captured: false };
      }

      return {
        captured: true,
        durationSec: segment.durationSec,
        effectiveSpeechSec: segment.effectiveSpeechSec,
        removedSilenceMs: segment.removedSilenceMs,
        speechSegmentsCount: segment.speechSegmentsCount,
        vadEngine: segment.vadEngine,
        compactEnabled: segment.compactEnabled,
        outputKind: segment.outputKind,
        processingVersion: segment.processingVersion,
      };
    } catch (error) {
      this.reportEvidenceFailure('stop', error);
      throw error;
    } finally {
      this.captureSession.offData(listener);
      this.resetRecordingState();
    }
  }

  private handleChunk(chunk: AudioChunk): void {
    try {
      if (!this.evidenceCapture) {
        this.format = chunk.format;
        this.source = chunk.source;
        const nextCapture = createAudioEvidenceCapture({
          createCaptureSession: input =>
            this.createEvidenceSession(input.format, input.source),
        });
        nextCapture.start({
          format: chunk.format,
          source: chunk.source,
          audioParty: 'local',
          captureConfig: { ...this.captureConfig },
        });
        this.evidenceCapture = nextCapture;
      } else if (
        !this.format ||
        !this.source ||
        !isSameFormat(this.format, chunk.format) ||
        this.source !== chunk.source
      ) {
        throw new Error('Audio format or source changed during recording');
      }

      this.evidenceCapture?.appendChunk(chunk);
      this.speechStats.addChunk(chunk);
    } catch (error) {
      this.reportEvidenceFailure('append', error);
      throw error;
    }
  }

  private reportEvidenceFailure(
    /** 中文：公共证据失败发生的生命周期阶段。 */
    stage: AudioEvidenceFailureStage,
    /** 中文：底层捕获、处理或保存异常。 */
    error: unknown
  ): void {
    if (this.reportedEvidenceFailures.has(stage)) {
      return;
    }
    this.reportedEvidenceFailures.add(stage);
    try {
      this.onEvidenceError?.(stage, error);
    } catch {
      // 中文：失败观察器异常不能覆盖原始录音/保存错误。
    }
  }

  private createEvidenceSession(
    /** 当前录音锁定的 PCM 格式。 */
    format: AudioFormat,
    /** 当前录音锁定的物理音频来源。 */
    source: AudioChunk['source']
  ): AudioEvidenceCaptureSession {
    const recordingPath = this.outputPath;
    if (!recordingPath) {
      throw new Error('Recording output path is missing');
    }

    const engine = this.createEngine({ format, source });

    return new AudioEvidenceCaptureSession({
      createStore: () => new InMemoryPcm16SampleStore(),
      createEngine: () => engine,
      nextSegmentId: () => {
        this.segmentSequence += 1;
        return `local_audio_${Date.now()}_${this.segmentSequence}`;
      },
      persistResult: async (_segmentId, result) => {
        await this.fileWriter.write(recordingPath, result.audio);
        return recordingPath;
      },
      now: () => Date.now(),
    });
  }

  private resetRecordingState(): void {
    this.evidenceCapture = null;
    this.onChunk = null;
    this.outputPath = null;
    this.captureConfig = {};
    this.format = null;
    this.source = null;
    this.speechStats.reset();
    this.reportedEvidenceFailures.clear();
  }
}
