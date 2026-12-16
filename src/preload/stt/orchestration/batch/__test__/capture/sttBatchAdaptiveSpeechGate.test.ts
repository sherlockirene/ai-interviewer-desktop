import { describe, expect, it } from 'vitest';
import { createAdaptiveSpeechGate } from '../../capture/runtimeConfig';

describe('adaptiveSpeechGate', () => {
  it('suppresses steady background noise above fixed threshold', () => {
    const gate = createAdaptiveSpeechGate();
    const results = Array.from({ length: 16 }, () => gate.process(0.08));
    expect(results.every(value => value === false)).toBe(true);
  });

  it('detects a clear speech burst after noisy background', () => {
    const gate = createAdaptiveSpeechGate();
    for (let i = 0; i < 12; i += 1) {
      gate.process(0.08);
    }
    const speech = gate.process(0.28);
    expect(speech).toBe(true);
  });
});
