import { describe, expect, it, vi } from 'vitest';
import type { SttAudioInput } from 'shared/stt/types';
import {
  createSttOnlineRefineAnalyzer,
  type SttOnlineRefineAnalysisResult,
  type SttOnlineRefineAnalyzerTask,
} from '../refineAnalyzer';

const format = {
  sampleRate: 16_000,
  channels: 1,
  bitDepth: 16,
} as const;

const createTask = (id = 'task-1'): SttOnlineRefineAnalyzerTask => ({
  id,
  startMs: 100,
  endMs: 300,
  samples: new Int16Array([100, 200, 300, 400]),
});

const encodeSnapshot = (samples: Int16Array): SttAudioInput => {
  const dataSize = samples.length * 2;
  const wav = new Uint8Array(44 + dataSize);
  wav[0] = 0x52; // R
  wav[1] = 0x49; // I
  wav[2] = 0x46; // F
  wav[3] = 0x46; // F
  wav[8] = 0x57; // W
  wav[9] = 0x41; // A
  wav[10] = 0x56; // V
  wav[11] = 0x45; // E
  const view = new DataView(wav.buffer);
  let offset = 44;
  for (const sample of samples) {
    view.setInt16(offset, sample, true);
    offset += 2;
  }
  return {
    audio: wav,
    format,
    mimeType: 'audio/wav',
    source: 'system',
  };
};

const createImpulseNoiseSamples = (): Int16Array => {
  const samples = new Int16Array(16_000);
  for (let index = 0; index < samples.length; index += 1) {
    samples[index] = 0;
  }
  for (let index = 500; index < samples.length; index += 2_000) {
    samples[index] = 28_000;
    if (index + 1 < samples.length) {
      samples[index + 1] = -28_000;
    }
  }
  return samples;
};

const createSpeechLikeSamples = (): Int16Array => {
  const sampleRate = 16_000;
  const freqHz = 180;
  const amplitude = 4_000;
  const samples = new Int16Array(sampleRate);
  for (let index = 0; index < samples.length; index += 1) {
    const value = Math.sin((2 * Math.PI * freqHz * index) / sampleRate);
    samples[index] = Math.round(value * amplitude);
  }
  return samples;
};

describe('refineAnalyzer', () => {
  it('returns replace patch when analyzer produces refined audio', async () => {
    const analyzer = createSttOnlineRefineAnalyzer({
      format,
      source: 'system',
      analyzeSnapshot: vi.fn(async () => ({
        kind: 'output' as const,
        output: encodeSnapshot(new Int16Array([11, 22, 33])),
      })),
    });

    const patch = await analyzer.analyze(createTask());
    expect(patch.kind).toBe('replace');
    if (patch.kind !== 'replace') {
      throw new Error('Expected replace patch');
    }
    expect(Array.from(patch.samples)).toEqual([11, 22, 33]);
  });

  it('returns drop when analyzer has no refined output', async () => {
    const analyzer = createSttOnlineRefineAnalyzer({
      format,
      source: 'system',
      analyzeSnapshot: vi.fn(
        async (): Promise<SttOnlineRefineAnalysisResult> => ({
          kind: 'no_output',
          reason: 'no_segments',
        })
      ),
    });

    const patch = await analyzer.analyze(createTask());
    expect(patch).toEqual({
      kind: 'drop',
      startMs: 100,
      endMs: 300,
    });
  });

  it('returns noop when analyzer reports transient failure', async () => {
    const analyzer = createSttOnlineRefineAnalyzer({
      format,
      source: 'system',
      analyzeSnapshot: vi.fn(
        async (): Promise<SttOnlineRefineAnalysisResult> => ({
          kind: 'no_output',
          reason: 'inference_timeout',
        })
      ),
    });

    const patch = await analyzer.analyze(createTask('transient'));
    expect(patch).toEqual({
      kind: 'noop',
      reason: 'no_output',
    });
  });

  it('returns drop patch when refined output contains no PCM payload', async () => {
    const analyzer = createSttOnlineRefineAnalyzer({
      format,
      source: 'system',
      analyzeSnapshot: vi.fn(async () => ({
        kind: 'output' as const,
        output: encodeSnapshot(new Int16Array()),
      })),
    });

    const task = createTask('empty');
    const patch = await analyzer.analyze(task);
    expect(patch).toEqual({
      kind: 'drop',
      startMs: task.startMs,
      endMs: task.endMs,
    });
  });

  it('drops impulse-like refine output as pure noise patch', async () => {
    const analyzer = createSttOnlineRefineAnalyzer({
      format,
      source: 'system',
      analyzeSnapshot: vi.fn(async () => ({
        kind: 'output' as const,
        output: encodeSnapshot(createImpulseNoiseSamples()),
      })),
    });

    const task = createTask('impulse-noise');
    const patch = await analyzer.analyze(task);
    expect(patch).toEqual({
      kind: 'drop',
      startMs: task.startMs,
      endMs: task.endMs,
    });
  });

  it('keeps speech-like refine output and returns replace patch', async () => {
    const analyzer = createSttOnlineRefineAnalyzer({
      format,
      source: 'system',
      analyzeSnapshot: vi.fn(async () => ({
        kind: 'output' as const,
        output: encodeSnapshot(createSpeechLikeSamples()),
      })),
    });

    const patch = await analyzer.analyze(createTask('speech-like'));
    expect(patch.kind).toBe('replace');
    if (patch.kind !== 'replace') {
      throw new Error('Expected replace patch');
    }
    expect(patch.samples.length).toBeGreaterThan(10_000);
  });
});
