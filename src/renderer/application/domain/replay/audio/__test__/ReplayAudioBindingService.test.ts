import { describe, expect, it, vi } from 'vitest';

import { ReplayAudioBindingService } from '../ReplayAudioBindingService';

const segment = {
  segmentId: 'local-segment-1',
  durationSec: 12,
  effectiveSpeechSec: 8,
  storageRef: 'audio://local-segment-1',
  capturedAt: 100,
  captureConfig: { mode: 'device' },
};

const card = {
  cardId: 'card-1',
  interviewId: 'session-1',
  questionText: '问题',
  createdAt: 1,
  metadata: { existing: true },
};

const createService = () => {
  const session = {
    id: 'session-1',
    title: '测试面试',
    description: '',
    interviewer: '',
    startedAt: 1,
    endedAt: null,
    tags: [],
    metadata: {},
  };
  const updateCard = vi.fn().mockResolvedValue(undefined);
  const updateSession = vi.fn().mockResolvedValue(undefined);
  return {
    service: new ReplayAudioBindingService({
      getSession: () => session,
      getCard: (_sessionId, cardId) =>
        cardId === card.cardId ? card : undefined,
      updateCard,
      updateSession,
      now: () => 120,
      logger: {
        debug: vi.fn(),
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
      },
    }),
    updateCard,
    updateSession,
  };
};

describe('ReplayAudioBindingService', () => {
  it.each([
    ['interviewee', 'questionSource', 'question_source'],
    ['interviewer', 'candidateAnswerSource', 'candidate_answer_source'],
  ] as const)('binds %s remote audio to its semantic slot', async (
    mode,
    slot,
    semanticRole
  ) => {
    const { service, updateCard } = createService();

    const result = await service.bindCaptured({
      sessionId: 'session-1',
      activeCardId: 'card-1',
      mode,
      segment: {
        ...segment,
        segmentId: 'remote-segment-1',
        audioParty: 'remote',
      },
    });

    expect(result).toEqual({
      kind: 'bound',
      cardId: 'card-1',
      slot,
      semanticRole,
    });
    expect(updateCard).toHaveBeenCalledWith(
      'session-1',
      'card-1',
      expect.objectContaining({
        metadata: expect.objectContaining({
          audioBindings: expect.objectContaining({
            [slot]: [
              expect.objectContaining({
                segmentId: 'remote-segment-1',
                audioParty: 'remote',
              }),
            ],
          }),
        }),
      })
    );
  });

  it('preserves the remote party when binding falls back to unbound', async () => {
    const { service, updateSession } = createService();

    const result = await service.bindCaptured({
      sessionId: 'session-1',
      activeCardId: null,
      mode: 'interviewee',
      segment: {
        ...segment,
        segmentId: 'remote-segment-2',
        audioParty: 'remote',
      },
    });

    expect(result).toMatchObject({
      kind: 'unbound',
      reason: 'missing_active_card',
      semanticRole: 'question_source',
    });
    expect(updateSession).toHaveBeenCalledWith(
      'session-1',
      expect.objectContaining({
        metadata: expect.objectContaining({
          unboundAudioSegments: [
            expect.objectContaining({
              segmentId: 'remote-segment-2',
              audioParty: 'remote',
            }),
          ],
        }),
      })
    );
  });

  it.each([
    ['interviewee', 'candidateAnswerSource', 'candidate_answer_source'],
    ['interviewer', 'questionSource', 'question_source'],
  ] as const)('binds %s local audio to its semantic slot', async (
    mode,
    slot,
    semanticRole
  ) => {
    const { service, updateCard } = createService();

    const result = await service.bindLocal({
      sessionId: 'session-1',
      activeCardId: 'card-1',
      mode,
      segment,
    });

    expect(result).toEqual({
      kind: 'bound',
      cardId: 'card-1',
      slot,
      semanticRole,
    });
    expect(updateCard).toHaveBeenCalledWith(
      'session-1',
      'card-1',
      expect.objectContaining({
        metadata: expect.objectContaining({
          audioBindings: expect.objectContaining({
            [slot]: [expect.objectContaining({ segmentId: 'local-segment-1' })],
          }),
        }),
      })
    );
  });

  it('persists an unbound segment when no active card exists', async () => {
    const { service, updateCard, updateSession } = createService();

    const result = await service.bindLocal({
      sessionId: 'session-1',
      activeCardId: null,
      mode: 'interviewee',
      segment,
    });

    expect(result).toMatchObject({
      kind: 'unbound',
      reason: 'missing_active_card',
    });
    expect(updateCard).not.toHaveBeenCalled();
    expect(updateSession).toHaveBeenCalledWith(
      'session-1',
      expect.objectContaining({
        metadata: expect.objectContaining({
          unboundAudioSegments: [
            expect.objectContaining({ segmentId: 'local-segment-1' }),
          ],
        }),
      })
    );
  });

  it('falls back to a recoverable unbound segment when card persistence fails', async () => {
    const { service, updateCard, updateSession } = createService();
    updateCard.mockRejectedValueOnce(new Error('card persistence failed'));

    const result = await service.bindLocal({
      sessionId: 'session-1',
      activeCardId: 'card-1',
      mode: 'interviewee',
      segment,
    });

    expect(result).toEqual({
      kind: 'unbound',
      reason: 'binding_persistence_failed',
      semanticRole: 'candidate_answer_source',
    });
    expect(updateSession).toHaveBeenCalledWith(
      'session-1',
      expect.objectContaining({
        metadata: expect.objectContaining({
          unboundAudioSegments: [
            expect.objectContaining({
              segmentId: 'local-segment-1',
              reason: 'binding_persistence_failed',
            }),
          ],
        }),
      })
    );
  });

  it('拒绝把其他会话的同名卡片用于音频绑定', async () => {
    const { service, updateCard, updateSession } = createService();

    const result = await service.bindLocal({
      sessionId: 'session-2',
      activeCardId: 'card-1',
      mode: 'interviewee',
      segment: {
        ...segment,
        segmentId: 'cross-session-segment-1',
      },
    });

    expect(result).toEqual({
      kind: 'unbound',
      reason: 'missing_loaded_card',
      semanticRole: 'candidate_answer_source',
    });
    expect(updateCard).not.toHaveBeenCalled();
    expect(updateSession).toHaveBeenCalledWith(
      'session-2',
      expect.objectContaining({
        metadata: expect.objectContaining({
          unboundAudioSegments: [
            expect.objectContaining({
              segmentId: 'cross-session-segment-1',
            }),
          ],
        }),
      })
    );
  });
});
