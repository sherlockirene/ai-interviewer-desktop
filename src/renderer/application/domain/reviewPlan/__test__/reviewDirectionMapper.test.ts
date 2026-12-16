// 整轮复盘到轻量复习方向的确定性映射测试。
import { describe, expect, it } from 'vitest';
import { candidateSessionReviewReadyFixture } from 'renderer/videoStories/interview/journey-v1/candidateSessionReviewReadyFixtures';
import { mapSessionReviewToDirectionProposals } from '../reviewDirectionMapper';

describe('mapSessionReviewToDirectionProposals', () => {
  it('只保留有效真实卡片引用并从相关卡低分维度生成标签', () => {
    const proposals = mapSessionReviewToDirectionProposals({
      sessionId: 'session-1',
      reviewFingerprint: 'fingerprint-1',
      review: candidateSessionReviewReadyFixture,
      createdAt: 100,
      createId: index => `direction-${index}`,
    });

    expect(proposals.length).toBeGreaterThan(0);
    expect(proposals[0]).toMatchObject({
      id: 'direction-1',
      source: { kind: 'session_review', sessionId: 'session-1' },
      status: 'available',
      inputFingerprint: 'fingerprint-1',
    });
    expect(proposals[0]?.relatedCardIds.length).toBeGreaterThan(0);
    expect(proposals[0]?.suggestion.focusDimensions.length).toBeGreaterThan(0);
    expect(
      proposals.every(proposal =>
        proposal.relatedCardIds.every(cardId =>
          candidateSessionReviewReadyFixture.report.aggregate.includedCardIds.includes(
            cardId
          )
        )
      )
    ).toBe(true);
  });

  it('支持按当前界面语言生成复习重点维度名称', () => {
    const proposals = mapSessionReviewToDirectionProposals({
      sessionId: 'session-1',
      reviewFingerprint: 'fingerprint-1',
      review: candidateSessionReviewReadyFixture,
      createdAt: 100,
      createId: index => `direction-${index}`,
      dimensionLabels: {
        relevance: 'Relevance',
        reliability: 'Reliability',
        coverage: 'Coverage',
        substantiation: 'Substantiation',
        clarity: 'Clarity',
      },
    });

    expect(proposals.length).toBeGreaterThan(0);
    expect(
      proposals.flatMap(proposal => proposal.suggestion.focusDimensions)
    ).toEqual(expect.arrayContaining([expect.any(String)]));
    expect(
      proposals.flatMap(proposal => proposal.suggestion.focusDimensions).join(' ')
    ).not.toMatch(/[\u3400-\u9fff]/);
  });
});
