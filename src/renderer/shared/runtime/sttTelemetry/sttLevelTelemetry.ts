export const STT_LEVEL_QUANTIZE_STEP = 100;
export const SPEECH_ACTIVE_FALLBACK_LEVEL_THRESHOLD = 0.15;

export const quantizeSttLevel = (value: number): number =>
  Math.round(Math.max(0, Math.min(1, value)) * STT_LEVEL_QUANTIZE_STEP) /
  STT_LEVEL_QUANTIZE_STEP;

/** 将 Electron 本地录音 PCM16 采样归一化为稳定的 0–1 电平。 */
export const toLocalAudioLevel = (
  /** 单声道或交错声道 PCM16 采样。 */ samples: Int16Array
): number => {
  if (samples.length === 0) return 0;
  let sumSquares = 0;
  for (const sample of samples) {
    const normalizedSample = sample / 32768;
    sumSquares += normalizedSample * normalizedSample;
  }
  return quantizeSttLevel(Math.sqrt(sumSquares / samples.length) * 2.5);
};

export const resolveSpeechActive = (input: {
  speechActive?: boolean;
  level: number;
}): boolean => {
  if (typeof input.speechActive === 'boolean') {
    return input.speechActive;
  }
  return input.level >= SPEECH_ACTIVE_FALLBACK_LEVEL_THRESHOLD;
};

export const buildSttLevelSignature = (input: {
  level: number;
  speechActive: boolean;
  bufferedSeconds?: number;
  cloudBufferedSeconds?: number;
  stableBufferedSeconds?: number;
  cloudTrackVersion?: number;
  waveformBins?: number[];
  refineState?: 'idle' | 'running' | 'patched' | 'degraded';
  refinePatch?: {
    kind: 'drop' | 'tighten' | 'unchanged';
    startMs: number;
    endMs: number;
    seq?: number;
  };
}): string => {
  const waveformSignature = Array.isArray(input.waveformBins)
    ? input.waveformBins
        .map(item => Math.round(Math.max(0, Math.min(1, item)) * 100) / 100)
        .join(',')
    : 'none';
  const refineSignature = input.refinePatch
    ? `${input.refineState ?? 'idle'}:${input.refinePatch.kind}:${input.refinePatch.startMs}:${input.refinePatch.endMs}${typeof input.refinePatch.seq === 'number' ? `:${input.refinePatch.seq}` : ''}`
    : `${input.refineState ?? 'idle'}:none`;
  if (
    typeof input.bufferedSeconds === 'number' &&
    typeof input.cloudBufferedSeconds === 'number' &&
    typeof input.stableBufferedSeconds === 'number'
  ) {
    return `${input.level}|${input.bufferedSeconds}|${input.cloudBufferedSeconds}|${input.stableBufferedSeconds}|${typeof input.cloudTrackVersion === 'number' ? input.cloudTrackVersion : 0}|${waveformSignature}|${input.speechActive ? 1 : 0}|${refineSignature}`;
  }
  if (
    typeof input.bufferedSeconds === 'number' &&
    typeof input.cloudBufferedSeconds === 'number'
  ) {
    return `${input.level}|${input.bufferedSeconds}|${input.cloudBufferedSeconds}|${typeof input.cloudTrackVersion === 'number' ? input.cloudTrackVersion : 0}|${waveformSignature}|${input.speechActive ? 1 : 0}|${refineSignature}`;
  }
  if (typeof input.bufferedSeconds === 'number') {
    return `${input.level}|${input.bufferedSeconds}|${waveformSignature}|${input.speechActive ? 1 : 0}|${refineSignature}`;
  }
  return `${input.level}|${waveformSignature}|${input.speechActive ? 1 : 0}|${refineSignature}`;
};
