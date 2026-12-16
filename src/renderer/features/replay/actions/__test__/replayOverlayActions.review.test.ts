import { describe, expect, it, vi } from 'vitest';

import { handleReplayOverlayAction } from '../replayOverlayActions';
import type { InterviewReplayViewState } from
  'renderer/application/types/InterviewReplayTypes';

const createViewState = (
  patch: Partial<InterviewReplayViewState> = {}
): InterviewReplayViewState => ({
  status: 'ready',
  sessions: [],
  selectedSessionId: 'session-1',
  selectedSession: null,
  cards: [],
  cardsTotalCount: 0,
  cardsHasMore: false,
  sessionsTotalCount: 0,
  sessionsHasMore: false,
  activeCardDetail: null,
  activeCardDetailStatus: 'idle',
  cardsStatus: 'ready',
  sessionQuery: '',
  cardQuery: '',
  reviewStatus: 'idle',
  ...patch,
});

describe('handleReplayOverlayAction review actions', () => {
  it('routes GENERATE_CARD_REVIEW to replay service', async () => {
    const replayService = {
      generateCardReview: vi.fn().mockResolvedValue(undefined),
    };

    await handleReplayOverlayAction({
      action: { type: 'GENERATE_CARD_REVIEW', cardId: 'card-1' },
      replayService,
      viewState: createViewState({ selectedSessionId: 'session-1' }),
      activeCardId: 'card-1',
      setActiveCardId: vi.fn(),
      setPendingQuestion: vi.fn(),
      clearSttAppendContext: vi.fn(),
      resetTaskStateForCard: vi.fn(),
      setErrorStatus: vi.fn(),
      setErrorStatusForCard: vi.fn(),
      pendingQuestion: undefined,
      interviewAnswerApplicationService: {} as never,
    } as never);

    expect(replayService.generateCardReview).toHaveBeenCalledWith(
      'session-1',
      'card-1',
      undefined
    );
  });

  it('routes GENERATE_CARD_REVIEW to interviewer assessment in interviewer mode', async () => {
    const replayService = {
      generateCardReview: vi.fn().mockResolvedValue(undefined),
      generateInterviewerAssessment: vi.fn().mockResolvedValue(undefined),
    };

    await handleReplayOverlayAction({
      action: { type: 'GENERATE_CARD_REVIEW', cardId: 'card-1' },
      replayService,
      viewState: createViewState({ selectedSessionId: 'session-1' }),
      activeCardId: 'card-1',
      setActiveCardId: vi.fn(),
      setPendingQuestion: vi.fn(),
      clearSttAppendContext: vi.fn(),
      resetTaskStateForCard: vi.fn(),
      setErrorStatus: vi.fn(),
      setErrorStatusForCard: vi.fn(),
      pendingQuestion: undefined,
      interviewMode: 'interviewer',
      interviewAnswerApplicationService: {} as never,
    } as never);

    expect(replayService.generateInterviewerAssessment).toHaveBeenCalledWith(
      'session-1',
      'card-1'
    );
    expect(replayService.generateCardReview).not.toHaveBeenCalled();
  });

  it('routes forced GENERATE_CARD_REVIEW to replay service', async () => {
    const replayService = {
      generateCardReview: vi.fn().mockResolvedValue(undefined),
    };

    await handleReplayOverlayAction({
      action: { type: 'GENERATE_CARD_REVIEW', cardId: 'card-1', force: true },
      replayService,
      viewState: createViewState({ selectedSessionId: 'session-1' }),
      activeCardId: 'card-1',
      setActiveCardId: vi.fn(),
      setPendingQuestion: vi.fn(),
      clearSttAppendContext: vi.fn(),
      resetTaskStateForCard: vi.fn(),
      setErrorStatus: vi.fn(),
      setErrorStatusForCard: vi.fn(),
      pendingQuestion: undefined,
      interviewAnswerApplicationService: {} as never,
    } as never);

    expect(replayService.generateCardReview).toHaveBeenCalledWith(
      'session-1',
      'card-1',
      { force: true }
    );
  });

  it('routes card review cancellation with the current interview mode', async () => {
    const replayService = {
      cancelCardReviewGeneration: vi.fn(),
    };

    await handleReplayOverlayAction({
      action: { type: 'CANCEL_CARD_REVIEW', cardId: 'card-1' },
      replayService,
      viewState: createViewState({ selectedSessionId: 'session-1' }),
      activeCardId: 'card-1',
      setActiveCardId: vi.fn(),
      setPendingQuestion: vi.fn(),
      clearSttAppendContext: vi.fn(),
      resetTaskStateForCard: vi.fn(),
      setErrorStatus: vi.fn(),
      setErrorStatusForCard: vi.fn(),
      pendingQuestion: undefined,
      interviewMode: 'interviewer',
      interviewAnswerApplicationService: {} as never,
    } as never);

    expect(replayService.cancelCardReviewGeneration).toHaveBeenCalledWith(
      'card-1',
      'interviewer',
      'session-1'
    );
  });

  it('routes next-question regeneration cancellation to the active card', async () => {
    const replayService = {
      cancelNextQuestionDraftGeneration: vi.fn(),
    };

    await handleReplayOverlayAction({
      action: { type: 'CANCEL_NEXT_QUESTION_DRAFT_GENERATION' },
      replayService,
      viewState: createViewState({ selectedSessionId: 'session-1' }),
      activeCardId: 'card-1',
      setActiveCardId: vi.fn(),
      setPendingQuestion: vi.fn(),
      clearSttAppendContext: vi.fn(),
      resetTaskStateForCard: vi.fn(),
      setErrorStatus: vi.fn(),
      setErrorStatusForCard: vi.fn(),
      pendingQuestion: undefined,
      interviewMode: 'interviewer',
      interviewAnswerApplicationService: {} as never,
    } as never);

    expect(
      replayService.cancelNextQuestionDraftGeneration
    ).toHaveBeenCalledWith('card-1', 'session-1');
  });

  it('routes session review cancellation with the session captured by the action', async () => {
    const replayService = {
      cancelReviewGeneration: vi.fn(),
    };

    await handleReplayOverlayAction({
      action: { type: 'CANCEL_REVIEW_GENERATION' },
      replayService,
      viewState: createViewState({ selectedSessionId: 'session-1' }),
      activeCardId: 'card-1',
      setActiveCardId: vi.fn(),
      setPendingQuestion: vi.fn(),
      clearSttAppendContext: vi.fn(),
      resetTaskStateForCard: vi.fn(),
      setErrorStatus: vi.fn(),
      setErrorStatusForCard: vi.fn(),
      pendingQuestion: undefined,
      interviewAnswerApplicationService: {} as never,
    } as never);

    expect(replayService.cancelReviewGeneration).toHaveBeenCalledWith(
      'session-1',
      'interviewee'
    );
  });

  it('routes GENERATE_SESSION_REVIEW to interviewer session review in interviewer mode', async () => {
    const replayService = {
      generateSessionReview: vi.fn().mockResolvedValue(undefined),
      generateInterviewerSessionReview: vi.fn().mockResolvedValue(undefined),
    };

    await handleReplayOverlayAction({
      action: { type: 'GENERATE_SESSION_REVIEW' },
      replayService,
      viewState: createViewState({ selectedSessionId: 'session-1' }),
      activeCardId: 'card-1',
      setActiveCardId: vi.fn(),
      setPendingQuestion: vi.fn(),
      clearSttAppendContext: vi.fn(),
      resetTaskStateForCard: vi.fn(),
      setErrorStatus: vi.fn(),
      setErrorStatusForCard: vi.fn(),
      pendingQuestion: undefined,
      interviewMode: 'interviewer',
      interviewAnswerApplicationService: {} as never,
    } as never);

    expect(replayService.generateInterviewerSessionReview).toHaveBeenCalledWith(
      'session-1'
    );
    expect(replayService.generateSessionReview).not.toHaveBeenCalled();
  });

  it('routes CONFIRM_NEXT_QUESTION_DRAFT to replay service', async () => {
    const replayService = {
      confirmNextQuestionDraft: vi.fn().mockResolvedValue(undefined),
    };

    await handleReplayOverlayAction({
      action: { type: 'CONFIRM_NEXT_QUESTION_DRAFT' },
      replayService,
      viewState: createViewState({ selectedSessionId: 'session-1' }),
      activeCardId: 'card-1',
      setActiveCardId: vi.fn(),
      setPendingQuestion: vi.fn(),
      clearSttAppendContext: vi.fn(),
      resetTaskStateForCard: vi.fn(),
      setErrorStatus: vi.fn(),
      setErrorStatusForCard: vi.fn(),
      pendingQuestion: undefined,
      interviewAnswerApplicationService: {} as never,
    } as never);

    expect(replayService.confirmNextQuestionDraft).toHaveBeenCalledWith(
      'session-1',
      'card-1'
    );
  });
});
