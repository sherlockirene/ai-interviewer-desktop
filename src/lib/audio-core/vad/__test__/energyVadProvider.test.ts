import { describe, expect, it } from 'vitest';
import { WavPcm16Encoder } from 'lib/audio-core/encoder/WavPcm16Encoder';
import { createEnergyVadProvider } from '../providers/energy/energyVadProvider';
import type { VadAnalyzeInput } from '../contracts/vadTypes';

const buildInput = (samples: Int16Array): VadAnalyzeInput => ({
  snapshot: {
    audio: new Uint8Array(samples.buffer),
    format: { sampleRate: 1000, channels: 1, bitDepth: 16 },
    mimeType: 'audio/wav',
    source: 'system',
  },
  trimLeadingSilence: true,
  compactEnabled: true,
  minSpeechMs: 20,
  paddingMs: 10,
  shortSegmentMs: 30,
  maxFragmentationRatio: 0.9,
  minSegmentsForFragmentationCheck: 2,
});

describe('createEnergyVadProvider', () => {
  it('returns fallback when no speech is detected', async () => {
    const provider = createEnergyVadProvider();
    const input = buildInput(new Int16Array(1000));

    const result = await provider.analyze(input);

    expect(result.ok).toBe(false);
    expect(result.fallbackReason).toBe('no_segments');
  });

  it('returns output and normalized segments when speech exists', async () => {
    const provider = createEnergyVadProvider();
    const samples = new Int16Array(1200);
    for (let index = 300; index < 500; index += 1) {
      samples[index] = 3000;
    }
    for (let index = 700; index < 900; index += 1) {
      samples[index] = 3200;
    }

    const result = await provider.analyze(buildInput(samples));

    expect(result.ok).toBe(true);
    expect(result.output).not.toBeNull();
    expect(result.segments.length).toBeGreaterThan(0);
    expect(result.metrics.segmentCount).toBe(result.segments.length);
    expect(result.metrics.speechMs).toBeGreaterThan(0);
  });

  it('supports wav payload input from encoder', async () => {
    const provider = createEnergyVadProvider();
    const encoder = new WavPcm16Encoder();
    const samples = new Int16Array(1200);
    for (let index = 300; index < 500; index += 1) {
      samples[index] = 3000;
    }
    for (let index = 700; index < 900; index += 1) {
      samples[index] = 3200;
    }
    const encoded = encoder.encode(samples, {
      sampleRate: 1000,
      channels: 1,
      bitDepth: 16,
    });

    const result = await provider.analyze({
      ...buildInput(samples),
      snapshot: {
        audio: encoded.bytes,
        format: { sampleRate: 1000, channels: 1, bitDepth: 16 },
        mimeType: encoded.mimeType,
        source: 'system',
      },
    });

    expect(result.ok).toBe(true);
    expect(result.segments.length).toBeGreaterThan(0);
  });

  it('rejects repeated transient noise below the replay minimum speech duration', async () => {
    const provider = createEnergyVadProvider();
    const samples = new Int16Array(4_000);
    for (let start = 100; start < samples.length; start += 200) {
      samples.fill(2_000, start, Math.min(samples.length, start + 30));
    }

    const result = await provider.analyze({
      ...buildInput(samples),
      minSpeechSegmentMs: 120,
      paddingMs: 80,
    });

    expect(result.ok).toBe(false);
    expect(result.fallbackReason).toBe('no_segments');
  });

  it('keeps sustained speech above the replay minimum speech duration', async () => {
    const provider = createEnergyVadProvider();
    const samples = new Int16Array(1_000);
    samples.fill(2_000, 300, 500);

    const result = await provider.analyze({
      ...buildInput(samples),
      minSpeechSegmentMs: 120,
      paddingMs: 80,
    });

    expect(result.ok).toBe(true);
    expect(result.segments).toHaveLength(1);
  });
});
