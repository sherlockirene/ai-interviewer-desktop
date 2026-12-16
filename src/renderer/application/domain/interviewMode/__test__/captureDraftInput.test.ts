import { describe, expect, it } from 'vitest';
import { buildRemoteCaptureDraft } from '../captureDraftInput';

describe('buildRemoteCaptureDraft', () => {
  it('builds a question draft in interviewee mode', () => {
    const draft = buildRemoteCaptureDraft({
      mode: 'interviewee',
      text: 'Explain React memo.',
      now: 100,
      createId: () => 'draft-1',
    });

    expect(draft).toMatchObject({
      id: 'draft-1',
      kind: 'question',
      text: 'Explain React memo.',
      source: 'stt',
      audioParty: 'remote',
      semanticRole: 'question_source',
      createdAt: 100,
      updatedAt: 100,
    });
  });

  it('builds a candidate answer draft in interviewer mode', () => {
    const draft = buildRemoteCaptureDraft({
      mode: 'interviewer',
      text: 'I would use memoization for expensive computation.',
      now: 200,
      createId: () => 'draft-2',
    });

    expect(draft).toMatchObject({
      id: 'draft-2',
      kind: 'candidate_answer',
      text: 'I would use memoization for expensive computation.',
      semanticRole: 'candidate_answer_source',
    });
    expect(draft).not.toHaveProperty('targetCardId');
  });

  it('preserves user provenance after the pending text is edited', () => {
    const draft = buildRemoteCaptureDraft({
      mode: 'interviewer',
      text: '手工修订后的候选人回答',
      source: 'user',
      now: 300,
      createId: () => 'draft-user',
    });

    expect(draft?.source).toBe('user');
  });

  it('returns undefined for blank remote text', () => {
    expect(
      buildRemoteCaptureDraft({
        mode: 'interviewer',
        text: '   ',
        now: 1,
        createId: () => 'draft-empty',
      })
    ).toBeUndefined();
  });
});
