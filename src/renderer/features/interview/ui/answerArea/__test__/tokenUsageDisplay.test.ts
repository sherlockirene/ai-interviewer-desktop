// Tests for token usage display utilities
import { describe, it, expect } from 'vitest';
import { detectUsageDisplayMode } from 'renderer/shared/ui/StatusBar/tokenUsageDisplay';

describe('detectUsageDisplayMode', () => {
  it('should return simple for basic usage', () => {
    const usage = { input: 100, output: 50 };
    expect(detectUsageDisplayMode(usage)).toBe('simple');
  });

  it('should return multimodal for imageInputTokens', () => {
    const usage = { input: 100, output: 50, imageInputTokens: 50 };
    expect(detectUsageDisplayMode(usage)).toBe('multimodal');
  });

  it('should return multimodal for audioInputTokens', () => {
    const usage = { input: 100, output: 50, audioInputTokens: 50 };
    expect(detectUsageDisplayMode(usage)).toBe('multimodal');
  });

  it('should return multimodal for textInputTokens', () => {
    const usage = { input: 100, output: 50, textInputTokens: 50 };
    expect(detectUsageDisplayMode(usage)).toBe('multimodal');
  });

  it('should return multimodal for videoInputTokens', () => {
    const usage = { input: 100, output: 50, videoInputTokens: 50 };
    expect(detectUsageDisplayMode(usage)).toBe('multimodal');
  });

  it('should return multimodal for cachedInputTokens', () => {
    const usage = { input: 100, output: 50, cachedInputTokens: 50 };
    expect(detectUsageDisplayMode(usage)).toBe('multimodal');
  });

  it('should return multimodal when multiple token types are present', () => {
    const usage = {
      input: 200,
      output: 50,
      textInputTokens: 100,
      imageInputTokens: 100,
    };
    expect(detectUsageDisplayMode(usage)).toBe('multimodal');
  });

  it('should return simple when token values are zero', () => {
    const usage = { input: 100, output: 50, textInputTokens: 0 };
    expect(detectUsageDisplayMode(usage)).toBe('multimodal');
  });

  it('should return simple when all multimodal fields are undefined', () => {
    const usage = {
      input: 100,
      output: 50,
      textInputTokens: undefined,
      imageInputTokens: undefined,
    };
    expect(detectUsageDisplayMode(usage)).toBe('simple');
  });
});
