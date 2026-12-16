// 整轮复盘进入计划创建前的草稿领域测试。
import { describe, expect, it } from 'vitest';
import { candidateSessionReviewReadyFixture } from 'renderer/videoStories/interview/journey-v1/candidateSessionReviewReadyFixtures';
import {
  createSessionReviewPlanDraft,
  setReviewPlanDraftCardSelected,
  validateReviewPlanCreationDraft,
} from '../reviewPlanCreationDraft';

describe('reviewPlanCreationDraft', () => {
  it('无 AI 方向时只使用本轮有效卡片并确定性预选优先卡', () => {
    const review = structuredClone(candidateSessionReviewReadyFixture);
    review.studyPlan.phases = [];

    const draft = createSessionReviewPlanDraft({
      sessionId: 'session-1',
      reviewFingerprint: 'fingerprint-1',
      review,
    });

    expect(draft.source).toEqual({
      kind: 'manual_session',
      sessionId: 'session-1',
      reviewFingerprint: 'fingerprint-1',
    });
    expect(draft.candidateCards.map(card => card.cardId)).toEqual(
      review.report.cards
        .filter(card => card.included)
        .map(card => card.cardId)
    );
    expect(draft.selectedCardIds.length).toBeGreaterThan(0);
    expect(
      draft.selectedCardIds.every(cardId =>
        review.report.aggregate.includedCardIds.includes(cardId)
      )
    ).toBe(true);
  });

  it('AI 方向入口只预选方向内仍然有效的真实卡片', () => {
    const review = structuredClone(candidateSessionReviewReadyFixture);
    const validCardId = review.report.aggregate.includedCardIds[0] ?? '';

    const draft = createSessionReviewPlanDraft({
      sessionId: 'session-1',
      reviewFingerprint: 'fingerprint-1',
      review,
      direction: {
        proposalId: 'direction-1',
        title: '补齐证据链',
        reason: '多题缺少事实依据',
        expectedOutcome: '回答能够给出可核对证据',
        focusDimensions: ['说服力'],
        priority: 'high',
        relatedCardIds: [validCardId, 'invalid-card'],
      },
    });

    expect(draft.source.kind).toBe('ai_direction');
    expect(draft.selectedCardIds).toEqual([validCardId]);
  });

  it('增减卡片保持去重并在清空后阻止确认', () => {
    const draft = createSessionReviewPlanDraft({
      sessionId: 'session-1',
      reviewFingerprint: 'fingerprint-1',
      review: candidateSessionReviewReadyFixture,
    });
    let changed = draft;
    for (const cardId of draft.selectedCardIds) {
      changed = setReviewPlanDraftCardSelected(changed, cardId, false);
    }

    const firstCandidateId = changed.candidateCards[0]?.cardId ?? '';
    changed = setReviewPlanDraftCardSelected(changed, firstCandidateId, true);
    changed = setReviewPlanDraftCardSelected(changed, firstCandidateId, true);

    expect(changed.selectedCardIds).toEqual([firstCandidateId]);
    expect(validateReviewPlanCreationDraft(changed)).toEqual({
      canSubmit: true,
    });

    const empty = setReviewPlanDraftCardSelected(
      changed,
      firstCandidateId,
      false
    );
    expect(validateReviewPlanCreationDraft(empty)).toEqual({
      canSubmit: false,
      reason: 'no_selected_cards',
    });
  });
});
