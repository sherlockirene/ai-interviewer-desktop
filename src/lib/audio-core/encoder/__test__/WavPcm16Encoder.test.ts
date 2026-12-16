import { describe, expect, it } from 'vitest';
import { encodeWav } from 'lib/audio/recording/encodeWav';
import { WavPcm16Encoder } from '../WavPcm16Encoder';

describe('WavPcm16Encoder', () => {
  it('encodes payload identical to legacy encodeWav output', () => {
    const data = new Int16Array([0, 1000, -1000, 2000, -2000]);
    const format = {
      sampleRate: 16_000,
      channels: 1,
      bitDepth: 16 as const,
    };
    const encoder = new WavPcm16Encoder();

    const encoded = encoder.encode(data, format);
    const legacy = encodeWav(data, format);

    expect(Array.from(encoded.bytes)).toEqual(Array.from(legacy));
    expect(encoded.voiceFormat).toBe('wav');
    expect(encoded.mimeType).toBe('audio/wav');
    expect(encoded.dataLen).toBe(legacy.byteLength);
  });
});
