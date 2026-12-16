import type { VadProvider } from 'lib/audio-core/vad';
import type { VadAnalyzeInput, VadAnalyzeResult } from 'lib/audio-core/vad';
import { analyzeSileroVadSnapshotViaRenderer } from './sttRendererSileroBridge';

export type SttSileroVadProviderOptions = {
  modelUrl: string;
  onnxWASMBasePath: string;
  onnxWasmUrl: string;
  onnxMjsUrl: string;
  initTimeoutMs: number;
  inferenceTimeoutMs: number;
};

export const createSttSileroVadProvider = (
  options: SttSileroVadProviderOptions
): VadProvider => {
  return {
    id: 'silero',
    analyze: async (input: VadAnalyzeInput): Promise<VadAnalyzeResult> => {
      const result = await analyzeSileroVadSnapshotViaRenderer({
        timeoutMs: options.initTimeoutMs,
        payload: {
          snapshot: input.snapshot,
          trimLeadingSilence: input.trimLeadingSilence,
          compactEnabled: input.compactEnabled,
          minSpeechMs: input.minSpeechMs,
          paddingMs: input.paddingMs,
          shortSegmentMs: input.shortSegmentMs,
          maxFragmentationRatio: input.maxFragmentationRatio,
          minSegmentsForFragmentationCheck:
            input.minSegmentsForFragmentationCheck,
          modelUrl: options.modelUrl,
          onnxWASMBasePath: options.onnxWASMBasePath,
          onnxWasmUrl: options.onnxWasmUrl,
          onnxMjsUrl: options.onnxMjsUrl,
          initTimeoutMs: options.initTimeoutMs,
          inferenceTimeoutMs: options.inferenceTimeoutMs,
        },
      });

      return {
        providerId: 'silero',
        ...result,
      };
    },
  };
};