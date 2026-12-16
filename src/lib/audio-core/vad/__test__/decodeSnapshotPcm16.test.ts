import { describe, expect, it } from 'vitest';
import { WavPcm16Encoder } from 'lib/audio-core/encoder/WavPcm16Encoder';
import { decodeSnapshotPcm16 } from '../postprocess/decodeSnapshotPcm16';

describe('decodeSnapshotPcm16', () => {
  it('decodes pcm from wav payload data chunk', () => {
    const source = new Int16Array([0, 1000, -1000, 3000, -3000]);
    const encoder = new WavPcm16Encoder();
    const encoded = encoder.encode(source, {
      sampleRate: 16_000,
      channels: 1,
      bitDepth: 16,
    });
    const decoded = decodeSnapshotPcm16({
      audio: encoded.bytes,
      format: {
        sampleRate: 16_000,
        channels: 1,
        bitDepth: 16,
      },
      mimeType: encoded.mimeType,
      source: 'system',
    });
    expect(Array.from(decoded)).toEqual(Array.from(source));
  });

  it('falls back to raw pcm decoding for non-wav bytes', () => {
    const raw = new Int16Array([120, -200, 340]);
    const decoded = decodeSnapshotPcm16({
      audio: new Uint8Array(raw.buffer),
      format: {
        sampleRate: 16_000,
        channels: 1,
        bitDepth: 16,
      },
      mimeType: 'audio/wav',
      source: 'system',
    });
    expect(Array.from(decoded)).toEqual(Array.from(raw));
  });
});
