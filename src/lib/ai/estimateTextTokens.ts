// Canonical text-to-token estimation using js-tiktoken with cl100k_base encoding.
// This is the single source of truth for text token counting across the project.
// cl100k_base is the closest approximation to DashScope/Qwen's tokenizer.
import { getEncoding } from 'js-tiktoken';

let encoding: ReturnType<typeof getEncoding> | undefined;

function getEncodingInstance(): ReturnType<typeof getEncoding> {
  if (!encoding) {
    encoding = getEncoding('cl100k_base');
  }
  return encoding;
}

/**
 * Estimates the number of tokens for a given text using cl100k_base encoding.
 * Returns at least 1 for non-empty text, 0 for empty text.
 */
export function estimateTextTokens(text: string): number {
  if (!text) return 0;
  return Math.max(1, getEncodingInstance().encode(text).length);
}
