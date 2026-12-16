import { describe, expect, it, vi } from 'vitest';
import { InterviewReplayService } from '../core/facade/InterviewReplayService';
import type { InterviewReplayFacade } from 'renderer/facade/domain/InterviewReplayFacade';

const createReplayFacadeMock = (): InterviewReplayFacade => ({
  listSessions: vi.fn().mockResolvedValue([]),
  countSessions: vi.fn().mockResolvedValue(0),
  getSession: vi.fn().mockResolvedValue(null),
  upsertSession: vi.fn(),
  updateSession: vi.fn(),
  deleteSession: vi.fn(),
  listCardsLite: vi.fn().mockResolvedValue([]),
  listFullCardsForExport: vi.fn().mockResolvedValue([]),
  getCardDetail: vi.fn(),
  upsertCard: vi.fn(),
  updateCard: vi.fn(),
  deleteCard: vi.fn(),
  countCards: vi.fn().mockResolvedValue(0),
});

describe('InterviewReplayService capture draft candidate answer', () => {
  it('persists candidate answer source as capture_draft', async () => {
    const facade = createReplayFacadeMock();
    vi.mocked(facade.updateCard).mockResolvedValue({
      cardId: 'card-1',
      interviewId: 'session-1',
      questionText: 'Q',
      createdAt: 1,
      metadata: {
        candidateAnswerText: '候选人回答',
        candidateAnswerSource: 'capture_draft',
      },
    });
    const service = new InterviewReplayService({ facade });

    await service.updateCandidateAnswer(
      'session-1',
      'card-1',
      '候选人回答',
      'capture_draft'
    );

    expect(facade.updateCard).toHaveBeenCalledWith(
      'session-1',
      'card-1',
      expect.objectContaining({
        metadata: expect.objectContaining({
          candidateAnswerText: '候选人回答',
          candidateAnswerSource: 'capture_draft',
          candidateAnswerUpdatedAt: expect.any(Number),
        }),
      })
    );
  });

  it('keeps manual as default candidate answer source', async () => {
    const facade = createReplayFacadeMock();
    vi.mocked(facade.updateCard).mockResolvedValue({
      cardId: 'card-1',
      interviewId: 'session-1',
      questionText: 'Q',
      createdAt: 1,
      metadata: {},
    });
    const service = new InterviewReplayService({ facade });

    await service.updateCandidateAnswer('session-1', 'card-1', '手动回答');

    expect(facade.updateCard).toHaveBeenCalledWith(
      'session-1',
      'card-1',
      expect.objectContaining({
        metadata: expect.objectContaining({
          candidateAnswerSource: 'manual',
        }),
      })
    );
  });
});
