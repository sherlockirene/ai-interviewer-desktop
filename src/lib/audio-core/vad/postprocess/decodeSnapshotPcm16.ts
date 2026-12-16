import type { SttAudioInput } from 'shared/stt/types';

const toChunkTag = (bytes: Uint8Array, offset: number): string => {
  return String.fromCharCode(
    bytes[offset] ?? 0,
    bytes[offset + 1] ?? 0,
    bytes[offset + 2] ?? 0,
    bytes[offset + 3] ?? 0
  );
};

const readUint32LE = (bytes: Uint8Array, offset: number): number => {
  return (
    (bytes[offset] ?? 0) |
    ((bytes[offset + 1] ?? 0) << 8) |
    ((bytes[offset + 2] ?? 0) << 16) |
    ((bytes[offset + 3] ?? 0) << 24)
  );
};

const decodeRawPcm16 = (bytes: Uint8Array): Int16Array => {
  const sampleCount = Math.floor(bytes.byteLength / 2);
  if (sampleCount <= 0) {
    return new Int16Array();
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, sampleCount * 2);
  const pcm = new Int16Array(sampleCount);
  for (let index = 0; index < sampleCount; index += 1) {
    pcm[index] = view.getInt16(index * 2, true);
  }
  return pcm;
};

const resolveWavDataChunk = (bytes: Uint8Array): Uint8Array | null => {
  if (bytes.byteLength < 44) {
    return null;
  }
  if (toChunkTag(bytes, 0) !== 'RIFF' || toChunkTag(bytes, 8) !== 'WAVE') {
    return null;
  }
  let cursor = 12;
  while (cursor + 8 <= bytes.byteLength) {
    const chunkTag = toChunkTag(bytes, cursor);
    const chunkSize = readUint32LE(bytes, cursor + 4);
    cursor += 8;
    if (chunkSize < 0) {
      return null;
    }
    if (chunkTag === 'data') {
      const dataEnd = Math.min(bytes.byteLength, cursor + chunkSize);
      if (dataEnd <= cursor) {
        return new Uint8Array();
      }
      return bytes.subarray(cursor, dataEnd);
    }
    cursor += chunkSize;
    if (cursor % 2 !== 0) {
      cursor += 1;
    }
  }
  return null;
};

export const decodeSnapshotPcm16 = (snapshot: SttAudioInput): Int16Array => {
  const dataChunk = resolveWavDataChunk(snapshot.audio);
  return decodeRawPcm16(dataChunk ?? snapshot.audio);
};

