// src/lib/ai/stream/__test__/streamThrottleConfig.test.ts
import { describe, it, expect } from 'vitest';
import {
  DEFAULT_STREAM_THROTTLE_SETTINGS,
  STREAM_THROTTLE_BOUNDS,
} from '../streamThrottleConfig';

describe('streamThrottleConfig', () => {
  it('has correct default values', () => {
    expect(DEFAULT_STREAM_THROTTLE_SETTINGS.enabled).toBe(true);
    expect(DEFAULT_STREAM_THROTTLE_SETTINGS.contentBaseInterval).toBe(30);
    expect(DEFAULT_STREAM_THROTTLE_SETTINGS.reasoningBaseInterval).toBe(50);
  });

  it('has correct bounds', () => {
    expect(STREAM_THROTTLE_BOUNDS.MIN_INTERVAL).toBe(30);
    expect(STREAM_THROTTLE_BOUNDS.MAX_INTERVAL).toBe(100);
    expect(STREAM_THROTTLE_BOUNDS.LARGE_CHUNK_THRESHOLD).toBe(10240);
  });
});
