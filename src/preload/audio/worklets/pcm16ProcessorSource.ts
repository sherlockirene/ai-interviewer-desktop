// Worklet module source for PCM16 aggregation and flush ack handshake.
export const WORKLET_PROCESSOR_NAME = 'pcm16-processor';

export const WORKLET_MODULE_SOURCE = `
class Pcm16Processor extends AudioWorkletProcessor {
  constructor(options) {
    super();
    const configured =
      options &&
      options.processorOptions &&
      typeof options.processorOptions.aggregateFrames === 'number'
        ? Math.floor(options.processorOptions.aggregateFrames)
        : 4096;
    this.aggregateFrames = Math.max(1, configured);
    this.pendingChunks = [];
    this.pendingHead = 0;
    this.pendingSamples = 0;
    this.channels = 0;
    this.epoch = 0;
    this.port.onmessage = event => {
      if (event && event.data && event.data.type === 'flush') {
        this.flushPending();
        this.port.postMessage({ type: 'flush_ack', requestId: event.data.requestId });
        return;
      }
      if (event && event.data && event.data.type === 'discard') {
        this.pendingChunks = [];
        this.pendingHead = 0;
        this.pendingSamples = 0;
        this.epoch += 1;
        this.port.postMessage({ type: 'discard_ack', epoch: this.epoch });
      }
    };
  }

  flushPending() {
    if (this.pendingSamples <= 0 || this.channels <= 0) {
      return;
    }
    const output = this.consumeSamples(this.pendingSamples);
    const frames = Math.max(1, Math.floor(output.length / this.channels));
    this.port.postMessage(
      {
        type: 'chunk',
        pcm16: output.buffer,
        channels: this.channels,
        frames,
        epoch: this.epoch,
      },
      [output.buffer]
    );
  }

  compactPendingChunks(force = false) {
    if (this.pendingHead <= 0) {
      return;
    }
    if (
      !force &&
      this.pendingHead < 64 &&
      this.pendingHead * 2 < this.pendingChunks.length
    ) {
      return;
    }
    this.pendingChunks.splice(0, this.pendingHead);
    this.pendingHead = 0;
  }

  consumeSamples(targetSamples) {
    const output = new Int16Array(targetSamples);
    let offset = 0;
    while (offset < targetSamples && this.pendingHead < this.pendingChunks.length) {
      const head = this.pendingChunks[this.pendingHead];
      const remaining = targetSamples - offset;
      if (head.length <= remaining) {
        output.set(head, offset);
        offset += head.length;
        this.pendingHead += 1;
        this.pendingSamples -= head.length;
        continue;
      }
      output.set(head.subarray(0, remaining), offset);
      this.pendingChunks[this.pendingHead] = head.subarray(remaining);
      this.pendingSamples -= remaining;
      offset += remaining;
    }
    if (this.pendingSamples <= 0) {
      this.pendingChunks = [];
      this.pendingHead = 0;
    } else {
      this.compactPendingChunks(false);
    }
    return output;
  }

  process(inputs) {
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
        const intSample =
          clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
        interleaved[frame * channels + channel] = intSample;
      }
    }
    if (this.channels !== channels) {
      this.pendingChunks = [];
      this.pendingHead = 0;
      this.pendingSamples = 0;
      this.channels = channels;
    }
    this.pendingChunks.push(interleaved);
    this.pendingSamples += interleaved.length;
    const targetSamples = this.aggregateFrames * channels;
    while (this.pendingSamples >= targetSamples) {
      const output = this.consumeSamples(targetSamples);
      this.port.postMessage(
        {
          type: 'chunk',
          pcm16: output.buffer,
          channels,
          frames: this.aggregateFrames,
          epoch: this.epoch,
        },
        [output.buffer]
      );
    }
    return true;
  }
}
registerProcessor('${WORKLET_PROCESSOR_NAME}', Pcm16Processor);
`;
