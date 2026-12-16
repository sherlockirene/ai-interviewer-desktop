// src/lib/ai/stream/__test__/adaptiveThrottle.test.ts
import { readFileSync } from 'node:fs';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  createAdaptiveThrottle,
} from '../adaptiveThrottle';

describe('adaptiveThrottle', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  it('accumulates content and reasoning', () => {
    const throttle = createAdaptiveThrottle(30, 50);

    throttle.accumulate({ content: 'hello', reasoning: 'thinking' });
    const accumulated = throttle.getAccumulated();

    expect(accumulated.content).toBe('hello');
    expect(accumulated.reasoning).toBe('thinking');
  });

  it('returns immediate=true for large chunks', () => {
    const throttle = createAdaptiveThrottle(30, 50);
    const largeContent = 'x'.repeat(10241); // > 10KB

    const result = throttle.accumulate({ content: largeContent });

    expect(result.immediate).toBe(true);
  });

  it('throttles based on time interval', () => {
    const throttle = createAdaptiveThrottle(30, 50);

    // 第一次应该可以发送（lastEmitTime = 0）
    expect(throttle.checkEmit(100)).toBe(true);

    // 标记发送后
    throttle.markEmitted(100);

    // 29ms 后不应该发送
    expect(throttle.checkEmit(129)).toBe(false);

    // 30ms 后可以发送
    expect(throttle.checkEmit(130)).toBe(true);
  });

  it('adapts interval based on chunk density', () => {
    const throttle = createAdaptiveThrottle(30, 50);

    // 快速发送多个 chunk
    for (let i = 0; i < 5; i++) {
      throttle.accumulate({ content: 'x' });
    }

    // 密度高时，间隔应该延长（但不超过 100ms）
    const interval = throttle.calculateNextInterval(0);
    expect(interval).toBeGreaterThan(30);
    expect(interval).toBeLessThanOrEqual(100);
  });

  it('exposes the last emit time for the next scheduled delivery', () => {
    const throttle = createAdaptiveThrottle(30, 50);

    throttle.markEmitted(123);

    expect(throttle.getLastEmitTime()).toBe(123);
  });

  it('不保留旧 Provider 页面节流接口', () => {
    const source = readFileSync(new URL('../adaptiveThrottle.ts', import.meta.url), 'utf8');

    expect(source).not.toContain('pendingTimeout');
    expect(source).not.toContain('createNoOpThrottle');
  });
});
