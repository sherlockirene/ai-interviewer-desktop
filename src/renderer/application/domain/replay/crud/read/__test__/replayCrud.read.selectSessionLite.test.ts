import { describe, expect, it, vi } from 'vitest';

import type { Logger } from 'lib/logger/Logger';
import type { InterviewReplayFacade } from 'renderer/facade/domain/InterviewReplayFacade';
import { createReplayStateStore } from '../../../core/read/interviewReplayState';
import { selectSession } from '../replayCrud.read';

const createLogger = (): Logger => ({
  debug: vi.fn(),
  info: vi.fn(),
  warn: vi.fn(),
  error: vi.fn(),
});

const createFacade = (): InterviewReplayFacade => ({
  listSessions: vi.fn().mockResolvedValue([]),
  getSession: vi.fn().mockResolvedValue({
    id: 'session-1',
    title: 'Interview',
    description: '',
    interviewer: '',
    startedAt: 10,
    endedAt: null,
    tags: [],
    metadata: {},
  }),
  upsertSession: vi.fn(),
  updateSession: vi.fn(),
  deleteSession: vi.fn().mockResolvedValue(false),
  deleteCard: vi.fn().mockResolvedValue(false),
  listFullCardsForExport: vi.fn().mockResolvedValue([]),
  listCardsLite: vi.fn().mockResolvedValue([
    {
      cardId: 'card-2',
      interviewId: 'session-1',
      questionText: 'Q2',
      createdAt: 2,
      answerStatus: 'partial',
    },
    {
      cardId: 'card-1',
      interviewId: 'session-1',
      questionText: 'Q1',
      createdAt: 1,
      answerStatus: 'done',
      inputImages: ['app://screenshots/session-1/shot-1.png'],
    },
  ]),
  getCardDetail: vi.fn().mockResolvedValue({
    cardId: 'card-2',
    interviewId: 'session-1',
    summary: 'summary',
    metadata: { answerStatus: 'partial' },
  }),
  upsertCard: vi.fn(),
  updateCard: vi.fn(),
  countCards: vi.fn().mockResolvedValue(2),
  countSessions: vi.fn().mockResolvedValue(0),
});

describe('selectSession with lite/detail path', () => {
  it('切换会话后忽略旧会话尚未返回的轻量列表', async () => {
    const state = createReplayStateStore();
    const facade = createFacade();
    const session = await facade.getSession('session-1');
    let finish!: (value: typeof session) => void;
    vi.mocked(facade.getSession).mockImplementation(id => id === 'session-1'
      ? new Promise(resolve => { finish = resolve; })
      : Promise.resolve({ ...session!, id }));
    vi.mocked(facade.listCardsLite).mockResolvedValue([]);
    const first = selectSession({ facade, state, logger: createLogger(), sessionId: 'session-1' });
    await selectSession({ facade, state, logger: createLogger(), sessionId: 'session-2' });
    finish(session);
    await first;
    expect(state.getViewState().selectedSession?.id).toBe('session-2');
    expect(facade.getCardDetail).not.toHaveBeenCalled();
  });

  it('loads lite cards first and resolves active card detail', async () => {
    const state = createReplayStateStore();
    const facade = createFacade();

    await selectSession({
      facade,
      logger: createLogger(),
      state,
      sessionId: 'session-1',
    });

    expect(facade.listCardsLite).toHaveBeenCalledWith('session-1', {
      limit: 50,
      offset: 0,
      query: '',
    });
    expect(facade.countCards).toHaveBeenCalledWith('session-1');
    expect(facade.listFullCardsForExport).not.toHaveBeenCalled();
    expect(facade.getCardDetail).toHaveBeenCalledWith('session-1', 'card-2');

    const viewState = state.getViewState();
    expect(viewState.cardsStatus).toBe('ready');
    expect(viewState.activeCardDetailStatus).toBe('ready');
    expect(viewState.cards).toHaveLength(2);
    expect(viewState.cardsTotalCount).toBe(2);
    expect(viewState.cardsHasMore).toBe(false);
    expect(viewState.cards[0].metadata).toMatchObject({
      answerStatus: 'done',
    });
    expect(viewState.cards[0].inputImages).toEqual([
      'app://screenshots/session-1/shot-1.png',
    ]);
    expect(viewState.cards[1].metadata).toMatchObject({
      answerStatus: 'partial',
    });
  });

  it('重新加载同一会话时保留仍在运行的卡片任务状态', async () => {
    const state = createReplayStateStore();
    const facade = createFacade();
    state.setViewState({
      selectedSessionId: 'session-1',
      cards: [
        {
          cardId: 'card-2',
          interviewId: 'session-1',
          questionText: 'Q2',
          createdAt: 2,
          metadata: {
            review: {
              status: 'generating',
              inputHash: 'pending:card-2',
            },
          },
        },
      ],
    });

    await selectSession({
      facade,
      logger: createLogger(),
      state,
      sessionId: 'session-1',
    });

    expect(state.getViewState().cards[1].metadata?.review).toMatchObject({
      status: 'generating',
      inputHash: 'pending:card-2',
    });
  });
});
