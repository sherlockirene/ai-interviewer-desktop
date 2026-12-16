// Core audio domain contracts shared by capture, policy, and STT boundaries.
import type { AudioFormat } from 'shared/audio/types';

export type AudioFrame = {
  data: Int16Array;
  format: AudioFormat;
  timestamp: number;
  source: 'system' | 'device';
};

export type Segment = {
  startMs: number;
  endMs: number;
  paddingMs?: number;
};

export type VadDecision = {
  isSpeech: boolean;
  speechProbability?: number;
  stateChange?: 'start' | 'end';
};

export type AudioStats = {
  durationMs: number;
  dataLen: number;
  base64Bytes: number;
  sampleRate: number;
  channels: number;
  bitDepth: number;
};

export type AudioArtifact = {
  audio: Uint8Array;
  format: AudioFormat;
  mimeType: string;
  source: 'system' | 'device';
  stats: AudioStats;
  stage?: string;
  meta?: Record<string, unknown>;
};
