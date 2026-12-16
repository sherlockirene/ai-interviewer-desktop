// src/lib/ai/stream/__test__/streamThrottleStore.test.ts
import { describe, it, expect, beforeEach } from 'vitest';
import {
  getStreamThrottleSettings,
  setStreamThrottleSettings,
  resetStreamThrottleSettings,
} from '../streamThrottleStore';
import {
  DEFAULT_STREAM_THROTTLE_SETTINGS,
  type StreamThrottleSettings,
} from '../streamThrottleConfig';

describe('streamThrottleStore', () => {
  beforeEach(() => {
    resetStreamThrottleSettings();
  });

  it('returns default settings initially', () => {
    const settings = getStreamThrottleSettings();
    expect(settings).toEqual(DEFAULT_STREAM_THROTTLE_SETTINGS);
  });

  it('saves and retrieves custom settings', () => {
    const customSettings: StreamThrottleSettings = {
      enabled: false,
      contentBaseInterval: 50,
      reasoningBaseInterval: 80,
    };

    setStreamThrottleSettings(customSettings);
    const retrieved = getStreamThrottleSettings();

    expect(retrieved).toEqual(customSettings);
  });

  it('returns a copy of settings, not reference', () => {
    const settings = getStreamThrottleSettings();
    settings.enabled = false;

    const retrieved = getStreamThrottleSettings();
    expect(retrieved.enabled).toBe(true);
  });
});
