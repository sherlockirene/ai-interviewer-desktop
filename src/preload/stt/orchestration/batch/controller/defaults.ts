// Shared defaults and local types for STT batch controller runtime.
import type { SentenceVadRuntimeConfig } from '../capture/runtimeConfig';

export type SentenceWindowConfig = {
  windowSeconds: number;
  trimLeadingSilence: boolean;
  minSpeechMs: number;
};

export type SentenceVadConfig = SentenceVadRuntimeConfig;

export const DEFAULT_SENTENCE_WINDOW_CONFIG: SentenceWindowConfig = {
  windowSeconds: 60,
  trimLeadingSilence: true,
  minSpeechMs: 300,
};

export const DEFAULT_SENTENCE_VAD_CONFIG: SentenceVadConfig = {
  engine: 'energy',
  compactEnabled: true,
};
