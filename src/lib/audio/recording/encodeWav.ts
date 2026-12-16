// WAV encoding helper for PCM16 audio data.
import type { AudioFormat } from 'shared/audio/types';

const WAV_HEADER_SIZE = 44;

const writeString = (view: DataView, offset: number, value: string) => {
  for (let index = 0; index < value.length; index += 1) {
    view.setUint8(offset + index, value.charCodeAt(index));
  }
};

export const encodeWav = (
  data: Int16Array,
  format: AudioFormat,
): Uint8Array => {
  // PCM16 WAV header followed by interleaved samples.
  const dataByteLength = data.length * 2;
  const buffer = new ArrayBuffer(WAV_HEADER_SIZE + dataByteLength);
  const view = new DataView(buffer);

  writeString(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataByteLength, true);
  writeString(view, 8, 'WAVE');
  writeString(view, 12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, format.channels, true);
  view.setUint32(24, format.sampleRate, true);
  view.setUint32(28, format.sampleRate * format.channels * 2, true);
  view.setUint16(32, format.channels * 2, true);
  view.setUint16(34, 16, true);
  writeString(view, 36, 'data');
  view.setUint32(40, dataByteLength, true);

  let offset = WAV_HEADER_SIZE;
  for (let index = 0; index < data.length; index += 1) {
    view.setInt16(offset, data[index], true);
    offset += 2;
  }

  return new Uint8Array(buffer);
};
