// buffer stores captured audio chunks for batch transcription.
import { getAudioEncoderPreferred } from 'lib/audio-core/config/audioCoreFlags';
import type { AudioEncoder } from 'lib/audio-core/encoder/AudioEncoder';
import { WavPcm16Encoder } from 'lib/audio-core/encoder/WavPcm16Encoder';
import {
  segmentSentenceWindowSamples,
  type CommitVadStats,
} from 'lib/audio-core/segmenter/sentenceWindowSegmenter';
import type { AudioChunk, AudioFormat } from 'shared/audio/types';
import type { SttAudioInput } from 'shared/stt/types';

const DEFAULT_BUFFER_MAX_SECONDS = 60;
const defaultEncoder = new WavPcm16Encoder();
const encoderByPreference: Record<'wav' | 'opus' | 'aac', AudioEncoder> = {
  wav: defaultEncoder,
  opus: defaultEncoder,
  aac: defaultEncoder,
};

type SnapshotOptions = {
  seconds?: number;
  trimLeadingSilence?: boolean;
  minSpeechMs?: number;
};

export class SttBatchBuffer {
  private chunks: Int16Array[] = [];
  private totalSamples = 0;
  private format: AudioFormat | null = null;
  private source: 'system' | 'device' = 'system';
  private maxSeconds: number;
  private lastCommitVadStats: CommitVadStats | null = null;

  constructor(maxSeconds: number = DEFAULT_BUFFER_MAX_SECONDS) {
    this.maxSeconds = Math.max(1, Math.floor(maxSeconds));
  }

  public setMaxSeconds(maxSeconds: number): void {
    this.maxSeconds = Math.max(1, Math.floor(maxSeconds));
    this.pruneBuffer();
  }

  public append(chunk: AudioChunk): void {
    if (!this.format) {
      this.format = chunk.format;
      this.source = chunk.source;
    }
    this.chunks.push(chunk.data);
    this.totalSamples += chunk.data.length;
    this.pruneBuffer();
  }

  public reset(): void {
    this.chunks = [];
    this.totalSamples = 0;
    this.format = null;
  }

  public getSnapshot(seconds?: number): SttAudioInput | null {
    return this.getSnapshotWithOptions({ seconds });
  }

  public getCommitSnapshot(options: SnapshotOptions): SttAudioInput | null {
    return this.getSnapshotWithOptions(options);
  }

  public getBufferedSeconds(): number {
    if (!this.format || this.totalSamples <= 0) {
      return 0;
    }
    return (
      this.totalSamples / (this.format.sampleRate * this.format.channels)
    );
  }

  public getLastCommitVadStats(): CommitVadStats | null {
    return this.lastCommitVadStats;
  }

  private getSnapshotWithOptions(options: SnapshotOptions): SttAudioInput | null {
    this.lastCommitVadStats = null;
    if (!this.format || this.totalSamples === 0) {
      return null;
    }
    const seconds = options.seconds;
    let samples = seconds
      ? this.collectTailSamples(seconds)
      : this.collectAllSamples();

    if (!samples.length) {
      return null;
    }
    const segmentResult = segmentSentenceWindowSamples(samples, this.format, {
      trimLeadingSilence: options.trimLeadingSilence,
      minSpeechMs: options.minSpeechMs,
    });
    this.lastCommitVadStats = segmentResult.vadStats;
    if (!segmentResult.samples?.length) {
      return null;
    }
    samples = segmentResult.samples;

    const encoded = this.resolveEncoder().encode(samples, this.format);

    return {
      audio: encoded.bytes,
      format: this.format,
      mimeType: encoded.mimeType,
      source: this.source,
    };
  }

  private resolveEncoder(): AudioEncoder {
    const preferred = getAudioEncoderPreferred();
    return encoderByPreference[preferred] ?? defaultEncoder;
  }

  private pruneBuffer(): void {
    if (!this.format) {
      return;
    }
    const maxSamples =
      this.format.sampleRate * this.format.channels * this.maxSeconds;
    if (this.totalSamples <= maxSamples || this.chunks.length === 0) {
      return;
    }

    let overflow = this.totalSamples - maxSamples;
    let removeCount = 0;
    let removedSamples = 0;
    while (removeCount < this.chunks.length && overflow > 0) {
      const chunk = this.chunks[removeCount];
      if (chunk.length <= overflow) {
        overflow -= chunk.length;
        removedSamples += chunk.length;
        removeCount += 1;
        continue;
      }
      break;
    }

    if (removeCount > 0) {
      this.chunks.splice(0, removeCount);
    }

    if (overflow > 0 && this.chunks.length > 0) {
      const first = this.chunks[0];
      this.chunks[0] = first.slice(overflow);
      removedSamples += overflow;
    }
    this.totalSamples -= removedSamples;
  }

  private collectAllSamples(): Int16Array {
    return this.concatSamples(this.chunks, this.totalSamples);
  }

  private collectTailSamples(seconds: number): Int16Array {
    if (!this.format) {
      return new Int16Array();
    }
    const maxSamples = this.format.sampleRate * this.format.channels * seconds;
    const targetSamples = Math.min(maxSamples, this.totalSamples);
    let remaining = targetSamples;
    const tail: Int16Array[] = [];

    for (let index = this.chunks.length - 1; index >= 0; index -= 1) {
      if (remaining <= 0) {
        break;
      }
      const chunk = this.chunks[index];
      if (chunk.length <= remaining) {
        tail.push(chunk);
        remaining -= chunk.length;
      } else {
        tail.push(chunk.slice(chunk.length - remaining));
        remaining = 0;
      }
    }

    return this.concatSamples(tail.reverse(), targetSamples - remaining);
  }

  private concatSamples(chunks: Int16Array[], total: number): Int16Array {
    const merged = new Int16Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      merged.set(chunk, offset);
      offset += chunk.length;
    }
    return merged;
  }
}
