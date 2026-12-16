// 可旋转复盘捕获 session 的业务边界和空音频契约测试。
import { describe, expect, it, vi } from 'vitest';

import type { ReplayEvidenceProcessResult } from 'lib/audio-core/pipeline/ReplayEvidenceProcessor';
import { createReplayEvidenceSession } from 'lib/audio-core/pipeline/ReplayEvidenceSession';
import {
  type AudioEvidenceCaptureEngine,
  AudioEvidenceCaptureSession,
} from 'lib/audio-core/pipeline/AudioEvidenceCaptureSession';

const createResult = (
  outputKind: 'compact' | 'empty_audio' | 'raw_fallback'
): ReplayEvidenceProcessResult => ({
  audio: new Uint8Array([1, 2, 3]),
  format: { sampleRate: 16_000, channels: 1, bitDepth: 16 },
  mimeType: 'audio/wav',
  source: 'system',
  stats: {
    durationSec: outputKind === 'empty_audio' ? 0 : 1,
    effectiveSpeechSec: outputKind === 'empty_audio' ? 0 : 0.8,
    removedSilenceMs: outputKind === 'compact' ? 200 : 0,
    speechSegmentsCount: outputKind === 'empty_audio' ? 0 : 1,
    vadEngine: 'energy',
    compactEnabled: true,
    outputKind,
    processingVersion: 1,
  },
});

const createMemoryStore = () => {
  const chunks: Int16Array[] = [];
  return {
    append: vi.fn(async (samples: Int16Array) => {
      chunks.push(new Int16Array(samples));
    }),
    readAll: vi.fn(async () => {
      const length = chunks.reduce((total, chunk) => total + chunk.length, 0);
      const samples = new Int16Array(length);
      let offset = 0;
      for (const chunk of chunks) {
        samples.set(chunk, offset);
        offset += chunk.length;
      }
      return samples;
    }),
    reset: vi.fn(async () => {
      chunks.length = 0;
    }),
  };
};

describe('AudioEvidenceCaptureSession', () => {
  it('rotates before old processing completes so new chunks enter the next segment', async () => {
    let releaseFirstProcessing: (() => void) | undefined;
    const firstProcessingGate = new Promise<void>(resolve => {
      releaseFirstProcessing = resolve;
    });
    const processedSamples: Int16Array[] = [];
    let processCount = 0;
    const process = vi.fn(async (input: { samples: Int16Array }) => {
      processCount += 1;
      processedSamples.push(new Int16Array(input.samples));
      if (processCount === 1) {
        await firstProcessingGate;
      }
      return createResult('compact');
    });
    const stores: ReturnType<typeof createMemoryStore>[] = [];
    const engine: AudioEvidenceCaptureEngine = {
      createReplayEvidenceSession: ({ store }) =>
        createReplayEvidenceSession({ store, process }),
    };
    const segmentIds = ['remote-audio-1', 'remote-audio-2'];
    const capture = new AudioEvidenceCaptureSession({
      createStore: () => {
        const store = createMemoryStore();
        stores.push(store);
        return store;
      },
      createEngine: () => engine,
      nextSegmentId: () => segmentIds.shift() ?? 'unexpected-segment',
      persistResult: async segmentId => `/recordings/${segmentId}.wav`,
      now: () => 120,
    });
    capture.start({
      audioParty: 'remote',
      captureConfig: { mode: 'system' },
    });
    capture.appendChunk(new Int16Array([1, 2, 3]));

    const firstFinalizing = capture.finalizeAndRotate();
    capture.appendChunk(new Int16Array([9, 10]));
    await vi.waitFor(() => expect(process).toHaveBeenCalledTimes(1));
    releaseFirstProcessing?.();

    expect(await firstFinalizing).toMatchObject({
      segmentId: 'remote-audio-1',
      audioParty: 'remote',
      storageRef: '/recordings/remote-audio-1.wav',
      outputKind: 'compact',
    });
    expect(await capture.stop()).toMatchObject({
      segmentId: 'remote-audio-2',
    });
    expect(processedSamples).toEqual([
      new Int16Array([1, 2, 3]),
      new Int16Array([9, 10]),
    ]);
    expect(stores).toHaveLength(2);
  });

  it('drops confirmed empty audio without persisting a binding input', async () => {
    const store = createMemoryStore();
    const engine: AudioEvidenceCaptureEngine = {
      createReplayEvidenceSession: ({ store: inputStore }) =>
        createReplayEvidenceSession({
          store: inputStore,
          process: async () => createResult('empty_audio'),
        }),
    };
    const persistResult = vi.fn(async () => '/recordings/unexpected.wav');
    const capture = new AudioEvidenceCaptureSession({
      createStore: () => store,
      createEngine: () => engine,
      nextSegmentId: () => 'remote-empty',
      persistResult,
      now: () => 120,
    });
    capture.start({
      audioParty: 'remote',
      captureConfig: { mode: 'system' },
    });
    capture.appendChunk(new Int16Array([0, 0, 0]));

    expect(await capture.stop()).toBeNull();
    expect(persistResult).not.toHaveBeenCalled();
    expect(store.reset).toHaveBeenCalledTimes(1);
  });

  it('cleans the active store when evidence processing fails', async () => {
    const store = createMemoryStore();
    const processingError = new Error('vad processing failed');
    const engine: AudioEvidenceCaptureEngine = {
      createReplayEvidenceSession: ({ store: inputStore }) =>
        createReplayEvidenceSession({
          store: inputStore,
          process: async () => {
            throw processingError;
          },
        }),
    };
    const capture = new AudioEvidenceCaptureSession({
      createStore: () => store,
      createEngine: () => engine,
      nextSegmentId: () => 'processing-failure',
      persistResult: async () => '/recordings/unexpected.wav',
      now: () => 120,
    });

    capture.start({
      audioParty: 'local',
      captureConfig: { mode: 'device' },
    });
    capture.appendChunk(new Int16Array([1, 2, 3]));

    await expect(capture.stop()).rejects.toBe(processingError);
    expect(store.reset).toHaveBeenCalledTimes(1);
  });

  it('cleans the active store when evidence persistence fails', async () => {
    const store = createMemoryStore();
    const persistenceError = new Error('audio persistence failed');
    const engine: AudioEvidenceCaptureEngine = {
      createReplayEvidenceSession: ({ store: inputStore }) =>
        createReplayEvidenceSession({
          store: inputStore,
          process: async () => createResult('compact'),
        }),
    };
    const capture = new AudioEvidenceCaptureSession({
      createStore: () => store,
      createEngine: () => engine,
      nextSegmentId: () => 'persistence-failure',
      persistResult: async () => {
        throw persistenceError;
      },
      now: () => 120,
    });

    capture.start({
      audioParty: 'remote',
      captureConfig: { mode: 'system' },
    });
    capture.appendChunk(new Int16Array([4, 5, 6]));

    await expect(capture.stop()).rejects.toBe(persistenceError);
    expect(store.reset).toHaveBeenCalledTimes(1);
  });

  it('forwards local capture fallback stats into the common evidence session', async () => {
    const store = createMemoryStore();
    const process = vi.fn(async (input: {
      samples: Int16Array;
      /** 采集阶段形成的原始语音统计，供公共处理链安全回退。 */
      fallbackStats?: {
        durationSec: number;
        effectiveSpeechSec: number;
      };
    }) => {
      expect(input.fallbackStats).toEqual({
        durationSec: 2,
        effectiveSpeechSec: 1.5,
      });
      return createResult('compact');
    });
    const engine: AudioEvidenceCaptureEngine = {
      createReplayEvidenceSession: ({ store: inputStore }) =>
        createReplayEvidenceSession({ store: inputStore, process }),
    };
    const capture = new AudioEvidenceCaptureSession({
      createStore: () => store,
      createEngine: () => engine,
      nextSegmentId: () => 'local-fallback-stats',
      persistResult: async () => '/recordings/local-fallback-stats.wav',
      now: () => 120,
    });

    capture.start({
      audioParty: 'local',
      captureConfig: { mode: 'device' },
    });
    capture.appendChunk(new Int16Array([1, 2, 3]));

    // stop 必须把采集阶段的 fallback 统计交给统一证据处理会话。
    await expect(
      capture.stop({ durationSec: 2, effectiveSpeechSec: 1.5 })
    ).resolves.toMatchObject({
      segmentId: 'local-fallback-stats',
      audioParty: 'local',
    });
    expect(process).toHaveBeenCalledOnce();
  });
});
