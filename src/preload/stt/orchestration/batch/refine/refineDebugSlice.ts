// Utility helpers for debug refine stable-prefix extraction.
import type { SttAudioInput } from 'shared/stt/types';
import { decodePcm16FromWav, extractPcmByRangeMs } from '../shared/audioTimeline';
import { toMsFromSamples } from '../shared/math';

export const resolveDebugStableRefineSlice = (input: {
  snapshot: SttAudioInput | null;
  stablePrefixEndMs: number;
  sampleRate: number;
}):
  | {
      ok: true;
      stablePcm: Int16Array;
      stableEndMs: number;
    }
  | {
      ok: false;
      reason: 'empty_audio' | 'no_stable_audio';
    } => {
  if (!input.snapshot || !input.snapshot.audio.length) {
    return {
      ok: false,
      reason: 'empty_audio',
    };
  }
  const cloudPcm = decodePcm16FromWav(input.snapshot.audio);
  if (!cloudPcm.length) {
    return {
      ok: false,
      reason: 'empty_audio',
    };
  }
  const totalDurationMs = toMsFromSamples(cloudPcm.length, input.sampleRate);
  const stableEndMs = Math.max(
    0,
    Math.min(totalDurationMs, Math.floor(input.stablePrefixEndMs))
  );
  if (stableEndMs <= 0) {
    return {
      ok: false,
      reason: 'no_stable_audio',
    };
  }
  const stablePcm = extractPcmByRangeMs({
    samples: cloudPcm,
    sampleRate: input.sampleRate,
    startMs: 0,
    endMs: stableEndMs,
  });
  if (!stablePcm.length) {
    return {
      ok: false,
      reason: 'no_stable_audio',
    };
  }
  return {
    ok: true,
    stablePcm,
    stableEndMs,
  };
};
