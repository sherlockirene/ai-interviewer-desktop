// Tests for shared AI token telemetry estimation and usage normalization.
import { describe, expect, it } from 'vitest';

import {
  createEstimatedAiTokenTelemetry,
  mergeAiUsageIntoTokenTelemetry,
} from '../aiTokenTelemetry';
import type { AiTokenTelemetry, AiUsage } from '../types';

describe('aiTokenTelemetry', () => {
  it('creates estimated telemetry from the rendered prompt and output estimate', () => {
    const telemetry = createEstimatedAiTokenTelemetry({
      renderedPrompt: 'You are a helpful assistant.\nQuestion:\nHello?',
      estimatedOutputTokens: 640,
    });

    expect(telemetry.estimatedInputTokens).toBeGreaterThan(1);
    expect(telemetry.estimatedOutputTokens).toBe(640);
    expect(telemetry.source).toBe('estimated');
  });

  it('merges split provider usage into telemetry', () => {
    const telemetry = mergeAiUsageIntoTokenTelemetry(
      {
        estimatedInputTokens: 24,
        estimatedOutputTokens: 48,
        source: 'estimated',
      },
      {
        unit: 'token',
        quantity: 70,
        inputQuantity: 30,
        outputQuantity: 40,
      }
    );

    expect(telemetry).toMatchObject({
      estimatedInputTokens: 24,
      estimatedOutputTokens: 48,
      actualInputTokens: 30,
      actualOutputTokens: 40,
      source: 'provider_usage',
    });
  });

  it('marks missing split usage as a fallback source', () => {
    const telemetry = mergeAiUsageIntoTokenTelemetry(
      {
        estimatedInputTokens: 24,
        estimatedOutputTokens: 48,
        source: 'estimated',
      },
      {
        unit: 'token',
        quantity: 70,
      }
    );

    expect(telemetry).toMatchObject({
      estimatedInputTokens: 24,
      estimatedOutputTokens: 48,
      source: 'fallback_total_only',
    });
    expect(telemetry.actualInputTokens).toBeUndefined();
    expect(telemetry.actualOutputTokens).toBeUndefined();
  });
});

describe('mergeAiUsageIntoTokenTelemetry with modal fields', () => {
  const baseTelemetry: AiTokenTelemetry = {
    estimatedInputTokens: 1000,
    estimatedOutputTokens: 500,
    source: 'estimated',
  };

  it('merges modal-specific token fields from AiUsage', () => {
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

    const result = mergeAiUsageIntoTokenTelemetry(baseTelemetry, usage);

    expect(result.actualTextInputTokens).toBe(434);
    expect(result.actualImageInputTokens).toBe(800);
    expect(result.actualAudioInputTokens).toBeUndefined();
    expect(result.rawUsagePayload).toEqual({ input_tokens: 1234, image_tokens: 800 });
    expect(result.source).toBe('provider_usage');
  });

  it('handles undefined usage gracefully', () => {
    const result = mergeAiUsageIntoTokenTelemetry(baseTelemetry, undefined);

    expect(result.actualTextInputTokens).toBeUndefined();
    expect(result.actualImageInputTokens).toBeUndefined();
    expect(result.rawUsagePayload).toBeUndefined();
    expect(result.source).toBe('estimated');
  });

  it('handles usage without modal fields (backward compatibility)', () => {
    const usage: AiUsage = {
      unit: 'token',
      quantity: 100,
      inputQuantity: 50,
      outputQuantity: 50,
    };

    const result = mergeAiUsageIntoTokenTelemetry(baseTelemetry, usage);

    expect(result.actualInputTokens).toBe(50);
    expect(result.actualOutputTokens).toBe(50);
    expect(result.actualTextInputTokens).toBeUndefined();
    expect(result.actualImageInputTokens).toBeUndefined();
    expect(result.rawUsagePayload).toBeUndefined();
  });

  it('propagates rawUsagePayload for debugging', () => {
    const rawPayload = { input_tokens: 1234, image_tokens: 800, custom_field: 'value' };
    const usage: AiUsage = {
      unit: 'token',
      quantity: 1801,
      inputQuantity: 1234,
      outputQuantity: 567,
      textInputTokens: 434,
      imageInputTokens: 800,
      rawUsagePayload: rawPayload,
    };

    const result = mergeAiUsageIntoTokenTelemetry(baseTelemetry, usage);

    expect(result.rawUsagePayload).toEqual(rawPayload);
  });
});
