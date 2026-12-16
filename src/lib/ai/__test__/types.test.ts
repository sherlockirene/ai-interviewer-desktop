// Tests for core AI types
import { describe, it, expect } from 'vitest';
import type { AiUsage, AiTokenTelemetry } from '../types';

describe('AiUsage type', () => {
  it('accepts modal-specific token fields', () => {
    const usage: AiUsage = {
      unit: 'token',
      quantity: 1801,
      inputQuantity: 1234,
      outputQuantity: 567,
      textInputTokens: 434,
      imageInputTokens: 800,
      audioInputTokens: undefined,
      videoInputTokens: undefined,
      cachedInputTokens: undefined,
      rawUsagePayload: { input_tokens: 1234, image_tokens: 800 },
    };

    expect(usage.unit).toBe('token');
    expect(usage.quantity).toBe(1801);
    expect(usage.textInputTokens).toBe(434);
    expect(usage.imageInputTokens).toBe(800);
  });

  it('maintains backward compatibility without new fields', () => {
    const usage: AiUsage = {
      unit: 'token',
      quantity: 100,
    };

    expect(usage.quantity).toBe(100);
    expect(usage.textInputTokens).toBeUndefined();
  });
});

describe('AiTokenTelemetry type', () => {
  it('accepts modal-specific actual token fields', () => {
    const telemetry: AiTokenTelemetry = {
      estimatedInputTokens: 1000,
      estimatedOutputTokens: 500,
      actualInputTokens: 1234,
      actualOutputTokens: 567,
      actualTextInputTokens: 434,
      actualImageInputTokens: 800,
      actualAudioInputTokens: undefined,
      actualVideoInputTokens: undefined,
      actualCachedInputTokens: undefined,
      rawUsagePayload: { input_tokens: 1234, image_tokens: 800 },
      source: 'provider_usage',
    };

    expect(telemetry.actualTextInputTokens).toBe(434);
    expect(telemetry.actualImageInputTokens).toBe(800);
  });
});
