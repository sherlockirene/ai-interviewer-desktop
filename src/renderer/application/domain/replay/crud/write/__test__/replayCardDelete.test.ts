import { describe, expect, it, vi } from 'vitest';
import type { Logger } from 'lib/logger/Logger';
import type { InterviewReplayFacade } from
  'renderer/facade/domain/InterviewReplayFacade';

import { createReplayStateStore } from '../../../core/read/interviewReplayState';
import { deleteReplayCard } from '../replayCardDelete';

describe('replayCardDelete', () => {
  it('只移除目标会话的同名卡片并保留其他会话的详情', async () => {
    const state = createReplayStateStore();
    state.setViewState({
      cards: [
        {
          cardId: 'card-1',
          interviewId: 'session-1',
          questionText: '会话 1 的问题',
          createdAt: 1,
        },
        {
          cardId: 'card-1',
          interviewId: 'session-2',
          questionText: '会话 2 的问题',
          createdAt: 2,
        },
      ],
      cardsTotalCount: 2,
      activeCardDetail: {
        cardId: 'card-1',
        interviewId: 'session-1',
      },
    });

    await deleteReplayCard({
      facade: {
        deleteCard: vi.fn().mockResolvedValue(true),
      } as unknown as InterviewReplayFacade,
      logger: {
        debug: vi.fn(),
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
      } as unknown as Logger,
      state,
      interviewId: 'session-2',
      cardId: 'card-1',
    });

    expect(state.getViewState().cards).toEqual([
      expect.objectContaining({
        cardId: 'card-1',
        interviewId: 'session-1',
      }),
    ]);
    expect(state.getViewState().cardsTotalCount).toBe(1);
    expect(state.getViewState().activeCardDetail).toEqual({
      cardId: 'card-1',
      interviewId: 'session-1',
    });
  });
});
