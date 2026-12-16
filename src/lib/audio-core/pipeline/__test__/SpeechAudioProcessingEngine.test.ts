// 统一语音音频处理引擎的 profile 与实例隔离契约测试。
import { describe, expect, it, vi } from 'vitest';

import type {
  VadAnalyzeResult,
  VadProvider,
} from 'lib/audio-core/vad';
import { decodeSnapshotPcm16 } from 'lib/audio-core/vad/postprocess/decodeSnapshotPcm16';
import { createReplayEvidenceSession } from '../ReplayEvidenceSession';
import { createSpeechAudioProcessingEngine } from '../SpeechAudioProcessingEngine';
import { createReplayEvidencePolicy } from '../speechAudioProcessingTypes';

const format = {
  sampleRate: 16_000,
  channels: 1,
  bitDepth: 16,
} as const;

const createVadOutputResult = (
  providerId: 'energy' | 'silero'
): VadAnalyzeResult => ({
  ok: true,
  providerId,
  output: {
    audio: new Uint8Array([1, 2, 3]),
    format,
    mimeType: 'audio/wav',
    source: 'device',
  },
  segments: [{ startMs: 0, endMs: 200 }],
  metrics: {
    initMs: null,
    assetCheckMs: null,
    inferenceMs: 1,
    segmentCount: 1,
    speechMs: 200,
    removedSilenceMs: 100,
    shortSegmentCount: 0,
    fragmentationRatio: 0,
  },
});

describe('SpeechAudioProcessingEngine', () => {
  it('creates the shared replay evidence policy without changing host VAD selection', () => {
    expect(
      createReplayEvidencePolicy({ sileroRefineEnabled: false })
    ).toEqual({
      sileroRefineEnabled: false,
      paddingMs: 80,
      minSpeechMs: 300,
      mergeGapMs: 240,
    });
    expect(
      createReplayEvidencePolicy({ sileroRefineEnabled: true })
    ).toMatchObject({
      sileroRefineEnabled: true,
      paddingMs: 80,
      minSpeechMs: 300,
      mergeGapMs: 240,
    });
  });

  const createOnlineEngine = (maxBufferedSeconds = 60) =>
    createSpeechAudioProcessingEngine({
      profile: 'stt_online',
      format,
      source: 'system',
      policy: {
        maxBufferedSeconds,
        sileroRefineEnabled: false,
        paddingMs: 80,
        minSpeechMs: 120,
        mergeGapMs: 240,
      },
    });

  it('normalizes the online profile policy without changing the configured window', () => {
    const engine = createSpeechAudioProcessingEngine({
      profile: 'stt_online',
      format,
      source: 'system',
      policy: {
        maxBufferedSeconds: 45,
        sileroRefineEnabled: true,
        paddingMs: 80,
        minSpeechMs: 120,
        mergeGapMs: 240,
      },
    });

    expect(engine.getPolicy()).toEqual({
      profile: 'stt_online',
      maxBufferedSeconds: 45,
      sileroRefineEnabled: true,
      paddingMs: 80,
      minSpeechMs: 120,
      mergeGapMs: 240,
    });
  });

  it('does not allow replay evidence to silently inherit an online rolling window', () => {
    expect(() =>
      createSpeechAudioProcessingEngine({
        profile: 'replay_evidence',
        format,
        source: 'device',
        policy: {
          maxBufferedSeconds: 60,
          sileroRefineEnabled: false,
          paddingMs: 80,
          minSpeechMs: 120,
          mergeGapMs: 240,
        },
      })
    ).toThrow('replay_evidence 不允许配置滚动窗口');
  });

  it('creates isolated runtime instances for the same profile', () => {
    const input = {
      profile: 'stt_online' as const,
      format,
      source: 'system' as const,
      policy: {
        maxBufferedSeconds: 60,
        sileroRefineEnabled: false,
        paddingMs: 80,
        minSpeechMs: 120,
        mergeGapMs: 240,
      },
    };

    const first = createSpeechAudioProcessingEngine(input);
    const second = createSpeechAudioProcessingEngine(input);

    expect(first).not.toBe(second);
    expect(first.getPolicy()).not.toBe(second.getPolicy());
  });

  it('keeps an isolated rolling speech track for each online engine', () => {
    const first = createOnlineEngine(1);
    const second = createOnlineEngine(1);

    first.onlineTrack.appendSegment(new Int16Array(20_000).fill(100));

    expect(first.onlineTrack.getStats().totalSamples).toBe(16_000);
    expect(second.onlineTrack.getStats().totalSamples).toBe(0);
  });

  it('applies replace and drop patches to the online track time axis', () => {
    const engine = createOnlineEngine();
    engine.onlineTrack.appendSegment(new Int16Array(16_000).fill(100));

    expect(
      engine.onlineTrack.replaceRange({
        startMs: 250,
        endMs: 500,
        samples: new Int16Array(2_000).fill(200),
      })
    ).toBe(true);
    expect(engine.onlineTrack.getStats().totalSamples).toBe(14_000);
    expect(
      engine.onlineTrack.dropRange({
        startMs: 500,
        endMs: 750,
      })
    ).toBe(true);
    expect(engine.onlineTrack.getStats().totalSamples).toBe(10_000);
  });

  it('creates an online VAD state machine with pre-roll and hangover semantics', () => {
    const engine = createOnlineEngine();
    const vad = engine.createOnlineVadStateMachine({
      minSpeechMs: 100,
      hangoverMs: 100,
      frameMs: 20,
      preRollMs: 40,
      mergeGapMs: 0,
    });

    expect(vad.process({ tsMs: 100, speechActive: true })).toEqual([]);
    expect(vad.process({ tsMs: 300, speechActive: false })).toEqual([]);
    expect(vad.process({ tsMs: 400, speechActive: false })).toEqual([
      { startMs: 60, endMs: 200, durationMs: 140 },
    ]);
  });

  it('does not expose a rolling track from the replay evidence profile', () => {
    const engine = createSpeechAudioProcessingEngine({
      profile: 'replay_evidence',
      format,
      source: 'device',
      policy: {
        sileroRefineEnabled: false,
        paddingMs: 80,
        minSpeechMs: 120,
        mergeGapMs: 240,
      },
    });

    expect(engine.onlineTrack).toBeNull();
  });

  it('compacts replay evidence without applying the online rolling window', async () => {
    const sampleRate = 1_000;
    const replayFormat = { sampleRate, channels: 1, bitDepth: 16 } as const;
    const samples = new Int16Array(sampleRate * 3);
    samples.fill(8_000, sampleRate, sampleRate * 2);
    const engine = createSpeechAudioProcessingEngine({
      profile: 'replay_evidence',
      format: replayFormat,
      source: 'device',
      policy: {
        sileroRefineEnabled: false,
        paddingMs: 80,
        minSpeechMs: 120,
        mergeGapMs: 240,
      },
    });

    const result = await engine.processReplayEvidence({ samples });
    const compacted = decodeSnapshotPcm16({
      audio: result.audio,
      format: result.format,
      mimeType: result.mimeType,
      source: result.source,
    });

    expect(compacted.length).toBeLessThan(samples.length);
    expect(result.stats.durationSec).toBeCloseTo(3, 1);
    expect(result.stats.removedSilenceMs).toBeGreaterThan(1_000);
    expect(result.stats.outputKind).toBe('compact');
  });

  it('returns empty_audio when the active VAD chain confirms no speech', async () => {
    const replayFormat = {
      sampleRate: 1_000,
      channels: 1,
      bitDepth: 16,
    } as const;
    const samples = new Int16Array(2_000);
    const engine = createSpeechAudioProcessingEngine({
      profile: 'replay_evidence',
      format: replayFormat,
      source: 'device',
      policy: {
        sileroRefineEnabled: false,
        paddingMs: 80,
        minSpeechMs: 120,
        mergeGapMs: 240,
      },
    });

    const result = await engine.processReplayEvidence({
      samples,
      fallbackStats: { durationSec: 2, effectiveSpeechSec: 0 },
    });
    expect(result.stats.outputKind).toBe('empty_audio');
    expect(result.stats.removedSilenceMs).toBe(0);
  });

  it('uses the injected Silero provider when replay refinement is enabled', async () => {
    const analyze = vi.fn(async () => createVadOutputResult('silero'));
    const sileroProvider: VadProvider = {
      id: 'silero',
      analyze,
    };
    const engine = createSpeechAudioProcessingEngine({
      profile: 'replay_evidence',
      format,
      source: 'device',
      policy: {
        sileroRefineEnabled: true,
        paddingMs: 80,
        minSpeechMs: 120,
        mergeGapMs: 240,
      },
      vadProviders: { silero: sileroProvider },
    });

    const result = await engine.processReplayEvidence({
      samples: new Int16Array(16_000).fill(8_000),
    });

    expect(result.stats.outputKind).toBe('compact');
    expect(result.stats.vadEngine).toBe('silero');
    expect(analyze).toHaveBeenCalledTimes(1);
  });

  it('falls back from Silero failure to the shared energy provider', async () => {
    const analyze = vi.fn(async () => ({
      ...createVadOutputResult('silero'),
      ok: false,
      output: null,
      fallbackReason: 'inference_failed' as const,
    }));
    const sileroProvider: VadProvider = {
      id: 'silero',
      analyze,
    };
    const samples = new Int16Array(3_000);
    samples.fill(8_000, 1_000, 2_000);
    const engine = createSpeechAudioProcessingEngine({
      profile: 'replay_evidence',
      format: { sampleRate: 1_000, channels: 1, bitDepth: 16 },
      source: 'device',
      policy: {
        sileroRefineEnabled: true,
        paddingMs: 80,
        minSpeechMs: 120,
        mergeGapMs: 240,
      },
      vadProviders: { silero: sileroProvider },
    });

    const result = await engine.processReplayEvidence({ samples });

    expect(result.stats.outputKind).toBe('compact');
    expect(result.stats.vadEngine).toBe('energy');
    expect(analyze).toHaveBeenCalledTimes(1);
  });

  it('preserves raw WAV when the configured VAD provider throws', async () => {
    const analyze = vi.fn(async () => {
      throw new Error('inference exploded');
    });
    const sileroProvider: VadProvider = {
      id: 'silero',
      analyze,
    };
    const samples = new Int16Array([1, 2, 3, 4]);
    const engine = createSpeechAudioProcessingEngine({
      profile: 'replay_evidence',
      format: { sampleRate: 1_000, channels: 1, bitDepth: 16 },
      source: 'device',
      policy: {
        sileroRefineEnabled: true,
        paddingMs: 80,
        minSpeechMs: 120,
        mergeGapMs: 240,
      },
      vadProviders: { silero: sileroProvider },
    });

    const result = await engine.processReplayEvidence({ samples });
    const preserved = decodeSnapshotPcm16({
      audio: result.audio,
      format: result.format,
      mimeType: result.mimeType,
      source: result.source,
    });

    expect(result.stats.outputKind).toBe('raw_fallback');
    expect(preserved).toEqual(samples);
    expect(analyze).toHaveBeenCalledTimes(1);
  });

  it('streams replay chunks through the injected store and finalizes once', async () => {
    const storedChunks: Int16Array[] = [];
    const store = {
      append: vi.fn(async (samples: Int16Array) => {
        storedChunks.push(new Int16Array(samples));
      }),
      readAll: vi.fn(async () => {
        const length = storedChunks.reduce(
          (total, chunk) => total + chunk.length,
          0
        );
        const merged = new Int16Array(length);
        let offset = 0;
        for (const chunk of storedChunks) {
          merged.set(chunk, offset);
          offset += chunk.length;
        }
        return merged;
      }),
      reset: vi.fn(async () => {
        storedChunks.length = 0;
      }),
    };
    const analyze = vi.fn(async input => ({
      ...createVadOutputResult('energy'),
      output: input.snapshot,
    }));
    const engine = createSpeechAudioProcessingEngine({
      profile: 'replay_evidence',
      format,
      source: 'device',
      policy: {
        sileroRefineEnabled: false,
        paddingMs: 80,
        minSpeechMs: 120,
        mergeGapMs: 240,
      },
      vadProviders: { energy: { id: 'energy', analyze } },
    });
    const session = engine.createReplayEvidenceSession({ store });

    session.appendChunk(new Int16Array([1, 2]));
    session.appendChunk(new Int16Array([3, 4]));
    expect(store.readAll).not.toHaveBeenCalled();

    const first = await session.finalize();
    const duplicate = await session.finalize();
    const finalizedSamples = decodeSnapshotPcm16({
      audio: first.audio,
      format: first.format,
      mimeType: first.mimeType,
      source: first.source,
    });

    expect(finalizedSamples).toEqual(new Int16Array([1, 2, 3, 4]));
    expect(duplicate).toBe(first);
    expect(store.append).toHaveBeenCalledTimes(2);
    expect(store.readAll).toHaveBeenCalledTimes(1);
    expect(analyze).toHaveBeenCalledTimes(1);

    await session.reset();
    session.appendChunk(new Int16Array([9, 10]));
    await session.finalize();
    expect(store.reset).toHaveBeenCalledTimes(1);
    expect(analyze).toHaveBeenCalledTimes(2);
  });

  it('requires an explicit store for replay evidence sessions', () => {
    const engine = createSpeechAudioProcessingEngine({
      profile: 'replay_evidence',
      format,
      source: 'device',
      policy: {
        sileroRefineEnabled: false,
        paddingMs: 80,
        minSpeechMs: 120,
        mergeGapMs: 240,
      },
    });

    expect(() =>
      engine.createReplayEvidenceSession(undefined as never)
    ).toThrow('replay evidence session 必须提供 sample store');
  });

  it('waits for an in-flight finalize before resetting the replay store', async () => {
    let releaseProcessing: (() => void) | undefined;
    const processingGate = new Promise<void>(resolve => {
      releaseProcessing = resolve;
    });
    const process = vi.fn(async () => {
      await processingGate;
      return {
        audio: new Uint8Array(0),
        format,
        mimeType: 'audio/wav' as const,
        source: 'device' as const,
        stats: {
          durationSec: 0,
          effectiveSpeechSec: 0,
          removedSilenceMs: 0,
          speechSegmentsCount: 0,
          outputKind: 'empty_audio' as const,
          vadEngine: 'energy' as const,
          compactEnabled: true as const,
          processingVersion: 1 as const,
        },
      };
    });
    const store = {
      append: vi.fn(async () => undefined),
      readAll: vi.fn(async () => new Int16Array([1, 2])),
      reset: vi.fn(async () => undefined),
    };
    const session = createReplayEvidenceSession({ store, process });

    const finalizing = session.finalize();
    await vi.waitFor(() => expect(process).toHaveBeenCalledTimes(1));
    const resetting = session.reset();
    await Promise.resolve();

    expect(store.reset).not.toHaveBeenCalled();
    releaseProcessing?.();
    await finalizing;
    await resetting;
    expect(store.reset).toHaveBeenCalledTimes(1);
  });
});
