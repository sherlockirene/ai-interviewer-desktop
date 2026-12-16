import { describe, expect, it, vi } from 'vitest';

import { buildRemoteCaptureDraft } from '../../../interviewMode/captureDraftInput';
import { CaptureDraftCoordinator } from '../CaptureDraftCoordinator';

const createCoordinator = () => {
  const createCard = vi.fn().mockResolvedValue({ cardId: 'card-new' });
  const updateCandidateAnswer = vi.fn().mockResolvedValue(undefined);
  return {
    coordinator: new CaptureDraftCoordinator({
      createCard,
      updateCandidateAnswer,
    }),
    createCard,
    updateCandidateAnswer,
  };
};

describe('CaptureDraftCoordinator', () => {
  it('submits interviewer pending text to the active card at submit time', async () => {
    const { coordinator, updateCandidateAnswer } = createCoordinator();
    const draft = buildRemoteCaptureDraft({
      mode: 'interviewer',
      text: '回答',
      now: 1,
      createId: () => 'draft-1',
    });

    const result = await coordinator.submit({
      mode: 'interviewer',
      sessionId: 'session-1',
      activeCardId: 'card-2',
      draft,
    });

    expect(updateCandidateAnswer).toHaveBeenCalledWith(
      'session-1',
      'card-2',
      '回答',
      'capture_draft'
    );
    expect(result).toEqual({
      kind: 'candidate_answer_saved',
      cardId: 'card-2',
    });
  });

  it('keeps the draft when interviewer mode has no active card', async () => {
    const { coordinator, createCard, updateCandidateAnswer } =
      createCoordinator();
    const draft = buildRemoteCaptureDraft({
      mode: 'interviewer',
      text: '回答',
      now: 1,
      createId: () => 'draft-1',
    });

    const result = await coordinator.submit({
      mode: 'interviewer',
      sessionId: 'session-1',
      activeCardId: null,
      draft,
    });

    expect(result).toEqual({ kind: 'missing_active_card', draft });
    expect(createCard).not.toHaveBeenCalled();
    expect(updateCandidateAnswer).not.toHaveBeenCalled();
  });
});
