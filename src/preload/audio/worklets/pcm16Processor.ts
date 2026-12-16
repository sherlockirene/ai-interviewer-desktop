// AudioWorklet processor that emits PCM16 audio frames.
/// <reference lib="webworker" />

declare class AudioWorkletProcessor {
  public readonly port: MessagePort;
  public constructor();
  public process(inputs: Float32Array[][]): boolean;
}

declare function registerProcessor(
  name: string,
  processor: typeof AudioWorkletProcessor
): void;

class Pcm16Processor extends AudioWorkletProcessor {
  public process(inputs: Float32Array[][]): boolean {
    const input = inputs[0];
    if (!input || input.length === 0) {
      return true;
    }
    const channels = input.length;
    const frames = input[0].length;
    const interleaved = new Int16Array(frames * channels);

    for (let frame = 0; frame < frames; frame += 1) {
      for (let channel = 0; channel < channels; channel += 1) {
        const sample = input[channel][frame] ?? 0;
        const clamped = Math.max(-1, Math.min(1, sample));
        const intSample = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
        interleaved[frame * channels + channel] = intSample;
      }
    }

    this.port.postMessage(
      {
        type: 'chunk',
        pcm16: interleaved.buffer,
        channels,
        frames,
      },
      [interleaved.buffer]
    );

    return true;
  }
}

registerProcessor('pcm16-processor', Pcm16Processor);
