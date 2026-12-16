import { describe, expect, it } from 'vitest';
import {
  normalizeWaveformBins,
  resolvePendingMask,
  resolveStableMaskFromSeconds,
} from '../waveformSemantics';

describe('waveformSemantics', () => {
  it('normalizes waveform bins to fixed size and range', () => {
    const bins = normalizeWaveformBins([0.2, 2, -1]);
    expect(bins).toHaveLength(48);
    expect(bins[0]).toBe(0.2);
    expect(bins[1]).toBe(1);
    expect(bins[2]).toBe(0);
    expect(bins[10]).toBe(0);
  });

  it('resolves stable mask as left prefix by stable seconds', () => {
    const stable = resolveStableMaskFromSeconds({
      active: true,
      stableSec: 30,
      durationSec: 60,
    });
    expect(stable[0]).toBe(true);
    expect(stable[20]).toBe(true);
    expect(stable[30]).toBe(false);
  });

  it('resolves pending mask as cumulative minus stable', () => {
    const cumulative = normalizeWaveformBins(
      Array.from({ length: 48 }, (_, index) => (index < 20 ? 0.4 : 0))
    );
    const stable = resolveStableMaskFromSeconds({
      active: true,
      stableSec: 10,
      durationSec: 60,
    });
    const pending = resolvePendingMask({
      cumulative,
      stableMask: stable,
    });
    expect(pending[0]).toBe(false);
    expect(pending[8]).toBe(true);
    expect(pending[30]).toBe(false);
  });
});
