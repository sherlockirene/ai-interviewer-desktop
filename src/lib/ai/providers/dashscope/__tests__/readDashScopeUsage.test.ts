// Tests for DashScope usage response parser
import { describe, expect, it } from 'vitest';
import { mapDashScopeUsage } from '../readDashScopeUsage';
import type { DashScopeUsage } from '../types';

describe('mapDashScopeUsage', () => {
  it('should parse basic usage without image_tokens', () => {
    const dashScopeUsage: DashScopeUsage = {
      input_tokens: 100,
      output_tokens: 50,
      total_tokens: 150,
    };

    const result = mapDashScopeUsage(dashScopeUsage);

    expect(result.unit).toBe('token');
    expect(result.quantity).toBe(150);
    expect(result.inputQuantity).toBe(100);
    expect(result.outputQuantity).toBe(50);
    expect(result.textInputTokens).toBe(100);
    expect(result.imageInputTokens).toBeUndefined();
    expect(result.rawUsagePayload).toEqual(dashScopeUsage);
  });

  it('should parse multimodal usage with image_tokens', () => {
    const dashScopeUsage: DashScopeUsage = {
      input_tokens: 1000,
      output_tokens: 500,
      total_tokens: 1500,
      image_tokens: 800,
    };

    const result = mapDashScopeUsage(dashScopeUsage);

    expect(result.unit).toBe('token');
    expect(result.quantity).toBe(1500);
    expect(result.inputQuantity).toBe(1000);
    expect(result.outputQuantity).toBe(500);
    expect(result.textInputTokens).toBe(200); // 1000 - 800
    expect(result.imageInputTokens).toBe(800);
    expect(result.rawUsagePayload).toEqual(dashScopeUsage);
  });

  it('should handle image_tokens > input_tokens defensively', () => {
    const dashScopeUsage: DashScopeUsage = {
      input_tokens: 500,
      output_tokens: 200,
      total_tokens: 700,
      image_tokens: 800, // Malformed: greater than input_tokens
    };

    const result = mapDashScopeUsage(dashScopeUsage);

    expect(result.textInputTokens).toBe(0); // Defensive: max(0, 500 - 800)
    expect(result.imageInputTokens).toBe(800);
  });

  it('should handle zero tokens', () => {
    const dashScopeUsage: DashScopeUsage = {
      input_tokens: 0,
      output_tokens: 0,
      total_tokens: 0,
    };

    const result = mapDashScopeUsage(dashScopeUsage);

    expect(result.quantity).toBe(0);
    expect(result.inputQuantity).toBe(0);
    expect(result.outputQuantity).toBe(0);
    expect(result.textInputTokens).toBe(0);
  });

  it('should handle negative values defensively', () => {
    const dashScopeUsage: DashScopeUsage = {
      input_tokens: -10,
      output_tokens: -5,
      total_tokens: -15,
    };

    const result = mapDashScopeUsage(dashScopeUsage);

    expect(result.inputQuantity).toBe(0); // max(0, -10)
    expect(result.outputQuantity).toBe(0); // max(0, -5)
    expect(result.quantity).toBe(0); // max(0, -15)
    expect(result.textInputTokens).toBe(0);
  });

  it('should handle only image_tokens without input_tokens', () => {
    const dashScopeUsage = {
      image_tokens: 500,
      output_tokens: 200,
      total_tokens: 700,
      // input_tokens missing
    } as DashScopeUsage;

    const result = mapDashScopeUsage(dashScopeUsage);

    expect(result.inputQuantity).toBe(0); // Defaults to 0
    expect(result.textInputTokens).toBe(0);
    expect(result.imageInputTokens).toBe(500);
  });

  it('should include rawUsagePayload', () => {
    const dashScopeUsage: DashScopeUsage = {
      input_tokens: 100,
      output_tokens: 50,
      total_tokens: 150,
    };

    const result = mapDashScopeUsage(dashScopeUsage);

    expect(result.rawUsagePayload).toEqual(dashScopeUsage);
  });
});
