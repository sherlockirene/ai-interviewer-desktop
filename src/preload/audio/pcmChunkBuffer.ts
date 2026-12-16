// PCM chunk buffering with optional fast-path emission for aligned frames.
import type { AudioFormat } from 'shared/audio/types';

export type BufferedPcmChunk = {
  data: Int16Array;
  format: AudioFormat;
};

export class PcmChunkBuffer {
  private readonly targetFrames: () => number;
  private pendingChunks: Int16Array[] = [];
  private pendingHead = 0;
  private pendingSamples = 0;
  private pendingFormat: AudioFormat | null = null;

  constructor(targetFrames: () => number) {
    this.targetFrames = targetFrames;
  }

  public reset() {
    this.pendingChunks = [];
    this.pendingHead = 0;
    this.pendingSamples = 0;
    this.pendingFormat = null;
  }

  public push(
    data: Int16Array,
    format: AudioFormat,
    frameCountHint?: number
  ): BufferedPcmChunk[] {
    if (!data.length) {
      return [];
    }
    const targetFrames = this.targetFrames();
    const exactFrameMatch =
      typeof frameCountHint === 'number' &&
      Number.isFinite(frameCountHint) &&
      Math.floor(frameCountHint) === targetFrames;
    const noPendingSamples = this.pendingSamples === 0;
    const formatStable =
      !this.pendingFormat ||
      noPendingSamples ||
      (this.pendingFormat.channels === format.channels &&
        this.pendingFormat.sampleRate === format.sampleRate);
    if (exactFrameMatch && noPendingSamples && formatStable) {
      this.pendingFormat = format;
      return [{ data, format }];
    }
    if (!this.pendingFormat) {
      this.pendingFormat = format;
    }
    if (
      this.pendingFormat.channels !== format.channels ||
      this.pendingFormat.sampleRate !== format.sampleRate
    ) {
      const emitted = this.flush();
      this.pendingFormat = format;
      this.pendingChunks.push(data);
      this.pendingSamples += data.length;
      return [...emitted, ...this.emitBuffered(false)];
    }
    this.pendingChunks.push(data);
    this.pendingSamples += data.length;
    return this.emitBuffered(false);
  }

  public flush(): BufferedPcmChunk[] {
    return this.emitBuffered(true);
  }

  private emitBuffered(forceFlush: boolean): BufferedPcmChunk[] {
    const format = this.pendingFormat;
    if (!format || this.pendingSamples <= 0) {
      return [];
    }
    const targetSamples = Math.max(
      1,
      this.targetFrames() * Math.max(1, format.channels)
    );
    const emitted: BufferedPcmChunk[] = [];
    while (
      this.pendingSamples >= targetSamples ||
      (forceFlush && this.pendingSamples > 0)
    ) {
      const sampleCount = forceFlush ? this.pendingSamples : targetSamples;
      emitted.push({
        data: this.consume(sampleCount),
        format,
      });
    }
    return emitted;
  }

  private consume(sampleCount: number): Int16Array {
    const target = Math.max(0, Math.min(sampleCount, this.pendingSamples));
    const merged = new Int16Array(target);
    let offset = 0;
    while (offset < target) {
      const head = this.pendingChunks[this.pendingHead];
      if (!head) {
        break;
      }
      const remaining = target - offset;
      if (head.length <= remaining) {
        merged.set(head, offset);
        offset += head.length;
        this.pendingHead += 1;
        this.pendingSamples -= head.length;
        continue;
      }
      merged.set(head.subarray(0, remaining), offset);
      this.pendingChunks[this.pendingHead] = head.subarray(remaining);
      this.pendingSamples -= remaining;
      offset += remaining;
    }
    this.compactPendingChunks(this.pendingSamples === 0);
    return merged;
  }

  private compactPendingChunks(force = false): void {
    if (this.pendingHead <= 0) {
      return;
    }
    if (!force && this.pendingHead < 64 && this.pendingHead * 2 < this.pendingChunks.length) {
      return;
    }
    this.pendingChunks.splice(0, this.pendingHead);
    this.pendingHead = 0;
  }
}
