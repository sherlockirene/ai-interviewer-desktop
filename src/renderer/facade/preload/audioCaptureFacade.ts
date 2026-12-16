import type { LocalAudioSegmentInput } from 'renderer/application/domain/replay/audioBindings';
import type { LocalAudioCapturePort } from 'renderer/application/flows/stt/sttEventHandlers';
// Preload-backed local audio capture facade for STT companion recording.
import type { AppError } from 'shared/appError';
import type { AudioCaptureConfig } from 'shared/audio/types';

import {
  createProviderNotConfiguredError,
  getAppAudioRecordingApi,
} from './calls/preloadInterviewFacade.calls';

type LocalRecordingSession = {
  /** 本地录音片段 ID；用于绑定和排查单次 STT 生命周期内的音频。 */
  segmentId: string;
  /** 本地录音开始时间；用于计算录音时长。 */
  startedAt: number;
  /** preload 实际写入的 WAV 文件路径。 */
  path: string;
  /** 本地录音采集配置；用于复盘时追踪设备来源。 */
  captureConfig: AudioCaptureConfig;
};

export class PreloadAudioCaptureFacade implements LocalAudioCapturePort {
  private session: LocalRecordingSession | null = null;

  constructor(private readonly now: () => number = () => Date.now()) {}

  /** 返回当前是否存在需要在发送边界封存的 local 录音。 */
  public isCapturing(): boolean {
    return this.session !== null;
  }

  /** 中文：把己方音频公共证据失败转交给 STT 协调器。 */
  public onAudioEvidenceError(
    /** 中文：接收已经归一化的公共音频证据错误。 */
    listener: (error: AppError) => void
  ): () => void {
    const audioRecordingApi = getAppAudioRecordingApi();
    return audioRecordingApi?.onAudioEvidenceError?.(listener) ?? (() => {});
  }

  public async start(config: AudioCaptureConfig): Promise<void> {
    const audioRecordingApi = getAppAudioRecordingApi();
    if (!audioRecordingApi?.start) {
      throw createProviderNotConfiguredError();
    }
    const startedAt = this.now();
    const segmentId = `local_audio_${startedAt}`;
    const result = await audioRecordingApi.start({
      captureConfig: config,
    });
    const path = result?.path;
    if (!path) {
      throw createProviderNotConfiguredError();
    }
    this.session = {
      segmentId,
      startedAt,
      path,
      captureConfig: config,
    };
  }

  public async stop(): Promise<LocalAudioSegmentInput | null> {
    const audioRecordingApi = getAppAudioRecordingApi();
    if (!audioRecordingApi?.stop) {
      return null;
    }
    const session = this.session;
    const stopResult = await audioRecordingApi.stop();
    this.session = null;
    if (!session) {
      return null;
    }
    if (stopResult && stopResult.captured === false) {
      return null;
    }
    const capturedAt = this.now();
    const fallbackDurationSec = Math.max(
      0,
      (capturedAt - session.startedAt) / 1_000
    );
    const durationSec =
      typeof stopResult?.durationSec === 'number'
        ? stopResult.durationSec
        : fallbackDurationSec;
    const effectiveSpeechSec =
      typeof stopResult?.effectiveSpeechSec === 'number'
        ? stopResult.effectiveSpeechSec
        : durationSec;
    return {
      segmentId: session.segmentId,
      durationSec,
      effectiveSpeechSec,
      removedSilenceMs: stopResult?.removedSilenceMs,
      speechSegmentsCount: stopResult?.speechSegmentsCount,
      vadEngine: stopResult?.vadEngine,
      compactEnabled: stopResult?.compactEnabled,
      outputKind: stopResult?.outputKind,
      processingVersion: stopResult?.processingVersion,
      storageRef: session.path,
      capturedAt,
      captureConfig: {
        mode: session.captureConfig.mode ?? 'device',
        deviceId: session.captureConfig.deviceId ?? '',
      },
    };
  }
}
