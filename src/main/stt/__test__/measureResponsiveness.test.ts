import { afterEach, describe, expect, it, vi } from 'vitest';
import { measureResponsiveness } from '../measureResponsiveness';

describe('native smoke responsiveness evidence', () => {
  afterEach(() => vi.useRealTimers());
  it('records heartbeat progress without recording model output', async () => {
    vi.useFakeTimers();
    const result = measureResponsiveness(() => new Promise<void>(resolve => setTimeout(resolve, 105)));
    await vi.advanceTimersByTimeAsync(105);
    expect(await result).toMatchObject({ elapsedMs: 105, ticks: 10, maxGapMs: 10 });
    expect(vi.getTimerCount()).toBe(0);
  });
  it('includes the final blocked interval and clears its timer on error', async () => {
    vi.useFakeTimers();
    const evidence = await measureResponsiveness(async () => { vi.setSystemTime(Date.now() + 2000); });
    expect(evidence).toMatchObject({ ticks: 0, maxGapMs: 2000 });
    await expect(measureResponsiveness(async () => { throw new Error('private'); })).rejects.toThrow('private');
    expect(vi.getTimerCount()).toBe(0);
  });
});
