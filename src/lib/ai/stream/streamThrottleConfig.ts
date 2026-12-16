// src/lib/ai/stream/streamThrottleConfig.ts
export type StreamThrottleSettings = {
  enabled: boolean;
  contentBaseInterval: number;  // 正文基础间隔 (ms)
  reasoningBaseInterval: number; // 推理基础间隔 (ms)
};

export const DEFAULT_STREAM_THROTTLE_SETTINGS: StreamThrottleSettings = {
  enabled: true,
  contentBaseInterval: 30,
  reasoningBaseInterval: 50,
};

export const STREAM_THROTTLE_BOUNDS = {
  MIN_INTERVAL: 30,
  MAX_INTERVAL: 100,
  LARGE_CHUNK_THRESHOLD: 10240, // 10KB
  MAX_ACCUMULATED_LENGTH: 51200, // 50KB
  SPEED_WINDOW_MS: 100, // 速度计算窗口
} as const;
