// Shared sample/time conversion helpers for batch STT runtime.
export const toSampleIndexFromMs = (input: {
  ms: number;
  sampleRate: number;
  channels: number;
}): number => {
  if (!Number.isFinite(input.ms) || input.ms <= 0) {
    return 0;
  }
  const perSecond = input.sampleRate * Math.max(1, input.channels);
  return Math.max(0, Math.floor((input.ms / 1000) * perSecond));
};

export const toSampleCountFromSeconds = (input: {
  seconds: number;
  sampleRate: number;
  channels: number;
}): number => {
  const perSecond = input.sampleRate * Math.max(1, input.channels);
  if (!Number.isFinite(input.seconds) || input.seconds <= 0) {
    return 1;
  }
  return Math.max(1, Math.floor(input.seconds * perSecond));
};
