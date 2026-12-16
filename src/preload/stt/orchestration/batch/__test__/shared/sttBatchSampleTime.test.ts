import { describe, expect, it } from 'vitest';

import {
  toSampleIndexFromMs,
  toSampleCountFromSeconds,
} from '../../shared/sampleTime';

describe('sampleTime', () => {
  it('converts milliseconds to sample index with bounds', () => {
    expect(
      toSampleIndexFromMs({
        ms: 500,
        sampleRate: 16_000,
        channels: 1,
      })
    ).toBe(8000);
    expect(
      toSampleIndexFromMs({
        ms: -10,
        sampleRate: 16_000,
        channels: 1,
      })
    ).toBe(0);
  });

  it('converts seconds to sample count with floor and minimum 1', () => {
    expect(
      toSampleCountFromSeconds({
        seconds: 3,
        sampleRate: 16_000,
        channels: 1,
      })
    ).toBe(48_000);
    expect(
      toSampleCountFromSeconds({
        seconds: 0,
        sampleRate: 16_000,
        channels: 1,
      })
    ).toBe(1);
  });
});
