// Unit coverage for shared DashScope Native protocol helpers.
import { describe, expect, it } from 'vitest';

import * as dashScopeShared from '../dashScopeShared';
import { parseDashScopeSseLine } from '../dashScopeShared';

describe('parseDashScopeSseLine', () => {
  it('extracts content string from text-generation SSE', () => {
    const line =
      'data:{"output":{"choices":[{"message":{"content":"Hello","reasoning_content":"","role":"assistant"},"finish_reason":"null"}]},"usage":{"input_tokens":11,"output_tokens":3},"request_id":"xxx"}';

    const result = parseDashScopeSseLine(line, '');

    expect(result).not.toBeNull();
    expect(result?.chunkText).toBe('Hello');
    expect(result?.reasoning).toBe('');
  });

  it('extracts content[0].text and image_tokens from multimodal SSE', () => {
    const line =
      'data:{"output":{"choices":[{"message":{"content":[{"text":"Hello"}],"reasoning_content":"","role":"assistant"},"finish_reason":"null"}]},"usage":{"input_tokens":100,"output_tokens":50,"image_tokens":47},"request_id":"xxx"}';

    const result = parseDashScopeSseLine(line, '');

    expect(result).not.toBeNull();
    expect(result?.chunkText).toBe('Hello');
    expect(result?.usage?.inputQuantity).toBe(100);
    expect(result?.usage?.outputQuantity).toBe(50);
    expect(result?.usage?.imageInputTokens).toBe(47);
    expect(result?.usage?.textInputTokens).toBe(53);
  });

  it('returns reasoning-only deltas during thinking phases', () => {
    const line =
      'data:{"output":{"choices":[{"message":{"content":"","reasoning_content":"Let me think...","role":"assistant"},"finish_reason":"null"}]},"usage":{"input_tokens":11,"output_tokens":3},"request_id":"xxx"}';

    const result = parseDashScopeSseLine(line, '');

    expect(result).not.toBeNull();
    expect(result?.chunkText).toBeUndefined();
    expect(result?.reasoning).toBe('Let me think...');
  });

  it('returns reasoning-only deltas for empty multimodal content arrays', () => {
    const line =
      'data:{"output":{"choices":[{"message":{"content":[],"reasoning_content":"Thinking...","role":"assistant"},"finish_reason":"null"}]},"usage":{"input_tokens":11,"output_tokens":3},"request_id":"xxx"}';

    const result = parseDashScopeSseLine(line, '');

    expect(result).not.toBeNull();
    expect(result?.chunkText).toBeUndefined();
    expect(result?.reasoning).toBe('Thinking...');
  });

  it('returns incremental text when provider sends cumulative content', () => {
    const line =
      'data:{"output":{"choices":[{"message":{"content":"你好世界","reasoning_content":"","role":"assistant"},"finish_reason":"null"}]},"usage":{"input_tokens":11,"output_tokens":5},"request_id":"xxx"}';

    const result = parseDashScopeSseLine(line, '你好');

    expect(result?.chunkText).toBe('世界');
  });

  it('returns null for non-data lines and done markers', () => {
    expect(parseDashScopeSseLine('id:1', '')).toBeNull();
    expect(parseDashScopeSseLine('event:result', '')).toBeNull();
    expect(parseDashScopeSseLine(':HTTP_STATUS/200', '')).toBeNull();
    expect(parseDashScopeSseLine('', '')).toBeNull();
    expect(parseDashScopeSseLine('data:[DONE]', '')).toBeNull();
  });

  it('includes model field when present', () => {
    const line =
      'data:{"model":"qwen3.5-flash","output":{"choices":[{"message":{"content":"Hi","reasoning_content":"","role":"assistant"},"finish_reason":"null"}]},"usage":{"input_tokens":10,"output_tokens":5},"request_id":"xxx"}';

    const result = parseDashScopeSseLine(line, '');

    expect(result).not.toBeNull();
    expect(result?.model).toBe('qwen3.5-flash');
  });

  it('maps DashScope stop finish reason to completed state', () => {
    const line =
      'data:{"output":{"choices":[{"message":{"content":"done","reasoning_content":"","role":"assistant"},"finish_reason":"stop"}]},"request_id":"xxx"}';

    const result = parseDashScopeSseLine(line, '');

    expect(result?.completion).toEqual({
      state: 'completed',
      finishReason: 'stop',
    });
  });
});

describe('DashScope shared transport helpers', () => {
  it('does not expose a task-specific answer normalizer', () => {
    expect(dashScopeShared).not.toHaveProperty('normalizeDashScopeAnswer');
  });
});
