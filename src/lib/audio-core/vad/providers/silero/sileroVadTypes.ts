// Shared type contracts for Silero VAD analysis.
import type { SttAudioInput } from 'shared/stt/types';

export type SileroVadSegment = {
  startMs: number;
  endMs: number;
};

export type SileroVadFallbackReason =
  | 'disabled'
  | 'init_failed'
  | 'init_timeout'
  | 'asset_check_failed'
  | 'inference_failed'
  | 'inference_timeout'
  | 'no_segments'
  | 'over_fragmented'
  | 'empty_compaction'
  | 'unsupported_format';

export type SileroVadMetrics = {
  initMs: number | null;
  assetCheckMs: number | null;
  inferenceMs: number;
  segmentCount: number;
  speechMs: number;
  removedSilenceMs: number;
  shortSegmentCount: number;
  fragmentationRatio: number;
};

export type SileroVadAnalyzeResult = {
  ok: boolean;
  fallbackReason?: SileroVadFallbackReason;
  errorMessage?: string;
  output: SttAudioInput | null;
  segments: SileroVadSegment[];
  metrics: SileroVadMetrics;
};

export type SileroVadAnalyzeInput = {
  snapshot: SttAudioInput;
  trimLeadingSilence: boolean;
  compactEnabled: boolean;
  minSpeechMs?: number;
  paddingMs: number;
  shortSegmentMs: number;
  maxFragmentationRatio: number;
  minSegmentsForFragmentationCheck: number;
  modelUrl: string;
  onnxWASMBasePath: string;
  onnxWasmUrl: string;
  onnxMjsUrl: string;
  initTimeoutMs: number;
  inferenceTimeoutMs: number;
  validateAssets: () => Promise<{
    ok: boolean;
    elapsedMs: number;
    errorMessage?: string | null;
  }>;
};
