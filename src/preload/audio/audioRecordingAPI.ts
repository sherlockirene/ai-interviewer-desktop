import { createHash } from 'node:crypto';
// Audio recording API wrapper for renderer calls.
import { readFile, unlink } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import type { AppError } from 'shared/appError';
import {
  type AudioEvidenceFailureStage,
  createAudioEvidenceFailure,
} from 'shared/audio/audioEvidenceError';
import { AudioRecordingSession } from '../../lib/audio/recording/AudioRecordingSession';
import type { AudioCaptureConfig } from '../../shared/audio/types';
import { createNodeReplayEvidenceEngine } from '../stt/runtime/replay/replayEvidenceProcessingFactory';
import { formatPreloadError } from '../utils/formatPreloadError';
import { NodeAudioFileWriter } from './NodeAudioFileWriter';
import { SystemAudioInput } from './SystemAudioInput';
import { getRecordingsDirectory } from './recordingsDirectory';

export type AudioRecordingApiStartOptions = {
  /** 录音输出路径；缺失时由 preload 生成默认本地 WAV 路径。 */
  path?: string;
  /** 音频采集配置；用于选择 system 或具体输入设备。 */
  captureConfig?: AudioCaptureConfig;
};

export type AudioRecordingApiStartResult = {
  /** 实际写入的录音路径；renderer 用它绑定复盘音频证据。 */
  path: string;
};

export type AudioRecordingApiStopResult = {
  /** 是否实际捕获到可写入的音频数据。 */
  captured: boolean;
  /** 原始录音总时长，单位秒。 */
  durationSec?: number;
  /** 通过语音活跃度判定的有效语音时长，单位秒。 */
  effectiveSpeechSec?: number;
  /** VAD compact 移除的静音时长，单位毫秒。 */
  removedSilenceMs?: number;
  /** VAD 检测到的语音片段数量。 */
  speechSegmentsCount?: number;
  /** 本地复盘音频实际使用的 VAD 引擎。 */
  vadEngine?: 'energy' | 'silero';
  /** 是否启用 VAD compact 输出。 */
  compactEnabled?: boolean;
  /** 最终输出是 compact 还是 raw fallback。 */
  outputKind?: 'compact' | 'raw_fallback';
  /** 统一处理算法版本。 */
  processingVersion?: number;
};

export type AudioRecordingApiReadPlaybackAudioOptions = {
  /** 需要播放的复盘音频路径；必须来自应用录音目录或历史临时录音。 */
  path: string;
};

export type AudioRecordingApiReadPlaybackAudioResult = {
  /** 复盘音频 WAV 字节；renderer 会转换为 Blob URL 播放。 */
  audio: ArrayBuffer;
  /** 音频 MIME 类型；用于 Blob 播放。 */
  mimeType: 'audio/wav';
};

export type AudioRecordingApiDeletePlaybackAudioOptions = {
  /** 需要删除的复盘音频路径；必须来自应用录音目录或历史临时录音。 */
  path: string;
};

/** 中文：Renderer 订阅的公共己方音频证据失败监听器。 */
type AudioEvidenceErrorListener = (error: AppError) => void;

const audioEvidenceErrorListeners = new Set<AudioEvidenceErrorListener>();

const emitAudioEvidenceError = (
  /** 中文：公共证据失败发生的生命周期阶段。 */
  stage: AudioEvidenceFailureStage,
  /** 中文：底层捕获、处理或保存异常。 */
  error: unknown
): void => {
  const normalizedError = createAudioEvidenceFailure(stage, error);
  for (const listener of audioEvidenceErrorListeners) {
    try {
      listener(normalizedError);
    } catch {
      // 中文：Renderer 观察器异常不能改变本地录音生命周期。
    }
  }
};

const session = new AudioRecordingSession(
  new SystemAudioInput(),
  new NodeAudioFileWriter(),
  ({ format, source }) =>
    createNodeReplayEvidenceEngine({
      format,
      source,
    }),
  emitAudioEvidenceError
);
const createDefaultLocalRecordingPath = (): string => {
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  return path.join(
    getRecordingsDirectory(),
    `ai-interviewer-local-audio-${timestamp}.wav`
  );
};

const isPathInside = (targetPath: string, parentPath: string): boolean => {
  const relativePath = path.relative(parentPath, targetPath);
  return (
    relativePath.length === 0 ||
    (!relativePath.startsWith('..') && !path.isAbsolute(relativePath))
  );
};

const isAllowedLegacyTempRecordingPath = (recordingPath: string): boolean => {
  const resolvedTempDirectory = path.resolve(os.tmpdir());
  const resolvedRecordingPath = path.resolve(recordingPath);
  return (
    isPathInside(resolvedRecordingPath, resolvedTempDirectory) &&
    path
      .basename(resolvedRecordingPath)
      .startsWith('ai-interviewer-local-audio-') &&
    path.extname(resolvedRecordingPath).toLowerCase() === '.wav'
  );
};

const assertAllowedPlaybackPath = (recordingPath: string): void => {
  const resolvedRecordingPath = path.resolve(recordingPath);
  const userDataPath = path.resolve(getRecordingsDirectory());
  if (
    isPathInside(resolvedRecordingPath, userDataPath) ||
    isAllowedLegacyTempRecordingPath(resolvedRecordingPath)
  ) {
    return;
  }
  throw new Error('audio playback path is not allowed');
};

const toArrayBuffer = (buffer: Buffer): ArrayBuffer => {
  const copy = new Uint8Array(buffer.byteLength);
  copy.set(buffer);
  return copy.buffer;
};

/**
 * Create the audio recording API surface exposed to the renderer.
 */
export const createAudioRecordingAPI = () => {
  return {
    /** 将已生成的 WAV 写入现有录音目录，供复盘播放与转写使用。 */
    saveGeneratedPlaybackAudio: async (input: {
      /** 持久语音资产标识。 */ assetId: string;
      /** 合成后的 WAV 字节。 */ audio: ArrayBuffer;
    }): Promise<{ path: string }> => {
      if (
        !input.assetId.trim() ||
        !(input.audio instanceof ArrayBuffer) ||
        input.audio.byteLength < 44 ||
        input.audio.byteLength > 10 * 1024 * 1024
      )
        throw new Error('generated_audio_invalid');
      const name = createHash('sha256').update(input.assetId).digest('hex');
      const output = path.join(
        getRecordingsDirectory(),
        `generated-${name}.wav`
      );
      await new NodeAudioFileWriter().write(
        output,
        new Uint8Array(input.audio)
      );
      return { path: output };
    },
    start: async (
      options: AudioRecordingApiStartOptions
    ): Promise<AudioRecordingApiStartResult> => {
      try {
        const recordingPath = options.path || createDefaultLocalRecordingPath();
        await session.start({
          ...options,
          path: recordingPath,
        });
        return { path: recordingPath };
      } catch (error) {
        throw new Error(formatPreloadError(error));
      }
    },
    stop: async (): Promise<AudioRecordingApiStopResult> => {
      try {
        return await session.stop();
      } catch (error) {
        throw new Error(formatPreloadError(error));
      }
    },
    getState: () => session.getState(),
    onAudioEvidenceError: (listener: AudioEvidenceErrorListener) => {
      audioEvidenceErrorListeners.add(listener);
      return () => {
        audioEvidenceErrorListeners.delete(listener);
      };
    },
    onData: (callback: Parameters<typeof session.onData>[0]) => {
      session.onData(callback);
      return () => session.offData(callback);
    },
    readPlaybackAudio: async (
      options: AudioRecordingApiReadPlaybackAudioOptions
    ): Promise<AudioRecordingApiReadPlaybackAudioResult> => {
      try {
        assertAllowedPlaybackPath(options.path);
        const audio = await readFile(options.path);
        return {
          audio: toArrayBuffer(audio),
          mimeType: 'audio/wav',
        };
      } catch (error) {
        throw new Error(formatPreloadError(error));
      }
    },
    deletePlaybackAudio: async (
      options: AudioRecordingApiDeletePlaybackAudioOptions
    ): Promise<void> => {
      try {
        assertAllowedPlaybackPath(options.path);
        await unlink(options.path);
      } catch (error) {
        throw new Error(formatPreloadError(error));
      }
    },
  };
};
