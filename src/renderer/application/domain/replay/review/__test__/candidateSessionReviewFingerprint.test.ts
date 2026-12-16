import { describe, expect, it } from 'vitest';

import { resolveCandidateSessionReviewInputHash } from '../candidateSessionReviewFingerprint';

const createCards = () => [
  {
    cardId: 'card-1',
    interviewId: 'session-1',
    questionText: '解释方案边界',
    createdAt: 1,
    metadata: {
      review: {
        version: 2,
        status: 'ready',
        inputHash: 'input-1',
        inputCompleteness: 'with_candidate_answer',
        intent: '考察边界',
        expectedCapabilities: [],
        reviewFocus: '补齐边界',
        priority: 'high',
        scoreProfile: { rubricVersion: 1, totalScore: 70 },
        dimensions: { reliability: { score: 70, evidence: '缺少失败条件' } },
        insightCompleteness: { completed: 10, expected: 26, ratio: 10 / 26 },
      },
    },
  },
];

describe('candidate session review fingerprint', () => {
  it('只要题目或有效单卡复盘发生变化就生成不同指纹', async () => {
    const cards = createCards();
    const initial = await resolveCandidateSessionReviewInputHash(cards);
    const same = await resolveCandidateSessionReviewInputHash(createCards());
    const changedQuestion = await resolveCandidateSessionReviewInputHash([
      { ...cards[0], questionText: '修改后的问题' },
    ]);
    const changedReview = await resolveCandidateSessionReviewInputHash([
      {
        ...cards[0],
        metadata: {
          review: {
            ...cards[0].metadata.review,
            scoreProfile: { rubricVersion: 1, totalScore: 80 },
          },
        },
      },
    ]);

    expect(same).toBe(initial);
    expect(changedQuestion).not.toBe(initial);
    expect(changedReview).not.toBe(initial);
  });
});
