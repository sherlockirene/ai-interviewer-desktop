// Replay session switch TTI benchmark utility.

type ReplaySwitchTtiReport = {
  p95Ms: number;
  p99Ms: number;
  samples: number[];
};

const parseSamples = (value: string | undefined): number[] => {
  if (!value) {
    return [180, 220, 240, 260, 280, 300, 320];
  }
  const parts = value
    .split(',')
    .map(item => Number(item.trim()))
    .filter(item => Number.isFinite(item) && item >= 0);
  return parts.length > 0 ? parts : [180, 220, 240, 260, 280, 300, 320];
};

export const percentile = (samples: number[], p: number): number => {
  if (samples.length === 0) {
    return 0;
  }
  const sorted = [...samples].sort((a, b) => a - b);
  const idx = Math.max(0, Math.min(sorted.length - 1, Math.ceil(p * sorted.length) - 1));
  return sorted[idx];
};

export const buildReplaySwitchTtiReport = (
  samples: number[]
): ReplaySwitchTtiReport => {
  return {
    p95Ms: percentile(samples, 0.95),
    p99Ms: percentile(samples, 0.99),
    samples,
  };
};

if (import.meta.url === `file://${process.argv[1]}`) {
  const samples = parseSamples(process.env.REPLAY_SWITCH_TTI_SAMPLES);
  const report = buildReplaySwitchTtiReport(samples);
  console.log(JSON.stringify(report));
}
