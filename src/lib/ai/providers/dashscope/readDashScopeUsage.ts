// DashScope usage response parser
// Maps DashScope Native API usage to normalized AiUsage format

import type { AiUsage } from '../../types';

/**
 * Maps DashScope Native API usage response to normalized AiUsage.
 *
 * Key features:
 * - Extracts image_tokens (Native API only, not available in OpenAI-compatible mode)
 * - Calculates textInputTokens = input_tokens - image_tokens
 * - Defensive calculation: handles malformed responses (image_tokens > input_tokens)
 * - Preserves raw usage payload for debugging
 *
 * @param usage - Raw usage object from DashScope Native API response
 * @returns Normalized AiUsage with modal-specific token breakdown
 */
export const mapDashScopeUsage = (usage: unknown): AiUsage => {
  const u = usage as {
    input_tokens?: number;
    output_tokens?: number;
    total_tokens?: number;
    image_tokens?: number;
  };

  // Defensive extraction: ensure non-negative values
  const inputTokens = Math.max(0, u.input_tokens ?? 0);
  const outputTokens = Math.max(0, u.output_tokens ?? 0);
  const totalTokens = Math.max(0, u.total_tokens ?? 0);
  const imageTokens = u.image_tokens !== undefined ? Math.max(0, u.image_tokens) : undefined;

  // Calculate text tokens: total input minus image tokens
  // Defensive: if image_tokens > input_tokens, textInputTokens = 0
  const textInputTokens =
    imageTokens !== undefined && imageTokens > inputTokens
      ? 0
      : inputTokens - (imageTokens ?? 0);

  return {
    unit: 'token',
    quantity: totalTokens,
    inputQuantity: inputTokens,
    outputQuantity: outputTokens,
    // Modal-specific breakdown
    textInputTokens,
    imageInputTokens: imageTokens,
    // Reserved fields for future expansion
    audioInputTokens: undefined,
    videoInputTokens: undefined,
    cachedInputTokens: undefined,
    // Raw payload for debugging
    rawUsagePayload: usage,
  };
};
