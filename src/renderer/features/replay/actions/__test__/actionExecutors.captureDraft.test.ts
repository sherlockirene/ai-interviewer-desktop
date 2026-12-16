import { describe, expect, it, vi } from 'vitest';
import { executeReplaySubmitCaptureDraft } from '../actionExecutors';

const createQuestionDraft = () => ({
  id: 'draft-q',
  kind: 'question' as const,
  text: '解释 useMemo',
  source: 'stt' as const,
  audioParty: 'remote' as const,
  semanticRole: 'question_source' as const,
  createdAt: 1,
  updatedAt: 1,
});

const createAnswerDraft = () => ({
  id: 'draft-a',
  kind: 'candidate_answer' as const,
  text: '我会缓存昂贵计算结果',
  source: 'stt' as const,
  audioParty: 'remote' as const,
  semanticRole: 'candidate_answer_source' as const,
  createdAt: 2,
  updatedAt: 2,
});

describe('executeReplaySubmitCaptureDraft', () => {
  it('creates a question card for interviewee question drafts', async () => {
    const replayService = {
      createCard: vi.fn().mockResolvedValue({ cardId: 'card-new' }),
      updateCandidateAnswer: vi.fn(),
    };
    const setActiveCardId = vi.fn();
    const setCaptureDraft = vi.fn();

    const result = await executeReplaySubmitCaptureDraft({
      mode: 'interviewee',
      replayService: replayService as never,
      sessionId: 'session-1',
      activeCardId: null,
      draft: createQuestionDraft(),
      setActiveCardId,
      setCaptureDraft,
    });

    expect(replayService.createCard).toHaveBeenCalledWith(
      'session-1',
      '解释 useMemo'
    );
    expect(replayService.updateCandidateAnswer).not.toHaveBeenCalled();
    expect(setActiveCardId).toHaveBeenCalledWith('card-new');
    expect(setCaptureDraft).toHaveBeenCalledWith(undefined);
    expect(result).toEqual({
      kind: 'question_created',
      cardId: 'card-new',
    });
  });

  it('writes candidate answer to active card for interviewer answer drafts', async () => {
    const replayService = {
      createCard: vi.fn(),
      updateCandidateAnswer: vi.fn().mockResolvedValue(undefined),
    };
    const setCaptureDraft = vi.fn();

    const result = await executeReplaySubmitCaptureDraft({
      mode: 'interviewer',
      replayService: replayService as never,
      sessionId: 'session-1',
      activeCardId: 'card-1',
      draft: createAnswerDraft(),
      setActiveCardId: vi.fn(),
      setCaptureDraft,
    });

    expect(replayService.updateCandidateAnswer).toHaveBeenCalledWith(
      'session-1',
      'card-1',
      '我会缓存昂贵计算结果',
      'capture_draft'
    );
    expect(replayService.createCard).not.toHaveBeenCalled();
    expect(setCaptureDraft).toHaveBeenCalledWith(undefined);
    expect(result).toEqual({
      kind: 'candidate_answer_saved',
      cardId: 'card-1',
    });
  });

  it('keeps interviewer answer draft when there is no active card', async () => {
    const replayService = {
      createCard: vi.fn(),
      updateCandidateAnswer: vi.fn(),
    };
    const draft = createAnswerDraft();

    const result = await executeReplaySubmitCaptureDraft({
      mode: 'interviewer',
      replayService: replayService as never,
      sessionId: 'session-1',
      activeCardId: null,
      draft,
      setActiveCardId: vi.fn(),
      setCaptureDraft: vi.fn(),
    });

    expect(replayService.updateCandidateAnswer).not.toHaveBeenCalled();
    expect(replayService.createCard).not.toHaveBeenCalled();
    expect(result).toEqual({
      kind: 'missing_active_card',
      draft,
    });
  });

  it('uses the current active card instead of binding the draft to an earlier card', async () => {
    const replayService = {
      createCard: vi.fn(),
      updateCandidateAnswer: vi.fn(),
    };
    const setCaptureDraft = vi.fn();
    const draft = createAnswerDraft();

    const result = await executeReplaySubmitCaptureDraft({
      mode: 'interviewer',
      replayService: replayService as never,
      sessionId: 'session-1',
      activeCardId: 'card-2',
      draft,
      setActiveCardId: vi.fn(),
      setCaptureDraft,
    });

    expect(replayService.updateCandidateAnswer).toHaveBeenCalledWith(
      'session-1',
      'card-2',
      '我会缓存昂贵计算结果',
      'capture_draft'
    );
    expect(setCaptureDraft).toHaveBeenCalledWith(undefined);
    expect(result).toEqual({
      kind: 'candidate_answer_saved',
      cardId: 'card-2',
    });
  });
});
