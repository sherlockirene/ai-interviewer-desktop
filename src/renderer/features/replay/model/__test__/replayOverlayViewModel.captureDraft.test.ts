import { describe, expect, it } from 'vitest';
import { buildReplayOverlayViewState } from '../replayOverlayViewModel';

const createReplayViewState = () => ({
  status: 'ready' as const,
  sessions: [],
  selectedSessionId: 'session-1',
  selectedSession: null,
  cards: [],
  cardsStatus: 'ready' as const,
  cardsTotalCount: 0,
  cardsHasMore: false,
  sessionsTotalCount: 0,
  sessionsHasMore: false,
  sessionQuery: '',
  cardQuery: '',
});

describe('buildReplayOverlayViewState capture draft', () => {
  it('maps interview mode and capture draft into interview view state', () => {
    const draft = {
      id: 'draft-1',
      kind: 'candidate_answer' as const,
      text: '候选人回答',
      source: 'stt' as const,
      audioParty: 'remote' as const,
      semanticRole: 'candidate_answer_source' as const,
      createdAt: 1,
      updatedAt: 1,
    };

    const next = buildReplayOverlayViewState({
      replayViewState: createReplayViewState(),
      activeCardId: 'card-1',
      pendingQuestion: undefined,
      captureDraft: draft,
      interviewMode: 'interviewer',
      aiState: { status: 'idle' },
      errorStatus: null,
    });

    expect(next.interviewMode).toBe('interviewer');
    expect(next.captureDraft).toBe(draft);
  });
});
