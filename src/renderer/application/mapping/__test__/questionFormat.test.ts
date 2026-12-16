// Tests for question formatting behavior and edge cases.
import { describe, expect, it } from 'vitest';
import { formatQuestion } from '../questionFormat';

describe('formatQuestion', () => {
  it('returns empty for whitespace-only input', () => {
    expect(formatQuestion('   ', 'basic')).toBe('');
  });

  it('normalizes commas and whitespace', () => {
    expect(formatQuestion('hello,,   world', 'basic')).toBe('hello, world');
  });

  it('dedupes adjacent segments and picks the longer prefix', () => {
    expect(formatQuestion('hello, hello, hello world', 'basic')).toBe(
      'hello world'
    );
  });

  it('merges short alphanumeric segments', () => {
    expect(formatQuestion('API, v2', 'basic')).toBe('API v2');
  });

  it('accepts fullwidth commas via escape sequences', () => {
    const input = 'alpha\uFF0C beta\uFF0C gamma';
    expect(formatQuestion(input, 'basic')).toBe('alpha, beta, gamma');
  });
});
