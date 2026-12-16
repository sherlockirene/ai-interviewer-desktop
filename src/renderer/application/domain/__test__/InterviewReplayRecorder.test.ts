// Unit tests for InterviewReplayRecorder behavior.
import { describe, expect, it, vi } from 'vitest';

import { InterviewReplayRecorder } from '../replay/core/write/InterviewReplayRecorder';

describe('InterviewReplayRecorder', () => {
  it('creates a session and writes cards', async () => {
    const facade = {
      listSessions: vi.fn(),
      getSession: vi.fn(),
      upsertSession: vi.fn().mockResolvedValue(undefined),
      updateSession: vi.fn(),
      deleteSession: vi.fn(),
      deleteCard: vi.fn(),
      listCardsLite: vi.fn(),
      listFullCardsForExport: vi.fn(),
      upsertCard: vi.fn().mockResolvedValue(undefined),
      updateCard: vi.fn(),
      countCards: vi.fn(),
      countSessions: vi.fn(),
    };
    const recorder = new InterviewReplayRecorder({
      facade,
      now: () => 1000,
    });

    await recorder.recordCard({
      cardId: 'card-1',
      questionText: 'Question',
      createdAt: 900,
      answer: {
        summary: 'Summary',
        keyPoints: ['Point'],
        explanation: 'Explain',
      },
    });

    expect(facade.upsertSession).toHaveBeenCalled();
    expect(facade.upsertCard).toHaveBeenCalledWith(
      expect.objectContaining({
        cardId: 'card-1',
        questionText: 'Question',
        summary: 'Summary',
      })
    );
  });
});
