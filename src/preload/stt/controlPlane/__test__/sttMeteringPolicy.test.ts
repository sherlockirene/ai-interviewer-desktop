import { describe, expect, it } from 'vitest';

import {
  resolveSttFinalUsage,
  resolveSttReserveUsage,
} from '../sttMeteringPolicy';

describe('sttMeteringPolicy', () => {
  it('uses call=1 for onesentence reserve and final usage', () => {
    expect(
      resolveSttReserveUsage({
        operation: 'onesentence',
        estimatedUsageSeconds: 27,
      })
    ).toEqual({ unit: 'call', quantity: 1 });
    expect(
      resolveSttFinalUsage({
        operation: 'onesentence',
        actualUsageSeconds: 31,
        estimatedUsageSeconds: 27,
      })
    ).toEqual({ unit: 'call', quantity: 1 });
  });

  it('uses second mode for long_session reserve and final usage', () => {
    expect(
      resolveSttReserveUsage({
        operation: 'long_session',
        estimatedUsageSeconds: 12.8,
      })
    ).toEqual({ unit: 'second', quantity: 12 });
    expect(
      resolveSttFinalUsage({
        operation: 'long_session',
        actualUsageSeconds: 9.6,
        estimatedUsageSeconds: 12,
      })
    ).toEqual({ unit: 'second', quantity: 9 });
  });

  it('falls back to minimum second quantity 1 for long_session', () => {
    expect(resolveSttReserveUsage({ operation: 'long_session' })).toEqual({
      unit: 'second',
      quantity: 1,
    });
    expect(resolveSttFinalUsage({ operation: 'long_session' })).toEqual({
      unit: 'second',
      quantity: 1,
    });
  });
});

