import { describe, expect, it } from 'vitest';

import {
  formatAnswerText,
  hasMeaningfulAnswer,
  normalizePartialAnswer,
  resolveAnswerStatusFromStreamPhase,
} from '../answerSemantics';

describe('answerSemantics', () => {
  it('detects meaningful answer content across all answer fields', () => {
    expect(
      hasMeaningfulAnswer({
        summary: '',
        keyPoints: [],
        explanation: '',
        reasoning: '',
      })
    ).toBe(false);
    expect(
      hasMeaningfulAnswer({
        summary: 'summary',
        keyPoints: [],
        explanation: '',
      })
    ).toBe(true);
    expect(
      hasMeaningfulAnswer({
        summary: '',
        keyPoints: [' point '],
        explanation: '',
      })
    ).toBe(true);
    expect(
      hasMeaningfulAnswer({
        summary: '',
        keyPoints: [],
        explanation: 'explanation',
      })
    ).toBe(true);
    expect(
      hasMeaningfulAnswer({
        summary: '',
        keyPoints: [],
        explanation: '',
        reasoning: 'reasoning',
      })
    ).toBe(true);
  });

  it('normalizes partial answer text and removes empty key points', () => {
    expect(
      normalizePartialAnswer({
        summary: ' summary ',
        keyPoints: [' a ', ' ', '', '\n', 'b'],
        explanation: ' explanation ',
        reasoning: ' reasoning ',
      })
    ).toEqual({
      summary: 'summary',
      keyPoints: ['a', 'b'],
      explanation: 'explanation',
      reasoning: 'reasoning',
    });
  });

  it('maps stream phase into stable answer status', () => {
    expect(resolveAnswerStatusFromStreamPhase(undefined)).toBeUndefined();
    expect(resolveAnswerStatusFromStreamPhase('streaming')).toBeUndefined();
    expect(resolveAnswerStatusFromStreamPhase('fallback_batch')).toBeUndefined();
    expect(resolveAnswerStatusFromStreamPhase('cancelled_partial')).toBe(
      'partial'
    );
  });

  it('formats answer text from summary, key points, and explanation', () => {
    expect(
      formatAnswerText({
        summary: 'Summary',
        keyPoints: ['Point 1', ' ', 'Point 2'],
        explanation: 'Explanation',
        reasoning: 'Reasoning only',
      })
    ).toBe('Summary\nPoint 1\nPoint 2\nExplanation');
  });

  it('formats answer text safely when explanation is missing at runtime', () => {
    expect(
      formatAnswerText({
        summary: 'Summary',
        keyPoints: ['Point 1'],
        explanation: undefined as unknown as string,
      })
    ).toBe('Summary\nPoint 1');
  });
});
