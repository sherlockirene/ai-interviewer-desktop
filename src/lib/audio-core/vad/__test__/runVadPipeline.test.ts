import { describe, expect, it } from 'vitest';
import { runVadPipelineWithFallback } from '../pipeline/runVadPipeline';
import { createVadProviderRegistry } from '../registry/vadProviderRegistry';
import type { VadAnalyzeInput, VadAnalyzeResult } from '../contracts/vadTypes';

const createInput = (): VadAnalyzeInput => ({
  snapshot: {
    audio: new Uint8Array(0),
    format: { sampleRate: 16000, channels: 1, bitDepth: 16 },
    mimeType: 'audio/wav',
    source: 'system',
  },
  trimLeadingSilence: true,
  compactEnabled: true,
  minSpeechMs: 100,
  paddingMs: 80,
  shortSegmentMs: 120,
  maxFragmentationRatio: 0.7,
  minSegmentsForFragmentationCheck: 6,
});

const okResult = (providerId: string): VadAnalyzeResult => ({
  ok: true,
  providerId,
  output: {
    audio: new Uint8Array([1]),
    format: { sampleRate: 16000, channels: 1, bitDepth: 16 },
    mimeType: 'audio/wav',
    source: 'system',
  },
  segments: [{ startMs: 0, endMs: 200 }],
  metrics: {
    initMs: null,
    assetCheckMs: null,
    inferenceMs: 1,
    segmentCount: 1,
    speechMs: 200,
    removedSilenceMs: 0,
    shortSegmentCount: 0,
    fragmentationRatio: 0,
  },
});

describe('runVadPipelineWithFallback', () => {
  it('uses primary result when primary succeeds', async () => {
    const registry = createVadProviderRegistry({
      silero: { id: 'silero', analyze: async () => okResult('silero') },
      energy: { id: 'energy', analyze: async () => okResult('energy') },
    });

    const result = await runVadPipelineWithFallback({
      config: { engine: 'silero', mode: 'replace', shadowEnabled: true },
      analyzeInput: createInput(),
      registry,
      fallbackEngine: 'energy',
    });

    expect(result.usedFallback).toBe(false);
    expect(result.selectedResult?.providerId).toBe('silero');
  });

  it('falls back to secondary on replace mode failure', async () => {
    const registry = createVadProviderRegistry({
      silero: {
        id: 'silero',
        analyze: async () => ({ ...okResult('silero'), ok: false, output: null }),
      },
      energy: { id: 'energy', analyze: async () => okResult('energy') },
    });

    const result = await runVadPipelineWithFallback({
      config: { engine: 'silero', mode: 'replace', shadowEnabled: true },
      analyzeInput: createInput(),
      registry,
      fallbackEngine: 'energy',
    });

    expect(result.usedFallback).toBe(true);
    expect(result.fallbackResult?.providerId).toBe('energy');
    expect(result.selectedResult?.providerId).toBe('energy');
  });
});
