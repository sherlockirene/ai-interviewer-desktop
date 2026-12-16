import type { SttAudioInput } from 'shared/stt/types';

export type VadSegment = {
  startMs: number;
  endMs: number;
};

export type VadMetrics = {
  initMs: number | null;
  assetCheckMs: number | null;
  inferenceMs: number;
  segmentCount: number;
  speechMs: number;
  removedSilenceMs: number;
  shortSegmentCount: number;
  fragmentationRatio: number;
};

export type VadFallbackReason =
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

export type VadAnalyzeInput = {
  snapshot: SttAudioInput;
  trimLeadingSilence: boolean;
  compactEnabled: boolean;
  minSpeechMs?: number;
  /** 单个候选语音片段必须持续的最短时间；缺失时兼容在线链路原有门槛。 */
  minSpeechSegmentMs?: number;
  paddingMs: number;
  shortSegmentMs: number;
  maxFragmentationRatio: number;
  minSegmentsForFragmentationCheck: number;
};

export type VadAnalyzeResult = {
  ok: boolean;
  providerId: string;
  fallbackReason?: VadFallbackReason;
  errorMessage?: string;
  output: SttAudioInput | null;
  segments: VadSegment[];
  metrics: VadMetrics;
};

export const createBaseVadMetrics = (): VadMetrics => ({
  initMs: null,
  assetCheckMs: null,
  inferenceMs: 0,
  segmentCount: 0,
  speechMs: 0,
  removedSilenceMs: 0,
  shortSegmentCount: 0,
  fragmentationRatio: 0,
});
