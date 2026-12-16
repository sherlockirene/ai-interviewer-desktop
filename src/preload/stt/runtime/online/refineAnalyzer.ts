// Online refine analyzer for converting provisional segments into cloud patches.
import { WavPcm16Encoder } from 'lib/audio-core/encoder/WavPcm16Encoder';
import {
  createVadProviderRegistry,
  runVadPipelineWithFallback,
} from 'lib/audio-core/vad';
import {
  getAudioVadSileroInferenceTimeoutMs,
  getAudioVadSileroInitTimeoutMs,
} from 'lib/audio-core/config/audioCoreFlags';
import type { AudioFormat } from 'shared/audio/types';
import type { SttAudioInput } from 'shared/stt/types';
import { resolveSileroVadAssetPaths } from '../silero/assets';
import { createSttSileroVadProvider } from '../silero/provider';
import type { SttOnlineRefinePatch } from './refineQueue';
import type { VadFallbackReason } from 'lib/audio-core/vad';

const WAV_HEADER_BYTES = 44;

export type SttOnlineRefineAnalyzerTask = {
  id: string;
  startMs: number;
  endMs: number;
  timelineEndMs?: number;
  samples: Int16Array;
};

type SttOnlineRefineAnalyzerOptions = {
  format: AudioFormat;
  source: 'system' | 'device';
  minSpeechMs?: number;
  analyzeSnapshot?: (
    snapshot: SttAudioInput
  ) => Promise<SttOnlineRefineAnalysisResult>;
};

export type SttOnlineRefineAnalysisResult =
  | {
      kind: 'output';
      output: SttAudioInput;
    }
  | {
      kind: 'no_output';
      reason: VadFallbackReason | 'no_output';
    };

type SttOnlineRefineNoOutputReason = VadFallbackReason | 'no_output';

const isTransientSileroFailure = (
  reason: SttOnlineRefineNoOutputReason
): boolean => {
  return (
    reason === 'init_failed' ||
    reason === 'init_timeout' ||
    reason === 'asset_check_failed' ||
    reason === 'inference_failed' ||
    reason === 'inference_timeout'
  );
};

const decodeWavPcm16 = (audio: Uint8Array): Int16Array => {
  if (audio.byteLength <= WAV_HEADER_BYTES) {
    return new Int16Array();
  }
  const pcmBytes = audio.byteLength - WAV_HEADER_BYTES;
  const sampleCount = Math.floor(pcmBytes / 2);
  if (sampleCount <= 0) {
    return new Int16Array();
  }
  const view = new DataView(
    audio.buffer,
    audio.byteOffset + WAV_HEADER_BYTES,
    sampleCount * 2
  );
  const pcm = new Int16Array(sampleCount);
  for (let i = 0; i < sampleCount; i += 1) {
    pcm[i] = view.getInt16(i * 2, true);
  }
  return pcm;
};

const computeActivityRatio = (input: {
  samples: Int16Array;
  sampleRate: number;
  thresholdAbs: number;
}): number => {
  const frameSize = Math.max(1, Math.floor((input.sampleRate * 20) / 1000));
  let totalFrames = 0;
  let activeFrames = 0;
  for (let offset = 0; offset < input.samples.length; offset += frameSize) {
    totalFrames += 1;
    const end = Math.min(input.samples.length, offset + frameSize);
    let framePeak = 0;
    for (let index = offset; index < end; index += 1) {
      const abs = Math.abs(input.samples[index] ?? 0);
      if (abs > framePeak) {
        framePeak = abs;
      }
    }
    if (framePeak >= input.thresholdAbs) {
      activeFrames += 1;
    }
  }
  if (totalFrames <= 0) {
    return 0;
  }
  return activeFrames / totalFrames;
};

const isLikelyImpulseNoise = (input: {
  samples: Int16Array;
  sampleRate: number;
}): boolean => {
  if (input.samples.length <= 0 || input.sampleRate <= 0) {
    return false;
  }
  let peakAbs = 0;
  let sumAbs = 0;
  for (const sample of input.samples) {
    const abs = Math.abs(sample);
    sumAbs += abs;
    if (abs > peakAbs) {
      peakAbs = abs;
    }
  }
  if (peakAbs < 6_000) {
    return false;
  }
  const meanAbs = sumAbs / input.samples.length;
  if (meanAbs <= 0) {
    return true;
  }
  const crestFactor = peakAbs / Math.max(1, meanAbs);
  const activeThresholdAbs = Math.max(500, peakAbs * 0.12, meanAbs * 2.5);
  const activityRatio = computeActivityRatio({
    samples: input.samples,
    sampleRate: input.sampleRate,
    thresholdAbs: activeThresholdAbs,
  });
  const durationMs = (input.samples.length / input.sampleRate) * 1000;
  return durationMs <= 2_000 && crestFactor >= 16 && activityRatio <= 0.2;
};

const createDefaultAnalyzeSnapshot = (options: {
  minSpeechMs?: number;
}) => {
  return async (
    snapshot: SttAudioInput
  ): Promise<SttOnlineRefineAnalysisResult> => {
    const assets = resolveSileroVadAssetPaths();
    const sileroProvider = createSttSileroVadProvider({
      modelUrl: assets.modelUrl,
      onnxWASMBasePath: assets.onnxWASMBasePath,
      onnxWasmUrl: assets.onnxWasmUrl,
      onnxMjsUrl: assets.onnxMjsUrl,
      initTimeoutMs: getAudioVadSileroInitTimeoutMs(),
      inferenceTimeoutMs: getAudioVadSileroInferenceTimeoutMs(),
    });
    const registry = createVadProviderRegistry({
      silero: sileroProvider,
    });
    const result = await runVadPipelineWithFallback({
      config: {
        engine: 'silero',
        mode: 'replace',
        shadowEnabled: false,
      },
      registry,
      analyzeInput: {
        snapshot,
        trimLeadingSilence: true,
        compactEnabled: true,
        minSpeechMs: options.minSpeechMs,
        paddingMs: 80,
        shortSegmentMs: 120,
        maxFragmentationRatio: 0.7,
        minSegmentsForFragmentationCheck: 6,
      },
      // Refine stage intentionally avoids energy fallback: if silero cannot
      // detect speech, we should be able to drop pure-noise pending slices.
      fallbackEngine: undefined,
    });
    const selected = result.selectedResult;
    if (!selected?.ok) {
      return {
        kind: 'no_output',
        reason: selected?.fallbackReason ?? 'no_output',
      };
    }
    if (!selected.output) {
      return {
        kind: 'no_output',
        reason: 'no_output',
      };
    }
    return {
      kind: 'output',
      output: selected.output,
    };
  };
};

export const createSttOnlineRefineAnalyzer = (
  options: SttOnlineRefineAnalyzerOptions
) => {
  const encoder = new WavPcm16Encoder();
  const analyzeSnapshot =
    options.analyzeSnapshot ??
    createDefaultAnalyzeSnapshot({
      minSpeechMs: options.minSpeechMs,
    });

  return {
    analyze: async (
      task: SttOnlineRefineAnalyzerTask
    ): Promise<SttOnlineRefinePatch> => {
      if (task.endMs <= task.startMs) {
        return { kind: 'noop', reason: 'no_output' };
      }
      const input = encoder.encode(task.samples, options.format);
      const snapshot: SttAudioInput = {
        audio: input.bytes,
        format: options.format,
        mimeType: input.mimeType,
        source: options.source,
      };
      const refined = await analyzeSnapshot(snapshot);
      if (refined.kind === 'no_output') {
        if (isTransientSileroFailure(refined.reason)) {
          return { kind: 'noop', reason: 'no_output' };
        }
        return {
          kind: 'drop',
          startMs: task.startMs,
          endMs: task.endMs,
        };
      }
      const refinedPcm = decodeWavPcm16(refined.output.audio);
      if (refinedPcm.length <= 0) {
        return {
          kind: 'drop',
          startMs: task.startMs,
          endMs: task.endMs,
        };
      }
      if (
        isLikelyImpulseNoise({
          samples: refinedPcm,
          sampleRate: options.format.sampleRate,
        })
      ) {
        return {
          kind: 'drop',
          startMs: task.startMs,
          endMs: task.endMs,
        };
      }
      return {
        kind: 'replace',
        startMs: task.startMs,
        endMs: task.endMs,
        samples: refinedPcm,
      };
    },
  };
};
