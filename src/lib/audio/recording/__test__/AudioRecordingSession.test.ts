// Unit tests for recording session write behavior.
import { describe, expect, it, vi } from 'vitest';

import type { AudioChunk } from 'shared/audio/types';

import type { AudioEvidenceCaptureEngine } from 'lib/audio-core/pipeline/AudioEvidenceCaptureSession';
import type { ReplayEvidenceProcessResult } from 'lib/audio-core/pipeline/ReplayEvidenceProcessor';
import { createReplayEvidenceSession } from 'lib/audio-core/pipeline/ReplayEvidenceSession';
import type { AudioInput } from 'lib/audio/capture/AudioInput';
import type { AudioDataListener } from 'lib/audio/capture/AudioInput';

import {
  AudioRecordingSession,
  type AudioRecordingEngineFactory,
} from '../AudioRecordingSession';
import type { AudioFileWriter } from '../AudioFileWriter';

type TestProcessInput = {
  /** 测试录音的完整 PCM。 */
  samples: Int16Array;
  /** 测试录音锁定的 PCM 格式。 */
  format: AudioChunk['format'];
  /** 测试录音锁定的物理音频来源。 */
  source: AudioChunk['source'];
  /** 采集阶段形成的原始语音统计。 */
  fallbackStats?: {
    durationSec: number;
    effectiveSpeechSec: number;
  };
};

class MockAudioInput implements AudioInput {
  private listeners = new Set<AudioDataListener>();
  public readonly stop = vi.fn().mockResolvedValue(undefined);

  async start() {
    return Promise.resolve();
  }

  onData(listener: AudioDataListener) {
    this.listeners.add(listener);
  }

  offData(listener: AudioDataListener) {
    this.listeners.delete(listener);
  }

  emit(chunk: AudioChunk) {
    for (const listener of this.listeners) {
      listener(chunk);
    }
  }
}

/** 将测试处理函数接入公共 Engine 工厂，模拟宿主替换 VAD provider。 */
const createTestEngineFactory = (
  processEvidence: (
    /** 测试录音的完整 PCM、格式、来源和 fallback 统计。 */
    input: TestProcessInput
  ) => Promise<ReplayEvidenceProcessResult>
): AudioRecordingEngineFactory => {
  return ({ format, source }) => {
    const engine: AudioEvidenceCaptureEngine = {
      createReplayEvidenceSession: ({ store }) =>
        createReplayEvidenceSession({
          store,
          process: input =>
            processEvidence({
              samples: input.samples,
              format,
              source,
              fallbackStats: input.fallbackStats,
            }),
        }),
    };
    return engine;
  };
};

describe('AudioRecordingSession', () => {
  it('writes a WAV file on stop', async () => {
    const input = new MockAudioInput();
    const writer: AudioFileWriter = {
      write: vi.fn(() => Promise.resolve()),
    };
    const session = new AudioRecordingSession(input, writer);
    const chunk: AudioChunk = {
      format: {
        sampleRate: 44100,
        channels: 1,
        bitDepth: 16,
      },
      data: new Int16Array(44_100).fill(8_000, 11_025, 33_075),
      timestamp: 0,
      source: 'system',
    };

    await session.start({ path: '/tmp/test.wav' });
    input.emit(chunk);
    const stopResult = await session.stop();

    expect(writer.write).toHaveBeenCalledOnce();
    expect(stopResult).toMatchObject({
      captured: true,
      durationSec: expect.any(Number),
      effectiveSpeechSec: expect.any(Number),
    });
    const writeMock = writer.write as ReturnType<typeof vi.fn>;
    const [path, data] = writeMock.mock.calls[0];
    expect(path).toBe('/tmp/test.wav');
    expect(data).toBeInstanceOf(Uint8Array);
  });

  it('returns effective speech duration from recorded chunks', async () => {
    const input = new MockAudioInput();
    const writer: AudioFileWriter = {
      write: vi.fn(() => Promise.resolve()),
    };
    const session = new AudioRecordingSession(input, writer);
    const quietChunk: AudioChunk = {
      format: {
        sampleRate: 4,
        channels: 1,
        bitDepth: 16,
      },
      data: new Int16Array([0, 10, 0, -10]),
      timestamp: 0,
      source: 'device',
    };
    const speechChunk: AudioChunk = {
      ...quietChunk,
      data: new Int16Array([12_000, -12_000, 10_000, -10_000]),
      timestamp: 1_000,
    };

    await session.start({ path: '/tmp/stats.wav' });
    input.emit(quietChunk);
    input.emit(speechChunk);

    await expect(session.stop()).resolves.toMatchObject({
      captured: true,
      durationSec: 2,
      effectiveSpeechSec: expect.any(Number),
      vadEngine: 'energy',
      compactEnabled: true,
      outputKind: 'compact',
      processingVersion: 1,
    });
  });

  it('writes compacted replay evidence audio and returns VAD stats', async () => {
    const input = new MockAudioInput();
    const writer: AudioFileWriter = {
      write: vi.fn(() => Promise.resolve()),
    };
    const session = new AudioRecordingSession(input, writer);
    const format = {
      sampleRate: 1_000,
      channels: 1,
      bitDepth: 16,
    } as const;

    await session.start({ path: '/tmp/compacted.wav' });
    input.emit({
      format,
      data: new Int16Array(1_000).fill(0),
      timestamp: 0,
      source: 'device',
    });
    input.emit({
      format,
      data: new Int16Array(1_000).fill(8_000),
      timestamp: 1_000,
      source: 'device',
    });
    input.emit({
      format,
      data: new Int16Array(1_000).fill(0),
      timestamp: 2_000,
      source: 'device',
    });

    const stopResult = await session.stop();
    const writeMock = writer.write as ReturnType<typeof vi.fn>;
    const [, data] = writeMock.mock.calls[0];

    expect(data.byteLength).toBeLessThan(44 + 3_000 * 2);
    expect(stopResult).toMatchObject({
      captured: true,
      durationSec: 3,
      effectiveSpeechSec: expect.any(Number),
      removedSilenceMs: expect.any(Number),
      speechSegmentsCount: expect.any(Number),
      vadEngine: 'energy',
      compactEnabled: true,
      outputKind: 'compact',
      processingVersion: 1,
    });
  });

  it('does not write a file when VAD confirms the recording is empty', async () => {
    const input = new MockAudioInput();
    const writer: AudioFileWriter = {
      write: vi.fn(() => Promise.resolve()),
    };
    const session = new AudioRecordingSession(input, writer);

    await session.start({ path: '/tmp/silence.wav' });
    input.emit({
      format: { sampleRate: 1_000, channels: 1, bitDepth: 16 },
      data: new Int16Array(1_000),
      timestamp: 0,
      source: 'device',
    });

    await expect(session.stop()).resolves.toEqual({ captured: false });
    expect(writer.write).not.toHaveBeenCalled();
  });

  it('writes raw fallback and preserves its diagnostic fields', async () => {
    const input = new MockAudioInput();
    const writer: AudioFileWriter = {
      write: vi.fn(() => Promise.resolve()),
    };
    const processEvidence = vi.fn(async () => ({
      audio: new Uint8Array([1, 2, 3]),
      format: { sampleRate: 1_000, channels: 1, bitDepth: 16 } as const,
      mimeType: 'audio/wav' as const,
      source: 'device' as const,
      stats: {
        durationSec: 1,
        effectiveSpeechSec: 0.5,
        removedSilenceMs: 0,
        speechSegmentsCount: 0,
        vadEngine: 'silero' as const,
        compactEnabled: true as const,
        outputKind: 'raw_fallback' as const,
        processingVersion: 1,
      },
    }));
    const session = new AudioRecordingSession(
      input,
      writer,
      createTestEngineFactory(processEvidence)
    );

    await session.start({ path: '/tmp/raw-fallback.wav' });
    input.emit({
      format: { sampleRate: 1_000, channels: 1, bitDepth: 16 },
      data: new Int16Array(1_000).fill(8_000),
      timestamp: 0,
      source: 'device',
    });

    await expect(session.stop()).resolves.toMatchObject({
      captured: true,
      vadEngine: 'silero',
      outputKind: 'raw_fallback',
      processingVersion: 1,
    });
    expect(writer.write).toHaveBeenCalledWith(
      '/tmp/raw-fallback.wav',
      new Uint8Array([1, 2, 3])
    );
  });

  it('stops capture without throwing when no audio chunk arrives', async () => {
    const input = new MockAudioInput();
    const writer: AudioFileWriter = {
      write: vi.fn(() => Promise.resolve()),
    };
    const session = new AudioRecordingSession(input, writer);

    await session.start({ path: '/tmp/empty.wav' });
    await expect(session.stop()).resolves.toEqual({ captured: false });

    expect(input.stop).toHaveBeenCalledTimes(1);
    expect(writer.write).not.toHaveBeenCalled();
  });

  it('can restart after the underlying capture stop fails', async () => {
    const input = new MockAudioInput();
    const writer: AudioFileWriter = {
      write: vi.fn(() => Promise.resolve()),
    };
    const stopError = new Error('audio input stop failed');
    const session = new AudioRecordingSession(input, writer);

    await session.start({ path: '/tmp/restart-after-capture-stop-failure.wav' });
    input.stop.mockRejectedValueOnce(stopError);

    await expect(session.stop()).rejects.toBe(stopError);
    expect(session.getState()).toBe('error');

    await session.start({ path: '/tmp/restart-after-capture-stop-failure.wav' });
    await expect(session.stop()).resolves.toEqual({ captured: false });
  });

  it('cleans the common evidence session after processing failure before restart', async () => {
    const input = new MockAudioInput();
    const writer: AudioFileWriter = {
      write: vi.fn(() => Promise.resolve()),
    };
    const processingError = new Error('evidence processing failed');
    const format = { sampleRate: 1_000, channels: 1, bitDepth: 16 } as const;
    const processEvidence = vi
      .fn()
      .mockRejectedValueOnce(processingError)
      .mockResolvedValue({
        audio: new Uint8Array([1, 2, 3]),
        format,
        mimeType: 'audio/wav' as const,
        source: 'device' as const,
        stats: {
          durationSec: 1,
          effectiveSpeechSec: 1,
          removedSilenceMs: 0,
          speechSegmentsCount: 1,
          vadEngine: 'energy' as const,
          compactEnabled: true as const,
          outputKind: 'compact' as const,
          processingVersion: 1,
        },
      });
    const session = new AudioRecordingSession(
      input,
      writer,
      createTestEngineFactory(processEvidence)
    );

    await session.start({ path: '/tmp/restart-after-failure.wav' });
    input.emit({
      format,
      data: new Int16Array(1_000).fill(8_000),
      timestamp: 0,
      source: 'device',
    });
    await expect(session.stop()).rejects.toBe(processingError);

    // 第一次处理失败后，第二次录音仍应能创建新的公共证据会话。
    await session.start({ path: '/tmp/restart-after-failure.wav' });
    input.emit({
      format,
      data: new Int16Array(1_000).fill(8_000),
      timestamp: 1_000,
      source: 'device',
    });

    await expect(session.stop()).resolves.toMatchObject({ captured: true });
    expect(processEvidence).toHaveBeenCalledTimes(2);
    expect(writer.write).toHaveBeenCalledTimes(1);
  });

  it('cleans the common evidence session after persistence failure before restart', async () => {
    const input = new MockAudioInput();
    const persistenceError = new Error('audio persistence failed');
    const writer: AudioFileWriter = {
      write: vi
        .fn()
        .mockRejectedValueOnce(persistenceError)
        .mockResolvedValue(undefined),
    };
    const format = { sampleRate: 1_000, channels: 1, bitDepth: 16 } as const;
    const processEvidence = vi.fn(async () => ({
      audio: new Uint8Array([1, 2, 3]),
      format,
      mimeType: 'audio/wav' as const,
      source: 'device' as const,
      stats: {
        durationSec: 1,
        effectiveSpeechSec: 1,
        removedSilenceMs: 0,
        speechSegmentsCount: 1,
        vadEngine: 'energy' as const,
        compactEnabled: true as const,
        outputKind: 'compact' as const,
        processingVersion: 1,
      },
    }));
    const session = new AudioRecordingSession(
      input,
      writer,
      createTestEngineFactory(processEvidence)
    );

    await session.start({ path: '/tmp/restart-after-persistence-failure.wav' });
    input.emit({
      format,
      data: new Int16Array(1_000).fill(8_000),
      timestamp: 0,
      source: 'device',
    });
    await expect(session.stop()).rejects.toBe(persistenceError);

    // 保存失败后不能遗留旧片段或旧状态，下一次录音必须可以重新开始。
    await session.start({ path: '/tmp/restart-after-persistence-failure.wav' });
    input.emit({
      format,
      data: new Int16Array(1_000).fill(8_000),
      timestamp: 1_000,
      source: 'device',
    });

    await expect(session.stop()).resolves.toMatchObject({ captured: true });
    expect(writer.write).toHaveBeenCalledTimes(2);
  });

  it('reports an append failure before preserving the existing capture error', async () => {
    const input = new MockAudioInput();
    const writer: AudioFileWriter = {
      write: vi.fn(() => Promise.resolve()),
    };
    const evidenceErrorListener = vi.fn();
    const session = new AudioRecordingSession(
      input,
      writer,
      undefined,
      evidenceErrorListener
    );
    const firstChunk: AudioChunk = {
      format: { sampleRate: 1_000, channels: 1, bitDepth: 16 },
      data: new Int16Array(1_000).fill(8_000),
      timestamp: 0,
      source: 'device',
    };

    await session.start({ path: '/tmp/report-append-failure.wav' });
    input.emit(firstChunk);

    const changedSourceChunk: AudioChunk = {
      ...firstChunk,
      source: 'system',
      timestamp: 1_000,
    };
    expect(() => input.emit(changedSourceChunk)).toThrow(
      'Audio format or source changed during recording'
    );
    expect(evidenceErrorListener).toHaveBeenCalledWith(
      'append',
      expect.objectContaining({
        message: 'Audio format or source changed during recording',
      })
    );

    await session.stop();
  });

  it('reports evidence persistence failure without changing the existing rejection', async () => {
    const input = new MockAudioInput();
    const persistenceError = new Error('audio persistence failed');
    const writer: AudioFileWriter = {
      write: vi.fn().mockRejectedValue(persistenceError),
    };
    const evidenceErrorListener = vi.fn();
    const format = { sampleRate: 1_000, channels: 1, bitDepth: 16 } as const;
    const processEvidence = vi.fn(async () => ({
      audio: new Uint8Array([1, 2, 3]),
      format,
      mimeType: 'audio/wav' as const,
      source: 'device' as const,
      stats: {
        durationSec: 1,
        effectiveSpeechSec: 1,
        removedSilenceMs: 0,
        speechSegmentsCount: 1,
        vadEngine: 'energy' as const,
        compactEnabled: true as const,
        outputKind: 'compact' as const,
        processingVersion: 1,
      },
    }));
    const session = new AudioRecordingSession(
      input,
      writer,
      createTestEngineFactory(processEvidence),
      evidenceErrorListener
    );

    await session.start({ path: '/tmp/report-persistence-failure.wav' });
    input.emit({
      format,
      data: new Int16Array(1_000).fill(8_000),
      timestamp: 0,
      source: 'device',
    });

    await expect(session.stop()).rejects.toBe(persistenceError);
    expect(evidenceErrorListener).toHaveBeenCalledWith(
      'stop',
      persistenceError
    );
  });
});
