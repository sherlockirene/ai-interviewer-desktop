import { describe, expect, it } from 'vitest';

import { isInterviewModeLocked } from '../interviewModeLock';

describe('isInterviewModeLocked', () => {
  it.each([
    { status: 'listening', operation: 'idle' },
    { status: 'idle', operation: 'starting' },
    { status: 'listening', operation: 'stopping' },
  ] as const)('locks mode for $status/$operation', stt => {
    expect(isInterviewModeLocked(stt)).toBe(true);
  });

  it('unlocks mode after STT is fully idle', () => {
    expect(isInterviewModeLocked({ status: 'idle' })).toBe(false);
  });
});
