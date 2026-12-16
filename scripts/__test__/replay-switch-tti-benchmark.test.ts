import { describe, expect, it } from 'vitest';

import {
  buildReplaySwitchTtiReport,
  percentile,
} from '../replay-switch-tti-benchmark';

describe('replay-switch-tti-benchmark', () => {
  it('calculates percentiles deterministically', () => {
    const values = [100, 200, 300, 400, 500];

    expect(percentile(values, 0.95)).toBe(500);
    expect(percentile(values, 0.99)).toBe(500);
    expect(percentile(values, 0.5)).toBe(300);
  });

  it('builds report with p95/p99 and original samples', () => {
    const values = [180, 200, 220, 240, 260, 280, 300];
    const report = buildReplaySwitchTtiReport(values);

    expect(report).toEqual({
      p95Ms: 300,
      p99Ms: 300,
      samples: values,
    });
  });
});
