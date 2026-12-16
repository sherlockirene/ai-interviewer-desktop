import type { VadSegment } from '../contracts/vadTypes';

export const normalizeVadSegments = (input: {
  segments: VadSegment[];
  totalMs: number;
  paddingMs: number;
}): VadSegment[] => {
  const padded = input.segments
    .map(segment => ({
      startMs: Math.max(0, Math.floor(segment.startMs - input.paddingMs)),
      endMs: Math.min(input.totalMs, Math.ceil(segment.endMs + input.paddingMs)),
    }))
    .filter(segment => segment.endMs > segment.startMs)
    .sort((left, right) => left.startMs - right.startMs);

  const merged: VadSegment[] = [];
  for (const segment of padded) {
    const previous = merged[merged.length - 1];
    if (!previous || segment.startMs > previous.endMs) {
      merged.push(segment);
      continue;
    }
    previous.endMs = Math.max(previous.endMs, segment.endMs);
  }
  return merged;
};
