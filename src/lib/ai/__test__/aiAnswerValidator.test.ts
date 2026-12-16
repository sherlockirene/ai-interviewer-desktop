import { describe, expect, it } from 'vitest';

import { validateStructuredAiAnswer } from '../aiAnswerValidator';
import type { AiAnswer } from '../types';

const buildAnswer = (overrides?: Partial<AiAnswer>): AiAnswer => ({
  summary: 'Valid summary',
  keyPoints: ['point-a', 'point-b'],
  explanation: 'Valid explanation',
  ...overrides,
});

describe('aiAnswerValidator', () => {
  it('returns valid structured answers unchanged', () => {
    const answer = buildAnswer();

    expect(validateStructuredAiAnswer(answer)).toBe(answer);
  });

  it('rejects missing answers', () => {
    expect(() => validateStructuredAiAnswer(undefined)).toThrow(
      'AI provider returned no answer.'
    );
  });

  it('attaches a stable application error to task-owned validation failures', () => {
    try {
      validateStructuredAiAnswer(undefined);
      throw new Error('expected validation to fail');
    } catch (error) {
      expect(error).toBeInstanceOf(Error);
      expect(error).toMatchObject({
        code: 'invalid_ai_result',
        reason: 'empty_response',
      });
    }
  });

  it('rejects empty summaries', () => {
    expect(() =>
      validateStructuredAiAnswer(buildAnswer({ summary: '   ' }))
    ).toThrow('AI provider returned empty summary.');
  });

  it('rejects empty key points', () => {
    expect(() =>
      validateStructuredAiAnswer(buildAnswer({ keyPoints: [] }))
    ).toThrow('AI provider returned empty key points.');
  });

  it('rejects blank key point entries', () => {
    expect(() =>
      validateStructuredAiAnswer(buildAnswer({ keyPoints: ['ok', '   '] }))
    ).toThrow('AI provider returned invalid key points.');
  });

  it('rejects empty explanations', () => {
    expect(() =>
      validateStructuredAiAnswer(buildAnswer({ explanation: '   ' }))
    ).toThrow('AI provider returned empty explanation.');
  });
});
