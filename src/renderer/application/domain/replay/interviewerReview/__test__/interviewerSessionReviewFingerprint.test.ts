import { describe, expect, it } from 'vitest';
import { buildReviewScoreProfile } from '../../scoring';
import { resolveCandidateAssessmentInputHash } from '../CandidateAssessmentUseCase';
import { resolveInterviewerSessionReviewInputHash } from '../interviewerSessionReviewFingerprint';

const dimensions = {
  relevance: { score: 80, evidence: '切题。' },
  reliability: { score: 75, evidence: '事实可核对。' },
  coverage: { score: 70, evidence: '覆盖主要流程。' },
  substantiation: { score: 65, evidence: '有部分依据。' },
  clarity: { score: 85, evidence: '表达清晰。' },
} as const;

describe('resolveInterviewerSessionReviewInputHash', () => {
  it('客户端评分档案变化时整轮输入指纹随之变化', async () => {
    const session = { id: 'session-1', metadata: {} };
    const card = {
      cardId: 'card-1',
      questionText: '请说明一次方案取舍。',
      summary: '摘要',
      keyPoints: ['要点'],
      explanation: '解释',
      metadata: { candidateAnswerText: '候选人回答' },
    };
    const inputHash = await resolveCandidateAssessmentInputHash(card, session);
    const scoreProfile = buildReviewScoreProfile(dimensions);
    if (!scoreProfile) throw new Error('test_score_profile_missing');
    const result = {
      dimensions,
      correctness: 'good' as const,
      summary: '主要方向成立。',
      strengths: [],
      weaknesses: [],
      gapAnalysis: '',
      followUpAdvice: [],
      capabilityScores: [],
      riskFlags: [],
      suggestedDecision: 'follow_up' as const,
    };
    const withProfile = (/** 当前客户端评分档案。 */ profile: typeof scoreProfile) => ({
      ...card,
      metadata: {
        ...card.metadata,
        interviewerAssessment: {
          version: 2 as const,
          status: 'ready' as const,
          inputHash,
          result,
          scoreProfile: profile,
          updatedAt: 1,
        },
      },
    });

    const before = await resolveInterviewerSessionReviewInputHash({
      session,
      cards: [withProfile(scoreProfile)],
    });
    const after = await resolveInterviewerSessionReviewInputHash({
      session,
      cards: [
        withProfile({
          ...scoreProfile,
          totalScore: scoreProfile.totalScore + 1,
        }),
      ],
    });

    expect(after).not.toBe(before);
  });
});
