import { describe, expect, it, vi } from 'vitest';

const runVadPipelineWithFallbackMock = vi.fn();

vi.mock('lib/audio-core/config/audioCoreFlags', () => ({
  getAudioVadSileroInitTimeoutMs: () => 200,
  getAudioVadSileroInferenceTimeoutMs: () => 200,
}));

vi.mock('../silero/assets', () => ({
  resolveSileroVadAssetPaths: () => ({
    modelUrl: 'model',
    onnxWASMBasePath: 'base',
    onnxWasmUrl: 'wasm',
    onnxMjsUrl: 'mjs',
  }),
}));

vi.mock('../silero/provider', () => ({
  createSttSileroVadProvider: () => ({
    id: 'silero',
    analyze: vi.fn(),
  }),
}));

vi.mock('lib/audio-core/vad', () => ({
  createVadProviderRegistry: () => ({ get: vi.fn() }),
  runVadPipelineWithFallback: runVadPipelineWithFallbackMock,
}));

describe('refineAnalyzer default path', () => {
  it('does not use energy fallback in refine stage', async () => {
    runVadPipelineWithFallbackMock.mockResolvedValue({
      primaryResult: {
        ok: false,
        providerId: 'silero',
        fallbackReason: 'no_segments',
        output: null,
        segments: [],
        metrics: {
          initMs: 0,
          assetCheckMs: 0,
          inferenceMs: 0,
          segmentCount: 0,
          speechMs: 0,
          removedSilenceMs: 0,
          shortSegmentCount: 0,
          fragmentationRatio: 0,
        },
      },
      selectedResult: {
        ok: false,
        providerId: 'silero',
        fallbackReason: 'no_segments',
        output: null,
        segments: [],
        metrics: {
          initMs: 0,
          assetCheckMs: 0,
          inferenceMs: 0,
          segmentCount: 0,
          speechMs: 0,
          removedSilenceMs: 0,
          shortSegmentCount: 0,
          fragmentationRatio: 0,
        },
      },
      fallbackResult: null,
      usedFallback: false,
    });

    const { createSttOnlineRefineAnalyzer } = await import('../refineAnalyzer');
    const analyzer = createSttOnlineRefineAnalyzer({
      format: {
        sampleRate: 16_000,
        channels: 1,
        bitDepth: 16,
      },
      source: 'system',
    });

    await analyzer.analyze({
      id: 'task',
      startMs: 0,
      endMs: 100,
      samples: new Int16Array([1, 2, 3]),
    });

    expect(runVadPipelineWithFallbackMock).toHaveBeenCalledTimes(1);
    const input = runVadPipelineWithFallbackMock.mock.calls[0]?.[0] as
      | { fallbackEngine?: unknown }
      | undefined;
    expect(input?.fallbackEngine).toBeUndefined();
  });
});
