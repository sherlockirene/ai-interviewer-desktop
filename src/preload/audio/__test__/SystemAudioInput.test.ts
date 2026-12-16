// Unit tests for SystemAudioInput AudioWorklet behavior.
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';

import { SystemAudioInput } from '../SystemAudioInput';

type MockNode = {
  connect: ReturnType<typeof vi.fn>;
  disconnect: ReturnType<typeof vi.fn>;
  channelCount?: number;
};

type MockAudioWorkletNodeInstance = {
  port: {
    onmessage:
      | ((event: { data: unknown }) => void)
      | null;
    postMessage: ReturnType<typeof vi.fn>;
  };
  connect: ReturnType<typeof vi.fn>;
  disconnect: ReturnType<typeof vi.fn>;
};

const createAudioContext = () => {
  const sourceNode: MockNode = {
    connect: vi.fn(),
    disconnect: vi.fn(),
    channelCount: 2,
  };
  const gainNode: MockNode = {
    connect: vi.fn(),
    disconnect: vi.fn(),
  };
  const processorNode: MockNode = {
    connect: vi.fn(),
    disconnect: vi.fn(),
  };

  const audioWorklet = {
    addModule: vi.fn().mockResolvedValue(undefined),
  };

  const audioContext = {
    sampleRate: 48000,
    audioWorklet,
    createMediaStreamSource: vi.fn(() => sourceNode),
    createGain: vi.fn(() => ({
      ...gainNode,
      gain: { value: 1 },
    })),
    createScriptProcessor: vi.fn(() => processorNode),
    close: vi.fn().mockResolvedValue(undefined),
    destination: {},
  };

  return {
    audioContext,
    audioWorklet,
    sourceNode,
    gainNode,
    processorNode,
  };
};

const createStream = () => ({
  getTracks: () => [],
  getVideoTracks: () => [],
});

describe('SystemAudioInput', () => {
  const originalAudioContext = global.AudioContext;
  const originalAudioWorkletNode = global.AudioWorkletNode;
  const originalNavigator = global.navigator;
  let workletNodeInstances: MockAudioWorkletNodeInstance[] = [];
  let lastWorkletCtorOptions: unknown = null;

  beforeEach(() => {
    workletNodeInstances = [];
    lastWorkletCtorOptions = null;
    const stream = createStream();
    const { audioContext } = createAudioContext();

    Object.defineProperty(global, 'navigator', {
      value: {
        mediaDevices: {
          getUserMedia: vi.fn().mockResolvedValue(stream),
        },
      },
      configurable: true,
    });

    global.AudioContext = vi.fn(
      () => audioContext
    ) as unknown as typeof AudioContext;

    global.AudioWorkletNode = class {
      public port = { onmessage: null, postMessage: vi.fn() };
      public connect = vi.fn();
      public disconnect = vi.fn();

      constructor(_context: unknown, _name: unknown, options: unknown) {
        lastWorkletCtorOptions = options;
        workletNodeInstances.push(
          this as unknown as MockAudioWorkletNodeInstance
        );
      }
    } as unknown as typeof AudioWorkletNode;
  });

  afterEach(() => {
    global.AudioContext = originalAudioContext;
    global.AudioWorkletNode = originalAudioWorkletNode;
    Object.defineProperty(global, 'navigator', {
      value: originalNavigator,
      configurable: true,
    });
  });

  it('uses AudioWorklet when available', async () => {
    const input = new SystemAudioInput();
    await input.start({
      sampleRate: 16000,
      channels: 1,
      chunkSize: 1024,
      mode: 'device',
    });

    const audioContextInstance = (
      global.AudioContext as unknown as ReturnType<typeof vi.fn>
    ).mock.results[0]?.value;

    expect(audioContextInstance.audioWorklet.addModule).toHaveBeenCalledTimes(
      1
    );
    expect(lastWorkletCtorOptions).toMatchObject({
      processorOptions: {
        aggregateFrames: 1024,
      },
    });
    expect(audioContextInstance.createScriptProcessor).not.toHaveBeenCalled();
  });

  it('falls back to ScriptProcessor when AudioWorklet is unavailable', async () => {
    const { audioContext } = createAudioContext();
    (audioContext as { audioWorklet?: unknown }).audioWorklet = undefined;

    global.AudioContext = vi.fn(
      () => audioContext
    ) as unknown as typeof AudioContext;

    const input = new SystemAudioInput();
    await input.start({
      sampleRate: 16000,
      channels: 1,
      chunkSize: 1024,
      mode: 'device',
    });

    expect(audioContext.createScriptProcessor).toHaveBeenCalledTimes(1);
  });

  it('passes frameCount hint to buffer when ScriptProcessor emits audio frames', async () => {
    const { audioContext } = createAudioContext();
    (audioContext as { audioWorklet?: unknown }).audioWorklet = undefined;

    global.AudioContext = vi.fn(
      () => audioContext
    ) as unknown as typeof AudioContext;

    const input = new SystemAudioInput();
    const pcmBuffer = (
      input as unknown as {
        pcmBuffer: {
          push: (
            data: Int16Array,
            format: unknown,
            frameCountHint?: number
          ) => unknown[];
        };
      }
    ).pcmBuffer;
    const pushSpy = vi.spyOn(pcmBuffer, 'push');

    await input.start({
      sampleRate: 16000,
      channels: 1,
      chunkSize: 1024,
      mode: 'device',
    });

    const processorNode = audioContext.createScriptProcessor.mock.results[0]
      ?.value as {
      onaudioprocess?: (event: {
        inputBuffer: {
          numberOfChannels: number;
          length: number;
          getChannelData: (channel: number) => Float32Array;
        };
      }) => void;
    };
    const channelData = new Float32Array(1024).fill(0.25);
    processorNode.onaudioprocess?.({
      inputBuffer: {
        numberOfChannels: 1,
        length: 1024,
        getChannelData: (_channel: number) => channelData,
      },
    });

    expect(pushSpy).toHaveBeenCalled();
    expect(pushSpy.mock.calls[0]?.[2]).toBe(1024);
  });

  it('buffers worklet messages until chunkSize threshold is reached', async () => {
    const input = new SystemAudioInput();
    const listener = vi.fn();
    input.onData(listener);

    await input.start({
      sampleRate: 16000,
      channels: 1,
      chunkSize: 256,
      mode: 'device',
    });

    const worklet = workletNodeInstances[0];
    expect(worklet).toBeDefined();

    const emitWorkletChunk = (samples: Int16Array) => {
      worklet.port.onmessage?.({
        data: {
          type: 'chunk',
          pcm16: samples.buffer,
          channels: 1,
          frames: samples.length,
        },
      });
    };

    emitWorkletChunk(new Int16Array(128).fill(1));
    expect(listener).toHaveBeenCalledTimes(0);

    emitWorkletChunk(new Int16Array(128).fill(2));
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener.mock.calls[0]?.[0]?.data).toHaveLength(256);
  });

  it('uses fast-path for worklet chunks already matching aggregate size', async () => {
    const input = new SystemAudioInput();
    const listener = vi.fn();
    input.onData(listener);

    await input.start({
      sampleRate: 16000,
      channels: 1,
      chunkSize: 256,
      mode: 'device',
    });

    const worklet = workletNodeInstances[0];
    expect(worklet).toBeDefined();
    const samples = new Int16Array(256).fill(7);
    worklet.port.onmessage?.({
      data: {
        type: 'chunk',
        pcm16: samples.buffer,
        channels: 1,
        frames: 256,
      },
    });

    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener.mock.calls[0]?.[0]?.data.buffer).toBe(samples.buffer);
  });

  it('resets pending buffered samples after stop', async () => {
    const input = new SystemAudioInput();
    const listener = vi.fn();
    input.onData(listener);

    await input.start({
      sampleRate: 16000,
      channels: 1,
      chunkSize: 256,
      mode: 'device',
    });

    const firstWorklet = workletNodeInstances[0];
    expect(firstWorklet).toBeDefined();

    firstWorklet.port.onmessage?.({
      data: {
        type: 'chunk',
        pcm16: new Int16Array(128).fill(1).buffer,
        channels: 1,
        frames: 128,
      },
    });
    expect(listener).toHaveBeenCalledTimes(0);

    await input.stop();
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener.mock.calls[0]?.[0]?.data).toHaveLength(128);

    await input.start({
      sampleRate: 16000,
      channels: 1,
      chunkSize: 256,
      mode: 'device',
    });

    const secondWorklet = workletNodeInstances[1];
    expect(secondWorklet).toBeDefined();
    secondWorklet.port.onmessage?.({
      data: {
        type: 'chunk',
        pcm16: new Int16Array(128).fill(2).buffer,
        channels: 1,
        frames: 128,
      },
    });

    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('交付采集尾音后继续接收下一段音频', async () => {
    const input = new SystemAudioInput();
    const listener = vi.fn();
    input.onData(listener);
    await input.start({ sampleRate: 16000, channels: 1, chunkSize: 256, mode: 'device' });
    const worklet = workletNodeInstances[0];
    worklet.port.postMessage.mockImplementation((message: { type: string; requestId: number }) => {
      if (message.type === 'flush') {
        worklet.port.onmessage?.({ data: { type: 'flush_ack', requestId: message.requestId } });
      }
    });
    worklet.port.onmessage?.({
      data: { type: 'chunk', pcm16: new Int16Array(128).fill(1).buffer, channels: 1, frames: 128 },
    });
    await (input as SystemAudioInput & { flushPendingAudio?: () => Promise<void> }).flushPendingAudio?.();
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener.mock.calls[0]?.[0]?.data).toHaveLength(128);

    worklet.port.onmessage?.({
      data: { type: 'chunk', pcm16: new Int16Array(256).fill(2).buffer, channels: 1, frames: 256 },
    });
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('采集线程短暂繁忙时等待迟到但有效的收尾确认', async () => {
    vi.useFakeTimers();
    try {
      const input = new SystemAudioInput();
      await input.start({ sampleRate: 16000, channels: 1, chunkSize: 256, mode: 'device' });
      const worklet = workletNodeInstances[0];
      const result = input.flushPendingAudio().then(() => 'ok', () => 'failed');
      const requestId = worklet.port.postMessage.mock.calls.at(-1)?.[0].requestId;
      await vi.advanceTimersByTimeAsync(150);
      worklet.port.onmessage?.({ data: { type: 'flush_ack', requestId } });
      expect(await result).toBe('ok');
    } finally { vi.useRealTimers(); }
  });

  it('收尾未收到采集器确认时报告失败并保留尾音', async () => {
    vi.useFakeTimers();
    try {
      const input = new SystemAudioInput();
      const listener = vi.fn();
      input.onData(listener);
      await input.start({ sampleRate: 16000, channels: 1, chunkSize: 256, mode: 'device' });
      const worklet = workletNodeInstances[0];
      worklet.port.onmessage?.({
        data: { type: 'chunk', pcm16: new Int16Array(128).fill(1).buffer, channels: 1, frames: 128 },
      });
      const result = input.flushPendingAudio().then(() => null, error => error);
      await vi.advanceTimersByTimeAsync(1050);
      expect(await result).toMatchObject({ message: 'stt_audio_flush_timeout' });
      expect(listener).not.toHaveBeenCalled();
      worklet.port.onmessage?.({
        data: { type: 'chunk', pcm16: new Int16Array(128).fill(2).buffer, channels: 1, frames: 128 },
      });
      expect(listener).toHaveBeenCalledOnce();
      expect(listener.mock.calls[0]?.[0]?.data).toHaveLength(256);
    } finally {
      vi.useRealTimers();
    }
  });

  it('过期的收尾确认不能让下一次收尾提前成功', async () => {
    vi.useFakeTimers();
    try {
      const input = new SystemAudioInput();
      await input.start({ sampleRate: 16000, channels: 1, chunkSize: 256, mode: 'device' });
      const worklet = workletNodeInstances[0];
      const first = input.flushPendingAudio().catch(error => error);
      const firstId = worklet.port.postMessage.mock.calls.at(-1)?.[0].requestId;
      await vi.advanceTimersByTimeAsync(1050);
      expect(await first).toMatchObject({ message: 'stt_audio_flush_timeout' });
      const second = input.flushPendingAudio().then(() => 'ok', error => error.message);
      const secondId = worklet.port.postMessage.mock.calls.at(-1)?.[0].requestId;
      expect(firstId).not.toBe(secondId);
      worklet.port.onmessage?.({ data: { type: 'flush_ack', requestId: firstId } });
      await vi.advanceTimersByTimeAsync(1050);
      expect(await second).toBe('stt_audio_flush_timeout');
    } finally {
      vi.useRealTimers();
    }
  });

  it('waits for worklet flush ack before resolving stop', async () => {
    vi.useFakeTimers();
    try {
      const input = new SystemAudioInput();
      const listener = vi.fn();
      input.onData(listener);

      await input.start({
        sampleRate: 16000,
        channels: 1,
        chunkSize: 256,
        mode: 'device',
      });

      const worklet = workletNodeInstances[0];
      expect(worklet).toBeDefined();
      worklet.port.postMessage.mockImplementation((payload: unknown) => {
        if (
          typeof payload === 'object' &&
          payload !== null &&
          (payload as { type?: unknown }).type === 'flush'
        ) {
          setTimeout(() => {
            worklet.port.onmessage?.({
              data: {
                type: 'chunk',
                pcm16: new Int16Array([9, 8]).buffer,
                channels: 1,
                frames: 2,
              },
            });
            worklet.port.onmessage?.({
              data: { type: 'flush_ack', requestId: (payload as { requestId: number }).requestId },
            });
          }, 0);
        }
      });

      let settled = false;
      const stopPromise = input.stop().then(() => {
        settled = true;
      });

      await Promise.resolve();
      expect(settled).toBe(false);

      vi.runAllTimers();
      await stopPromise;
      expect(settled).toBe(true);
      expect(listener).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.any(Int16Array),
        })
      );
    } finally {
      vi.useRealTimers();
    }
  });

  it('drops stale worklet chunks from previous epoch after discard ack', async () => {
    const input = new SystemAudioInput();
    const listener = vi.fn();
    input.onData(listener);

    await input.start({
      sampleRate: 16000,
      channels: 1,
      chunkSize: 256,
      mode: 'device',
    });

    const worklet = workletNodeInstances[0];
    expect(worklet).toBeDefined();
    worklet.port.postMessage.mockImplementation((payload: unknown) => {
      if (
        typeof payload === 'object' &&
        payload !== null &&
        (payload as { type?: unknown }).type === 'discard'
      ) {
        worklet.port.onmessage?.({
          data: { type: 'discard_ack', epoch: 1 },
        });
      }
    });

    await input.discardPendingAudio();

    worklet.port.onmessage?.({
      data: {
        type: 'chunk',
        pcm16: new Int16Array(256).fill(1).buffer,
        channels: 1,
        frames: 256,
        epoch: 0,
      },
    });
    worklet.port.onmessage?.({
      data: {
        type: 'chunk',
        pcm16: new Int16Array(256).fill(2).buffer,
        channels: 1,
        frames: 256,
        epoch: 1,
      },
    });

    expect(listener).toHaveBeenCalledTimes(1);
    const emittedData = listener.mock.calls[0]?.[0]?.data as
      | Int16Array
      | undefined;
    expect(emittedData?.[0]).toBe(2);
  });

  it('drops stale chunks when discard ack times out but next epoch data arrives', async () => {
    vi.useFakeTimers();
    try {
      const input = new SystemAudioInput();
      const listener = vi.fn();
      input.onData(listener);

      await input.start({
        sampleRate: 16000,
        channels: 1,
        chunkSize: 256,
        mode: 'device',
      });

      const worklet = workletNodeInstances[0];
      expect(worklet).toBeDefined();
      worklet.port.postMessage.mockImplementation(() => {
        // Intentionally do not emit discard_ack to force timeout path.
      });

      const discardPromise = input.discardPendingAudio();
      await Promise.resolve();
      vi.advanceTimersByTime(50);
      await discardPromise;

      worklet.port.onmessage?.({
        data: {
          type: 'chunk',
          pcm16: new Int16Array(256).fill(1).buffer,
          channels: 1,
          frames: 256,
          epoch: 0,
        },
      });
      worklet.port.onmessage?.({
        data: {
          type: 'chunk',
          pcm16: new Int16Array(256).fill(2).buffer,
          channels: 1,
          frames: 256,
          epoch: 1,
        },
      });

      expect(listener).toHaveBeenCalledTimes(1);
      const emittedData = listener.mock.calls[0]?.[0]?.data as
        | Int16Array
        | undefined;
      expect(emittedData?.[0]).toBe(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('ignores stale worklet chunks from the previous start session', async () => {
    const input = new SystemAudioInput();
    const listener = vi.fn();
    input.onData(listener);

    await input.start({
      sampleRate: 16000,
      channels: 1,
      chunkSize: 256,
      mode: 'device',
    });
    const firstWorklet = workletNodeInstances[0];
    expect(firstWorklet).toBeDefined();

    await input.stop();
    await input.start({
      sampleRate: 16000,
      channels: 1,
      chunkSize: 256,
      mode: 'device',
    });
    const secondWorklet = workletNodeInstances[1];
    expect(secondWorklet).toBeDefined();
    listener.mockClear();

    firstWorklet.port.onmessage?.({
      data: {
        type: 'chunk',
        pcm16: new Int16Array(256).fill(1).buffer,
        channels: 1,
        frames: 256,
        epoch: 0,
      },
    });
    secondWorklet.port.onmessage?.({
      data: {
        type: 'chunk',
        pcm16: new Int16Array(256).fill(2).buffer,
        channels: 1,
        frames: 256,
        epoch: 0,
      },
    });

    expect(listener).toHaveBeenCalledTimes(1);
    const emittedData = listener.mock.calls[0]?.[0]?.data as
      | Int16Array
      | undefined;
    expect(emittedData?.[0]).toBe(2);
  });
});
