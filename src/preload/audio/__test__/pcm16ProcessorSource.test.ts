import { describe, expect, it } from 'vitest';
import {
  WORKLET_MODULE_SOURCE,
  WORKLET_PROCESSOR_NAME,
} from '../worklets/pcm16ProcessorSource';

type WorkletChunkMessage = {
  type: string;
  frames?: number;
  channels?: number;
  pcm16?: ArrayBuffer;
};

type ProcessorInstance = {
  process: (inputs: Float32Array[][]) => boolean;
  port: {
    onmessage: ((event: { data: unknown }) => void) | null;
    postMessage: (message: unknown, transfer?: unknown[]) => void;
  };
  pendingChunks: Int16Array[];
};

type RegisteredProcessor = {
  name: string;
  ctor: new (options?: unknown) => ProcessorInstance;
};

describe('pcm16ProcessorSource', () => {
  it('aggregates high-volume frames without repeated shift operations', () => {
    const emitted: WorkletChunkMessage[] = [];
    let registered: RegisteredProcessor | null = null;
    const globals = globalThis as unknown as {
      AudioWorkletProcessor?: unknown;
      registerProcessor?: unknown;
    };
    const originalAudioWorkletProcessor = globals.AudioWorkletProcessor;
    const originalRegisterProcessor = globals.registerProcessor;

    class MockAudioWorkletProcessor {
      public readonly port = {
        onmessage: null as ((event: { data: unknown }) => void) | null,
        postMessage: (
          message: WorkletChunkMessage,
          _transfer?: unknown[]
        ) => {
          emitted.push(message);
        },
      };
    }

    globals.AudioWorkletProcessor = MockAudioWorkletProcessor;
    globals.registerProcessor = (name: string, ctor: unknown) => {
      registered = {
        name,
        ctor: ctor as RegisteredProcessor['ctor'],
      };
    };

    try {
      new Function(WORKLET_MODULE_SOURCE)();
      const registeredProcessor = registered as RegisteredProcessor | null;
      if (!registeredProcessor) {
        throw new Error('processor should be registered');
      }
      expect(registeredProcessor.name).toBe(WORKLET_PROCESSOR_NAME);

      const processor = new registeredProcessor.ctor({
        processorOptions: {
          aggregateFrames: 4,
        },
      });
      processor.process([[new Float32Array([0.25])]]);
      const pending = processor.pendingChunks;
      let shiftCalls = 0;
      const originalShift = pending.shift;
      pending.shift = function patchedShift(): Int16Array | undefined {
        shiftCalls += 1;
        return originalShift.call(this) as Int16Array | undefined;
      };

      try {
        for (let index = 1; index < 80; index += 1) {
          const sample = (index % 8) / 8;
          processor.process([[new Float32Array([sample])]]);
        }
      } finally {
        pending.shift = originalShift;
      }

      const chunkMessages = emitted.filter(message => message.type === 'chunk');
      expect(chunkMessages).toHaveLength(20);
      expect(
        chunkMessages.every(
          message => message.frames === 4 && message.channels === 1
        )
      ).toBe(true);
      expect(shiftCalls).toBe(0);
      // 中文：尾音必须先于带请求标识的确认交付。
      emitted.length = 0;
      processor.process([[new Float32Array([0.5, 0.25])]]);
      processor.port.onmessage?.({ data: { type: 'flush', requestId: 17 } });
      expect(emitted.map(message => message.type)).toEqual(['chunk', 'flush_ack']);
      expect(emitted[0].frames).toBe(2);
      expect(emitted[1]).toMatchObject({ requestId: 17 });
    } finally {
      if (originalAudioWorkletProcessor === undefined) {
        globals.AudioWorkletProcessor = undefined;
      } else {
        globals.AudioWorkletProcessor = originalAudioWorkletProcessor;
      }
      if (originalRegisterProcessor === undefined) {
        globals.registerProcessor = undefined;
      } else {
        globals.registerProcessor = originalRegisterProcessor;
      }
    }
  });
});
