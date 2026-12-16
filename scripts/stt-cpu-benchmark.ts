// STT CPU hotspot benchmark for current vs legacy strategy comparison.
import { performance } from 'node:perf_hooks';
import { createSttOnlineCloudTrack } from '../src/preload/stt/runtime/online/cloudTrack';
import { encodeWav } from '../src/lib/audio/recording/encodeWav';
import { decodePcm16FromWav } from '../src/preload/stt/orchestration/batch/shared/audioTimeline';

type MeasureResult = {
  label: string;
  elapsedMs: number;
  cpuMs: number;
};

const AUDIO_FORMAT = {
  sampleRate: 16_000,
  channels: 1,
  bitDepth: 16,
} as const;

const ITERATIONS = 8_000;
const CHUNK_SAMPLES = 320;

const createChunk = (seed: number): Int16Array => {
  const values = new Int16Array(CHUNK_SAMPLES);
  for (let i = 0; i < values.length; i += 1) {
    values[i] = ((seed + i) % 1000) - 500;
  }
  return values;
};

const measure = (label: string, run: () => void): MeasureResult => {
  const cpuStart = process.cpuUsage();
  const wallStart = performance.now();
  run();
  const wallEnd = performance.now();
  const cpu = process.cpuUsage(cpuStart);
  const cpuMs = (cpu.user + cpu.system) / 1000;
  return {
    label,
    elapsedMs: wallEnd - wallStart,
    cpuMs,
  };
};

const benchmarkCloudTrackCurrent = (): MeasureResult =>
  measure('cloudTrack.current.append', () => {
    const track = createSttOnlineCloudTrack({
      maxSeconds: 60,
      format: AUDIO_FORMAT,
      source: 'system',
    });
    for (let index = 0; index < ITERATIONS; index += 1) {
      track.appendSegment(createChunk(index));
    }
    track.getSnapshot();
  });

const benchmarkCloudTrackLegacy = (): MeasureResult =>
  measure('cloudTrack.legacy.append', () => {
    let last = new Int16Array();
    const maxSamples = 60 * AUDIO_FORMAT.sampleRate * AUDIO_FORMAT.channels;
    for (let index = 0; index < ITERATIONS; index += 1) {
      const incoming = createChunk(index);
      const merged = new Int16Array(last.length + incoming.length);
      merged.set(last, 0);
      merged.set(incoming, last.length);
      if (merged.length > maxSamples) {
        last = merged.subarray(merged.length - maxSamples);
      } else {
        last = merged;
      }
    }
    encodeWav(last, AUDIO_FORMAT);
  });

const benchmarkFallbackCurrent = (): MeasureResult =>
  measure('fallback.current.tailPcm', () => {
    const track = createSttOnlineCloudTrack({
      maxSeconds: 60,
      format: AUDIO_FORMAT,
      source: 'system',
    });
    for (let index = 0; index < ITERATIONS; index += 1) {
      track.appendSegment(createChunk(index));
    }
    for (let index = 0; index < 2_000; index += 1) {
      track.getTailPcm(16_000 * 3);
    }
  });

const benchmarkFallbackLegacy = (): MeasureResult =>
  measure('fallback.legacy.snapshotDecode', () => {
    const track = createSttOnlineCloudTrack({
      maxSeconds: 60,
      format: AUDIO_FORMAT,
      source: 'system',
    });
    for (let index = 0; index < ITERATIONS; index += 1) {
      track.appendSegment(createChunk(index));
    }
    for (let index = 0; index < 2_000; index += 1) {
      const snapshot = track.getSnapshot();
      if (!snapshot) {
        continue;
      }
      const pcm = decodePcm16FromWav(snapshot.audio);
      pcm.subarray(Math.max(0, pcm.length - 16_000 * 3));
    }
  });

const results = [
  benchmarkCloudTrackLegacy(),
  benchmarkCloudTrackCurrent(),
  benchmarkFallbackLegacy(),
  benchmarkFallbackCurrent(),
];

for (const result of results) {
  console.log(
    JSON.stringify({
      ...result,
      cpuToWallRatio: Number((result.cpuMs / result.elapsedMs).toFixed(3)),
    })
  );
}
