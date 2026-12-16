// Runtime utility helpers shared by batchController.
import {
  isAudioChunkSpeechActive,
  normalizeAudioChunkLevel,
} from 'lib/audio/speech/audioSpeechActivity';

const DEFAULT_WINDOW_SECONDS = 60;
const DEFAULT_MIN_SPEECH_MS = 300;
const MIN_WINDOW_SECONDS = 10;
const MAX_WINDOW_SECONDS = 60;
const MIN_SPEECH_MS = 100;
const MAX_SPEECH_MS = 10_000;
const SPEECH_ACTIVE_LEVEL_THRESHOLD = 0.06;
const ADAPTIVE_NOISE_SMOOTHING_IDLE = 0.15;
const ADAPTIVE_NOISE_SMOOTHING_SPEECH = 0.02;
const ADAPTIVE_ENTER_RATIO = 2.2;
const ADAPTIVE_EXIT_RATIO = 1.6;
const ADAPTIVE_ENTER_OFFSET = 0.015;
const ADAPTIVE_EXIT_OFFSET = 0.01;
const ADAPTIVE_MIN_NOISE_FLOOR = 0.005;
const ADAPTIVE_WARMUP_FRAMES = 8;

export type SentenceVadRuntimeConfig = {
  engine: 'energy' | 'silero';
  compactEnabled: boolean;
};

export const resolveWindowSeconds = (value?: number): number => {
  if (typeof value !== 'number' || Number.isNaN(value)) {
    return DEFAULT_WINDOW_SECONDS;
  }
  return Math.max(
    MIN_WINDOW_SECONDS,
    Math.min(MAX_WINDOW_SECONDS, Math.floor(value))
  );
};

export const resolveMinSpeechMs = (value?: number): number => {
  if (typeof value !== 'number' || Number.isNaN(value)) {
    return DEFAULT_MIN_SPEECH_MS;
  }
  return Math.max(MIN_SPEECH_MS, Math.min(MAX_SPEECH_MS, Math.floor(value)));
};

export const applySentenceVadConfig = (
  config: SentenceVadRuntimeConfig
): void => {
  const engine = config.engine === 'silero' ? 'silero' : 'energy';
  const compact = config.compactEnabled ? 'true' : 'false';
  process.env.AUDIO_VAD_ENGINE = engine;
  process.env['audio.vad.engine'] = engine;
  process.env.AUDIO_VAD_COMPACT_ENABLED = compact;
  process.env['audio.vad.compact'] = compact;
};

export const normalizeChunkLevel = normalizeAudioChunkLevel;

export const isChunkSpeechActive = isAudioChunkSpeechActive;

export const createAdaptiveSpeechGate = () => {
  let noiseFloor = SPEECH_ACTIVE_LEVEL_THRESHOLD * 0.35;
  let speechActive = false;
  let warmupFrames = 0;

  return {
    process: (level: number): boolean => {
      const normalized = Math.max(0, Math.min(1, level));
      const smoothing = speechActive
        ? ADAPTIVE_NOISE_SMOOTHING_SPEECH
        : ADAPTIVE_NOISE_SMOOTHING_IDLE;
      noiseFloor =
        noiseFloor * (1 - smoothing) +
        Math.min(normalized, noiseFloor * 2) * smoothing;
      noiseFloor = Math.max(ADAPTIVE_MIN_NOISE_FLOOR, noiseFloor);
      if (!speechActive && warmupFrames < ADAPTIVE_WARMUP_FRAMES) {
        warmupFrames += 1;
        return false;
      }

      const enterThreshold = Math.max(
        SPEECH_ACTIVE_LEVEL_THRESHOLD,
        noiseFloor * ADAPTIVE_ENTER_RATIO + ADAPTIVE_ENTER_OFFSET
      );
      const exitThreshold = Math.max(
        SPEECH_ACTIVE_LEVEL_THRESHOLD * 0.75,
        noiseFloor * ADAPTIVE_EXIT_RATIO + ADAPTIVE_EXIT_OFFSET
      );

      if (speechActive) {
        if (normalized < exitThreshold) {
          speechActive = false;
        }
        return speechActive;
      }

      if (normalized >= enterThreshold) {
        speechActive = true;
      }
      return speechActive;
    },
    reset: () => {
      noiseFloor = SPEECH_ACTIVE_LEVEL_THRESHOLD * 0.35;
      speechActive = false;
      warmupFrames = 0;
    },
  };
};
