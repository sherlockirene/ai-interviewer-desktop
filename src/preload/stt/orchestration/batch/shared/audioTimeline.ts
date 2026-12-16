const WAV_HEADER_BYTES = 44;

export type TimelineChunk = {
  startMs: number;
  endMs: number;
  samples: Int16Array;
};

export const decodePcm16FromWav = (wavBytes: Uint8Array): Int16Array => {
  if (wavBytes.byteLength <= WAV_HEADER_BYTES) {
    return new Int16Array();
  }
  let dataOffset = WAV_HEADER_BYTES;
  for (let index = 12; index + 8 <= wavBytes.byteLength; ) {
    const chunkId = String.fromCharCode(
      wavBytes[index] ?? 0,
      wavBytes[index + 1] ?? 0,
      wavBytes[index + 2] ?? 0,
      wavBytes[index + 3] ?? 0
    );
    const chunkSize =
      (wavBytes[index + 4] ?? 0) |
      ((wavBytes[index + 5] ?? 0) << 8) |
      ((wavBytes[index + 6] ?? 0) << 16) |
      ((wavBytes[index + 7] ?? 0) << 24);
    index += 8;
    if (chunkId === 'data') {
      dataOffset = index;
      break;
    }
    index += Math.max(0, chunkSize);
  }
  if (dataOffset >= wavBytes.byteLength) {
    return new Int16Array();
  }
  const raw = wavBytes.subarray(dataOffset);
  const evenLength = raw.byteLength - (raw.byteLength % 2);
  if (evenLength <= 0) {
    return new Int16Array();
  }
  const view = new DataView(raw.buffer, raw.byteOffset, evenLength);
  const result = new Int16Array(evenLength / 2);
  for (let index = 0; index < result.length; index += 1) {
    result[index] = view.getInt16(index * 2, true);
  }
  return result;
};

export const pruneTimelineChunks = (
  chunks: TimelineChunk[],
  maxWindowMs: number
): void => {
  if (chunks.length === 0) {
    return;
  }
  const latestEndMs = chunks[chunks.length - 1]?.endMs ?? 0;
  const keepFromMs = Math.max(0, latestEndMs - maxWindowMs);
  let removeCount = 0;
  for (const chunk of chunks) {
    if (chunk.endMs >= keepFromMs) {
      break;
    }
    removeCount += 1;
  }
  if (removeCount > 0) {
    chunks.splice(0, removeCount);
  }
};

export const extractPcmForRange = (
  chunks: TimelineChunk[],
  startMs: number,
  endMs: number
): Int16Array => {
  if (endMs <= startMs) {
    return new Int16Array();
  }

  const collected: Int16Array[] = [];
  let total = 0;
  for (const chunk of chunks) {
    const overlapStart = Math.max(startMs, chunk.startMs);
    const overlapEnd = Math.min(endMs, chunk.endMs);
    if (overlapEnd <= overlapStart) {
      continue;
    }
    const chunkDuration = Math.max(1, chunk.endMs - chunk.startMs);
    const startRatio = (overlapStart - chunk.startMs) / chunkDuration;
    const endRatio = (overlapEnd - chunk.startMs) / chunkDuration;
    const sliceStart = Math.max(0, Math.floor(startRatio * chunk.samples.length));
    const sliceEnd = Math.min(
      chunk.samples.length,
      Math.ceil(endRatio * chunk.samples.length)
    );
    if (sliceEnd <= sliceStart) {
      continue;
    }
    const slice = chunk.samples.slice(sliceStart, sliceEnd);
    collected.push(slice);
    total += slice.length;
  }

  if (total <= 0) {
    return new Int16Array();
  }
  const merged = new Int16Array(total);
  let offset = 0;
  for (const item of collected) {
    merged.set(item, offset);
    offset += item.length;
  }
  return merged;
};

export const extractPcmByRangeMs = (input: {
  samples: Int16Array;
  sampleRate: number;
  startMs: number;
  endMs: number;
}): Int16Array => {
  if (input.sampleRate <= 0 || input.endMs <= input.startMs) {
    return new Int16Array();
  }
  const startIndex = Math.max(
    0,
    Math.min(
      input.samples.length,
      Math.floor((input.startMs / 1000) * input.sampleRate)
    )
  );
  const endIndex = Math.max(
    startIndex,
    Math.min(input.samples.length, Math.ceil((input.endMs / 1000) * input.sampleRate))
  );
  if (endIndex <= startIndex) {
    return new Int16Array();
  }
  return input.samples.subarray(startIndex, endIndex);
};
