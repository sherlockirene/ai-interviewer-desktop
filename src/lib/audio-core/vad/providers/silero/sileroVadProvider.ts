import { analyzeSileroVadSnapshot } from './sileroVadEngine';
import type { SileroVadAnalyzeInput } from './sileroVadTypes';
import type { VadProvider } from '../../contracts/vadProvider';
import type { VadAnalyzeInput, VadAnalyzeResult } from '../../contracts/vadTypes';

export type SileroVadProviderOptions = {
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

export const createSileroVadProvider = (
  options: SileroVadProviderOptions
): VadProvider => {
  return {
    id: 'silero',
    analyze: async (input: VadAnalyzeInput): Promise<VadAnalyzeResult> => {
      const sileroInput: SileroVadAnalyzeInput = {
        snapshot: input.snapshot,
        trimLeadingSilence: input.trimLeadingSilence,
        compactEnabled: input.compactEnabled,
        minSpeechMs: input.minSpeechMs,
        paddingMs: input.paddingMs,
        shortSegmentMs: input.shortSegmentMs,
        maxFragmentationRatio: input.maxFragmentationRatio,
        minSegmentsForFragmentationCheck: input.minSegmentsForFragmentationCheck,
        modelUrl: options.modelUrl,
        onnxWASMBasePath: options.onnxWASMBasePath,
        onnxWasmUrl: options.onnxWasmUrl,
        onnxMjsUrl: options.onnxMjsUrl,
        initTimeoutMs: options.initTimeoutMs,
        inferenceTimeoutMs: options.inferenceTimeoutMs,
        validateAssets: options.validateAssets,
      };

      const result = await analyzeSileroVadSnapshot(sileroInput);
      return {
        providerId: 'silero',
        ...result,
      };
    },
  };
};

