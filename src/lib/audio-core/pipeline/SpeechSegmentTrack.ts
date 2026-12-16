// 在统一音频时间轴上维护可替换、可裁剪并可编码的 PCM 语音片段。

import { WavPcm16Encoder } from 'lib/audio-core/encoder/WavPcm16Encoder';
import type { AudioFormat } from 'shared/audio/types';
import type { SttAudioInput } from 'shared/stt/types';

/** 语音轨道中的不可变 PCM 片段。 */
type SpeechTrackSegment = {
  /** 当前片段的交错 PCM16 采样。 */
  samples: Int16Array;
};

/** 在轨道时间轴上执行 patch 的毫秒范围。 */
export type SpeechTrackRangeMs = {
  /** patch 起点，单位毫秒。 */
  startMs: number;
  /** patch 终点，单位毫秒。 */
  endMs: number;
};

/** 创建语音片段轨道所需的参数。 */
export type SpeechSegmentTrackOptions = {
  /** 轨道最多保留的秒数；只适用于允许滚动淘汰的在线 profile。 */
  maxSeconds: number;
  /** PCM 采集格式。 */
  format: AudioFormat;
  /** 音频来源。 */
  source: SttAudioInput['source'];
};

const concatPcm = (chunks: Int16Array[], total: number): Int16Array => {
  const merged = new Int16Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.length;
  }
  return merged;
};

const toSampleIndexFromMs = (input: {
  /** 毫秒时间点。 */
  ms: number;
  /** 每秒每声道采样数。 */
  sampleRate: number;
  /** 交错 PCM 声道数。 */
  channels: number;
}): number => {
  if (!Number.isFinite(input.ms) || input.ms <= 0) {
    return 0;
  }
  const samplesPerSecond = input.sampleRate * Math.max(1, input.channels);
  return Math.max(0, Math.floor((input.ms / 1_000) * samplesPerSecond));
};

const spliceSegmentsRange = (input: {
  /** 当前轨道片段。 */
  segments: SpeechTrackSegment[];
  /** PCM patch 起始采样索引。 */
  start: number;
  /** PCM patch 结束采样索引。 */
  end: number;
  /** 可选替换采样；省略时表示删除范围。 */
  replacement?: Int16Array;
}): { segments: SpeechTrackSegment[]; totalSamples: number } => {
  const nextSamples: Int16Array[] = [];
  let cursor = 0;
  let replacementInserted = false;
  for (const segment of input.segments) {
    const samples = segment.samples;
    if (samples.length <= 0) {
      continue;
    }
    const segmentStart = cursor;
    const segmentEnd = segmentStart + samples.length;
    if (segmentEnd <= input.start || segmentStart >= input.end) {
      nextSamples.push(samples);
      cursor = segmentEnd;
      continue;
    }
    const keepPrefixLength = Math.max(0, input.start - segmentStart);
    const keepSuffixLength = Math.max(0, segmentEnd - input.end);
    if (keepPrefixLength > 0) {
      nextSamples.push(samples.subarray(0, keepPrefixLength));
    }
    if (
      !replacementInserted &&
      input.replacement &&
      input.replacement.length > 0
    ) {
      nextSamples.push(input.replacement);
      replacementInserted = true;
    }
    if (keepSuffixLength > 0) {
      nextSamples.push(samples.subarray(samples.length - keepSuffixLength));
    }
    cursor = segmentEnd;
  }
  if (
    !replacementInserted &&
    input.replacement &&
    input.replacement.length > 0
  ) {
    nextSamples.push(input.replacement);
  }
  let totalSamples = 0;
  const segments = nextSamples
    .filter(samples => samples.length > 0)
    .map(samples => {
      totalSamples += samples.length;
      return { samples };
    });
  return { segments, totalSamples };
};

/**
 * 创建隔离的在线语音片段轨道。
 * @param options 在线窗口、PCM 格式与音频来源。
 */
export const createSpeechSegmentTrack = (
  options: SpeechSegmentTrackOptions
) => {
  const encoder = new WavPcm16Encoder();
  const { format, source } = options;
  const samplesPerSecond = format.sampleRate * Math.max(1, format.channels);
  const maxSamples =
    Number.isFinite(options.maxSeconds) && options.maxSeconds > 0
      ? Math.max(1, Math.floor(options.maxSeconds * samplesPerSecond))
      : 1;
  const segments: SpeechTrackSegment[] = [];
  let totalSamples = 0;
  let version = 0;

  const prune = () => {
    if (totalSamples <= maxSamples || segments.length === 0) {
      return;
    }
    let overflow = totalSamples - maxSamples;
    let removeCount = 0;
    while (removeCount < segments.length && overflow > 0) {
      const current = segments[removeCount]?.samples;
      if (!current || current.length > overflow) {
        break;
      }
      overflow -= current.length;
      removeCount += 1;
    }
    if (removeCount > 0) {
      segments.splice(0, removeCount);
    }
    if (overflow > 0 && segments.length > 0) {
      segments[0].samples = segments[0].samples.slice(overflow);
    }
    totalSamples = maxSamples;
  };

  const normalizeRange = (range: SpeechTrackRangeMs) => ({
    start: Math.min(
      totalSamples,
      Math.max(
        0,
        toSampleIndexFromMs({
          ms: range.startMs,
          sampleRate: format.sampleRate,
          channels: format.channels,
        })
      )
    ),
    end: Math.min(
      totalSamples,
      Math.max(
        0,
        toSampleIndexFromMs({
          ms: range.endMs,
          sampleRate: format.sampleRate,
          channels: format.channels,
        })
      )
    ),
  });

  return {
    appendSegment: (samples: Int16Array): void => {
      if (!samples.length) {
        return;
      }
      const copied = new Int16Array(samples);
      segments.push({ samples: copied });
      totalSamples += copied.length;
      prune();
      version += 1;
    },
    replaceRange: (
      input: SpeechTrackRangeMs & { samples: Int16Array }
    ): boolean => {
      if (totalSamples <= 0) {
        return false;
      }
      const { start, end } = normalizeRange(input);
      if (end <= start) {
        return false;
      }
      const next = spliceSegmentsRange({
        segments,
        start,
        end,
        replacement: new Int16Array(input.samples),
      });
      segments.length = 0;
      segments.push(...next.segments);
      totalSamples = next.totalSamples;
      prune();
      version += 1;
      return true;
    },
    dropRange: (input: SpeechTrackRangeMs): boolean => {
      const { start, end } = normalizeRange(input);
      if (end <= start) {
        return false;
      }
      const next = spliceSegmentsRange({ segments, start, end });
      segments.length = 0;
      segments.push(...next.segments);
      totalSamples = next.totalSamples;
      version += 1;
      return true;
    },
    getBufferedSeconds: (): number =>
      totalSamples <= 0 ? 0 : totalSamples / samplesPerSecond,
    getSnapshot: (): SttAudioInput | null => {
      if (totalSamples <= 0) {
        return null;
      }
      const pcm = concatPcm(
        segments.map(item => item.samples),
        totalSamples
      );
      const encoded = encoder.encode(pcm, format);
      return {
        audio: encoded.bytes,
        format,
        mimeType: 'audio/wav',
        source,
      };
    },
    getTailPcm: (sampleCount: number): Int16Array => {
      if (totalSamples <= 0 || Math.floor(sampleCount) <= 0) {
        return new Int16Array();
      }
      const targetSamples = Math.max(
        1,
        Math.min(totalSamples, Math.floor(sampleCount))
      );
      let remaining = targetSamples;
      const tail: Int16Array[] = [];
      for (let index = segments.length - 1; index >= 0; index -= 1) {
        if (remaining <= 0) {
          break;
        }
        const current = segments[index]?.samples;
        if (!current?.length) {
          continue;
        }
        if (current.length <= remaining) {
          tail.push(current);
          remaining -= current.length;
        } else {
          tail.push(current.subarray(current.length - remaining));
          remaining = 0;
        }
      }
      return concatPcm(tail.reverse(), targetSamples - remaining);
    },
    getStats: () => ({ segmentCount: segments.length, totalSamples, version }),
    reset: (): void => {
      if (totalSamples > 0) {
        version += 1;
      }
      segments.length = 0;
      totalSamples = 0;
    },
  };
};

export type SpeechSegmentTrack = ReturnType<typeof createSpeechSegmentTrack>;
