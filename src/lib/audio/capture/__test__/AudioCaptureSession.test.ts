// Unit tests for capture session state transitions and output.
import { describe, expect, it, vi } from 'vitest';

import type { AudioChunk, AudioFormat } from 'shared/audio/types';

import { AudioCaptureSession } from '../AudioCaptureSession';
import type { AudioDataListener, AudioInput } from '../AudioInput';

class MockAudioInput implements AudioInput {
  private listeners = new Set<AudioDataListener>();

  prepare = vi.fn().mockResolvedValue(undefined);
  cancelPreparation = vi.fn().mockResolvedValue(undefined);

  async start() {
    return Promise.resolve();
  }

  async stop() {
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

describe('AudioCaptureSession', () => {
  it('输入源不支持交付尾音时不能假装收尾成功', async () => {
    const session = new AudioCaptureSession(new MockAudioInput());
    await session.start();
    await expect(session.flushPendingAudio()).rejects.toThrow('stt_audio_flush_unsupported');
  });
  it('收尾时转发尾音交付并保持会话运行', async () => {
    const input = new MockAudioInput() as MockAudioInput & {
      flushPendingAudio: () => Promise<void>;
    };
    input.flushPendingAudio = vi.fn().mockResolvedValue(undefined);
    const session = new AudioCaptureSession(input);
    await session.start();
    await (session as AudioCaptureSession & {
      flushPendingAudio?: () => Promise<void>;
    }).flushPendingAudio?.();
    expect(input.flushPendingAudio).toHaveBeenCalledOnce();
    expect(session.getState()).toBe('running');
  });

  it('starts and stops capture', async () => {
    const input = new MockAudioInput();
    const session = new AudioCaptureSession(input);

    await session.start();
    expect(session.getState()).toBe('running');

    await session.stop();
    expect(session.getState()).toBe('stopped');
  });

  it('forwards audio chunks in expected format', async () => {
    const input = new MockAudioInput();
    const session = new AudioCaptureSession(input);
    const listener = vi.fn();

    const format: AudioFormat = {
      sampleRate: 48000,
      channels: 2,
      bitDepth: 16,
    };

    const chunk: AudioChunk = {
      format,
      data: new Int16Array([1, -2, 3, -4]),
      timestamp: Date.now(),
      source: 'system',
    };

    session.onData(listener);
    await session.start();

    input.emit(chunk);

    expect(listener).toHaveBeenCalledOnce();
    const [received] = listener.mock.calls[0];
    expect(received.format).toEqual(format);
    expect(received.data).toBeInstanceOf(Int16Array);
    expect(received.source).toBe('system');
  });

  it('does not forward data after stop', async () => {
    const input = new MockAudioInput();
    const session = new AudioCaptureSession(input);
    const listener = vi.fn();

    const chunk: AudioChunk = {
      format: {
        sampleRate: 44100,
        channels: 1,
        bitDepth: 16,
      },
      data: new Int16Array([1, 2, 3]),
      timestamp: Date.now(),
      source: 'device',
    };

    session.onData(listener);
    await session.start();
    await session.stop();

    input.emit(chunk);

    expect(listener).not.toHaveBeenCalled();
  });

  it('cleans up and allows restart when input stop fails', async () => {
    const input = new MockAudioInput();
    const session = new AudioCaptureSession(input);
    const listener = vi.fn();
    const stopError = new Error('audio input stop failed');
    const chunk: AudioChunk = {
      format: {
        sampleRate: 16_000,
        channels: 1,
        bitDepth: 16,
      },
      data: new Int16Array([1, 2, 3]),
      timestamp: Date.now(),
      source: 'device',
    };

    session.onData(listener);
    await session.start();
    vi.spyOn(input, 'stop').mockRejectedValueOnce(stopError);

    await expect(session.stop()).rejects.toBe(stopError);
    expect(session.getState()).toBe('error');

    input.emit(chunk);
    expect(listener).not.toHaveBeenCalled();

    await expect(session.start()).resolves.toBeUndefined();
    input.emit(chunk);
    expect(listener).toHaveBeenCalledOnce();
  });

  it('supports preparing the input before the provider session starts', async () => {
    const input = new MockAudioInput();
    const preparation = vi.fn().mockResolvedValue(undefined);
    input.prepare = preparation;
    const session = new AudioCaptureSession(input);

    const preparing = session.prepare({ mode: 'system' });

    expect(preparation).toHaveBeenCalledWith({ mode: 'system' });
    await preparing;
    expect(session.getState()).toBe('idle');
  });

  it('cancels a prepared input without starting it', async () => {
    const input = new MockAudioInput();
    const cancelPreparation = vi.fn().mockResolvedValue(undefined);
    input.cancelPreparation = cancelPreparation;
    const session = new AudioCaptureSession(input);

    await session.cancelPreparation();

    expect(cancelPreparation).toHaveBeenCalledOnce();
    expect(session.getState()).toBe('idle');
  });
});
