// 共享音频活跃度计算，供 STT 和本地录音统计复用。
import type { AudioChunk } from 'shared/audio/types';

const SPEECH_ACTIVE_LEVEL_THRESHOLD = 0.06;

/** 音频片段语音统计；用于判断录音证据中的有效语音时长。 */
export type AudioSpeechStats = {
  /** 原始音频总时长，单位秒。 */
  durationSec: number;
  /** 通过能量阈值判定为有效语音的时长，单位秒。 */
  effectiveSpeechSec: number;
};

export const normalizeAudioChunkLevel = (chunk: AudioChunk): number => {
  const data = chunk.data;
  if (data.length === 0) {
    return 0;
  }
  let sumSquares = 0;
  for (const sample of data) {
    const normalized = sample / 32768;
    sumSquares += normalized * normalized;
  }
  const rms = Math.sqrt(sumSquares / data.length);
  return Math.max(0, Math.min(1, rms * 2.5));
};

export const isAudioChunkSpeechActive = (level: number): boolean => {
  return level >= SPEECH_ACTIVE_LEVEL_THRESHOLD;
};

export const getAudioChunkDurationSec = (chunk: AudioChunk): number => {
  const channels = Math.max(1, chunk.format.channels);
  const sampleRate = Math.max(1, chunk.format.sampleRate);
  return chunk.data.length / channels / sampleRate;
};

export const createAudioSpeechStatsTracker = () => {
  let durationSec = 0;
  let effectiveSpeechSec = 0;

  return {
    addChunk: (chunk: AudioChunk): void => {
      const chunkDurationSec = getAudioChunkDurationSec(chunk);
      durationSec += chunkDurationSec;
      if (isAudioChunkSpeechActive(normalizeAudioChunkLevel(chunk))) {
        effectiveSpeechSec += chunkDurationSec;
      }
    },
    getStats: (): AudioSpeechStats => ({
      durationSec,
      effectiveSpeechSec,
    }),
    reset: (): void => {
      durationSec = 0;
      effectiveSpeechSec = 0;
    },
  };
};
