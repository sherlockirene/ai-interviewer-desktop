import { describe, expect, it } from 'vitest';
import type { SttAudioInput } from 'shared/stt/types';
import { createOutputFromSegments } from '../providers/silero/sileroVadSegmentCompaction';

const encodeWav = (samples: Int16Array): Uint8Array => {
  const headerBytes = 44;
  const wav = new Uint8Array(headerBytes + samples.length * 2);
  wav[0] = 0x52;
  wav[1] = 0x49;
  wav[2] = 0x46;
  wav[3] = 0x46;
  wav[8] = 0x57;
  wav[9] = 0x41;
  wav[10] = 0x56;
  wav[11] = 0x45;
  wav[12] = 0x66;
  wav[13] = 0x6d;
  wav[14] = 0x74;
  wav[15] = 0x20;
  wav[16] = 16;
  wav[20] = 1;
  wav[22] = 1;
  wav[24] = 0x80;
  wav[25] = 0x3e;
  wav[28] = 0x00;
  wav[29] = 0x7d;
  wav[32] = 2;
  wav[34] = 16;
  wav[36] = 0x64;
  wav[37] = 0x61;
  wav[38] = 0x74;
  wav[39] = 0x61;
  const dataBytes = samples.length * 2;
  wav[40] = dataBytes & 0xff;
  wav[41] = (dataBytes >> 8) & 0xff;
  wav[42] = (dataBytes >> 16) & 0xff;
  wav[43] = (dataBytes >> 24) & 0xff;
  const view = new DataView(wav.buffer);
  let offset = 44;
  for (const sample of samples) {
    view.setInt16(offset, sample, true);
    offset += 2;
  }
  return wav;
};

describe('sileroVadSegmentCompaction', () => {
  it('decodes wav data chunk before compaction', () => {
    const snapshot: SttAudioInput = {
      audio: encodeWav(new Int16Array([1000, -1000, 2000, -2000])),
      format: {
        sampleRate: 16_000,
        channels: 1,
        bitDepth: 16,
      },
      mimeType: 'audio/wav',
      source: 'system',
    };

    const result = createOutputFromSegments({
      snapshot,
      format: snapshot.format,
      segments: [
        {
          startMs: 0,
          endMs: 1,
        },
      ],
      trimLeadingSilence: true,
      compactEnabled: true,
    });

    expect(result.speechMs).toBe(0);
    expect(result.output).not.toBeNull();
    const outputBytes = result.output?.audio ?? new Uint8Array();
    // Output must be a tiny wav data chunk from the 4 input PCM samples,
    // not a compaction derived from the RIFF header bytes.
    expect(outputBytes.byteLength).toBeLessThanOrEqual(52);
  });
});
