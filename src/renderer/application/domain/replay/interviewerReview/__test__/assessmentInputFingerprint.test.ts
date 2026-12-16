import { describe, expect, it } from 'vitest';

import { resolveAssessmentInputHash } from '../assessmentInputFingerprint';

const baseInput = {
  questionText: '问题',
  referenceAnswer: {
    summary: '摘要',
    keyPoints: ['A'],
    explanation: '说明',
  },
  candidateAnswerText: '回答',
  interviewContext: '上下文',
};

describe('resolveAssessmentInputHash', () => {
  it.each([
    ['questionText', { questionText: '新问题' }],
    [
      'reference summary',
      { referenceAnswer: { ...baseInput.referenceAnswer, summary: '新摘要' } },
    ],
    [
      'reference key points',
      { referenceAnswer: { ...baseInput.referenceAnswer, keyPoints: ['B'] } },
    ],
    [
      'reference explanation',
      { referenceAnswer: { ...baseInput.referenceAnswer, explanation: '新说明' } },
    ],
    ['candidate answer', { candidateAnswerText: '新回答' }],
    ['interview context', { interviewContext: '新上下文' }],
  ])('changes when %s changes', async (_label, patch) => {
    expect(await resolveAssessmentInputHash(baseInput)).not.toBe(
      await resolveAssessmentInputHash({ ...baseInput, ...patch })
    );
  });

  it('normalizes surrounding whitespace for stable comparisons', async () => {
    expect(
      await resolveAssessmentInputHash({
        ...baseInput,
        questionText: '  问题  ',
        candidateAnswerText: ' 回答 ',
      })
    ).toBe(await resolveAssessmentInputHash(baseInput));
  });
});
