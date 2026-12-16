// Unit tests for InterviewReplayService behavior.
import { describe, expect, it, vi } from 'vitest';

import { InterviewReplayService } from '../replay/core/facade/InterviewReplayService';
import { NotificationCenter } from
  '../notification/core/NotificationCenter';

const createFacade = () => ({
  listSessions: vi.fn(),
  getSession: vi.fn(),
  upsertSession: vi.fn(),
  updateSession: vi.fn(),
  deleteSession: vi.fn(),
  deleteCard: vi.fn(),
  listCardsLite: vi.fn(),
  listFullCardsForExport: vi.fn(),
  upsertCard: vi.fn(),
  updateCard: vi.fn(),
  countCards: vi.fn().mockResolvedValue(0),
  countSessions: vi.fn().mockResolvedValue(0),
});

describe('InterviewReplayService', () => {
  // Note: Some tests are temporarily skipped due to architecture migration.
  // They depend on the old replayAiService which has been deleted.
  // The functionality has been unified through InterviewAnswerApplicationService.
  // TODO: Rewrite these tests for the new unified architecture.

  it('loads sessions into view state', async () => {
    const facade = createFacade();
    facade.listSessions.mockResolvedValue([
      {
        id: 'session-1',
        title: 'Interview',
        description: '',
        interviewer: '',
        startedAt: 1,
        endedAt: null,
        tags: [],
        metadata: {},
      },
    ]);
    const service = new InterviewReplayService({ facade });

    await service.loadSessions();

    const state = service.getViewState();
    expect(state.sessions).toHaveLength(1);
    expect(state.status).toBe('ready');
  });

  it('selects a session and loads cards', async () => {
    const facade = createFacade();
    facade.getSession.mockResolvedValue({
      id: 'session-1',
      title: 'Interview',
      description: '',
      interviewer: '',
      startedAt: 1,
      endedAt: null,
      tags: [],
      metadata: {},
    });
    facade.listCardsLite.mockResolvedValue([
      {
        cardId: 'card-1',
        interviewId: 'session-1',
        questionText: 'Question',
        createdAt: 2,
      },
    ]);
    const service = new InterviewReplayService({ facade });

    await service.selectSession('session-1');

    const state = service.getViewState();
    expect(state.selectedSession?.id).toBe('session-1');
    expect(state.cards).toHaveLength(1);
    expect(state.cardsStatus).toBe('ready');
  });

  it('页面切换后仍能按请求会话读取 AI 结果所需卡片', async () => {
    const facade = createFacade();
    facade.listFullCardsForExport.mockResolvedValue([
      {
        cardId: 'card-1',
        interviewId: 'session-started',
        questionText: '请求启动时的问题',
        createdAt: 1,
      },
    ]);
    const service = new InterviewReplayService({ facade });
    (service as unknown as { viewState: unknown }).viewState = {
      ...service.getViewState(),
      selectedSessionId: 'session-current',
      cards: [
        {
          cardId: 'card-1',
          interviewId: 'session-current',
          questionText: '当前页面的问题',
          createdAt: 2,
        },
      ],
    };

    const card = await service.getCardSnapshot('session-started', 'card-1');

    expect(facade.listFullCardsForExport).toHaveBeenCalledWith(
      'session-started'
    );
    expect(card).toMatchObject({
      interviewId: 'session-started',
      questionText: '请求启动时的问题',
    });
  });

  it('取消候选人整轮复盘时不取消面试官评分', () => {
    const facade = createFacade();
    const service = new InterviewReplayService({ facade });
    const internals = service as unknown as {
      replayReviewCoordinator: { cancel: ReturnType<typeof vi.fn> };
      interviewerReviewCoordinator: { cancel: ReturnType<typeof vi.fn> };
    };
    vi.spyOn(internals.replayReviewCoordinator, 'cancel');
    vi.spyOn(internals.interviewerReviewCoordinator, 'cancel');

    service.cancelReviewGeneration('session-1', 'interviewee');

    expect(internals.replayReviewCoordinator.cancel).toHaveBeenCalledWith(
      'session-1'
    );
    expect(internals.interviewerReviewCoordinator.cancel).not.toHaveBeenCalled();
  });

  it('取消面试官整轮评分时不取消候选人复盘', () => {
    const facade = createFacade();
    const service = new InterviewReplayService({ facade });
    const internals = service as unknown as {
      replayReviewCoordinator: { cancel: ReturnType<typeof vi.fn> };
      interviewerReviewCoordinator: { cancel: ReturnType<typeof vi.fn> };
    };
    vi.spyOn(internals.replayReviewCoordinator, 'cancel');
    vi.spyOn(internals.interviewerReviewCoordinator, 'cancel');

    service.cancelReviewGeneration('session-1', 'interviewer');

    expect(internals.interviewerReviewCoordinator.cancel).toHaveBeenCalledWith(
      'session-1'
    );
    expect(internals.replayReviewCoordinator.cancel).not.toHaveBeenCalled();
  });

  it('updates session title in list and detail', async () => {
    const facade = createFacade();
    facade.updateSession.mockResolvedValue({
      id: 'session-1',
      title: 'Updated',
      description: '',
      interviewer: '',
      startedAt: 1,
      endedAt: null,
      tags: [],
      metadata: {},
    });
    const service = new InterviewReplayService({ facade });
    (service as unknown as { viewState: unknown }).viewState = {
      ...service.getViewState(),
      sessions: [
        {
          id: 'session-1',
          title: 'Interview',
          description: '',
          interviewer: '',
          startedAt: 1,
          endedAt: null,
          tags: [],
          metadata: {},
        },
      ],
      selectedSession: {
        id: 'session-1',
        title: 'Interview',
        description: '',
        interviewer: '',
        startedAt: 1,
        endedAt: null,
        tags: [],
        metadata: {},
      },
    };

    await service.updateSession('session-1', { title: 'Updated' });

    const state = service.getViewState();
    expect(state.selectedSession?.title).toBe('Updated');
    expect(state.sessions[0].title).toBe('Updated');
  });

  it('preserves the selected session when updating a different session', async () => {
    const facade = createFacade();
    facade.updateSession.mockResolvedValue({
      id: 'session-2',
      title: 'Updated other session',
      description: '',
      interviewer: '',
      startedAt: 2,
      endedAt: null,
      tags: [],
      metadata: {},
    });
    const service = new InterviewReplayService({ facade });
    (service as unknown as { viewState: unknown }).viewState = {
      ...service.getViewState(),
      selectedSessionId: 'session-1',
      sessions: [
        {
          id: 'session-1',
          title: 'Selected session',
          description: '',
          interviewer: '',
          startedAt: 1,
          endedAt: null,
          tags: [],
          metadata: {},
        },
        {
          id: 'session-2',
          title: 'Background session',
          description: '',
          interviewer: '',
          startedAt: 2,
          endedAt: null,
          tags: [],
          metadata: {},
        },
      ],
      selectedSession: {
        id: 'session-1',
        title: 'Selected session',
        description: '',
        interviewer: '',
        startedAt: 1,
        endedAt: null,
        tags: [],
        metadata: {},
      },
    };

    await service.updateSession('session-2', {
      title: 'Updated other session',
    });

    const state = service.getViewState();
    expect(state.selectedSessionId).toBe('session-1');
    expect(state.selectedSession?.id).toBe('session-1');
    expect(state.selectedSession?.title).toBe('Selected session');
    expect(
      state.sessions.find(session => session.id === 'session-2')?.title
    ).toBe('Updated other session');
  });

  it('rejects when session persistence returns null', async () => {
    const facade = createFacade();
    facade.updateSession.mockResolvedValue(null);
    const service = new InterviewReplayService({ facade });

    await expect(
      service.updateSession('session-1', { title: 'Updated' })
    ).rejects.toThrow('Failed to update interview session.');

    expect(service.getViewState().errorMessage).toBe(
      'Failed to update interview session.'
    );
  });

  it('rethrows session persistence errors after recording error state', async () => {
    const facade = createFacade();
    facade.updateSession.mockRejectedValue(new Error('db down'));
    const service = new InterviewReplayService({ facade });

    await expect(
      service.updateSession('session-1', { title: 'Updated' })
    ).rejects.toThrow('db down');

    expect(service.getViewState().errorMessage).toBe('db down');
  });

  it('updates card in state after persistence', async () => {
    const facade = createFacade();
    facade.updateCard.mockResolvedValue({
      cardId: 'card-1',
      interviewId: 'session-1',
      questionText: 'Updated question',
      createdAt: 2,
    });
    const service = new InterviewReplayService({ facade });
    (service as unknown as { viewState: unknown }).viewState = {
      ...service.getViewState(),
      selectedSessionId: 'session-1',
      cards: [
        {
          cardId: 'card-1',
          interviewId: 'session-1',
          questionText: 'Question',
          createdAt: 2,
        },
      ],
    };

    await service.updateCard('session-1', 'card-1', {
      questionText: 'Updated question',
    });

    const state = service.getViewState();
    expect(state.cards[0].questionText).toBe('Updated question');
  });

  it('creates a session and selects it', async () => {
    const facade = createFacade();
    let createdSessionId: string | null = null;
    facade.upsertSession.mockImplementation(async input => {
      createdSessionId = input.id;
      return {
        id: input.id,
        title: input.title,
        description: input.description ?? '',
        interviewer: input.interviewer ?? '',
        startedAt: input.startedAt,
        endedAt: input.endedAt ?? null,
        tags: input.tags ?? [],
        metadata: input.metadata ?? {},
      };
    });
    facade.listSessions.mockImplementation(async () => {
      if (!createdSessionId) {
        return [];
      }
      return [
        {
          id: createdSessionId,
          title: 'Interview',
          description: '',
          interviewer: '',
          startedAt: 1,
          endedAt: null,
          tags: [],
          metadata: {},
        },
      ];
    });
    facade.getSession.mockImplementation(async id => {
      if (!createdSessionId || id !== createdSessionId) {
        return null;
      }
      return {
        id: createdSessionId,
        title: 'Interview',
        description: '',
        interviewer: '',
        startedAt: 1,
        endedAt: null,
        tags: [],
        metadata: {},
      };
    });
    facade.listCardsLite.mockResolvedValue([]);
    const service = new InterviewReplayService({ facade });

    const created = await service.createSession();

    const state = service.getViewState();
    expect(created?.id).toBe(createdSessionId);
    expect(state.selectedSessionId).toBe(createdSessionId);
    expect(state.selectedSession?.id).toBe(createdSessionId);
  });

  it('creates a card and appends it to view state', async () => {
    const facade = createFacade();
    facade.upsertCard.mockResolvedValue({
      cardId: 'card-1',
      interviewId: 'session-1',
      questionText: 'New question',
      createdAt: 2,
    });
    const service = new InterviewReplayService({ facade });

    const created = await service.createCard('session-1', 'New question');

    expect(created?.cardId).toBe('card-1');
    const state = service.getViewState();
    expect(state.cards).toHaveLength(1);
    expect(state.cards[0].questionText).toBe('New question');
  });

  it('deletes active card and clears active detail', async () => {
    const facade = createFacade();
    facade.deleteCard.mockResolvedValue(true);
    const service = new InterviewReplayService({ facade });
    (service as unknown as { viewState: unknown }).viewState = {
      ...service.getViewState(),
      selectedSessionId: 'session-1',
      cardsTotalCount: 3,
      cards: [
        {
          cardId: 'card-1',
          interviewId: 'session-1',
          questionText: 'Q1',
          createdAt: 1,
        },
        {
          cardId: 'card-2',
          interviewId: 'session-1',
          questionText: 'Q2',
          createdAt: 2,
        },
        {
          cardId: 'card-3',
          interviewId: 'session-1',
          questionText: 'Q3',
          createdAt: 3,
        },
      ],
      activeCardDetail: { cardId: 'card-2', interviewId: 'session-1' },
      activeCardDetailStatus: 'ready',
      cardsStatus: 'ready',
    };

    const deleted = await service.deleteCard('session-1', 'card-2');

    expect(deleted).toBe(true);
    expect(facade.deleteCard).toHaveBeenCalledWith('session-1', 'card-2');
    const state = service.getViewState();
    expect(state.cards.map(card => card.cardId)).toEqual(['card-1', 'card-3']);
    expect(state.cardsTotalCount).toBe(2);
    expect(state.activeCardDetail).toBeNull();
    expect(state.activeCardDetailStatus).toBe('idle');
    expect(state.errorMessage).toBeUndefined();
  });

  it('keeps active detail when deleting a different card', async () => {
    const facade = createFacade();
    facade.deleteCard.mockResolvedValue(true);
    const service = new InterviewReplayService({ facade });
    (service as unknown as { viewState: unknown }).viewState = {
      ...service.getViewState(),
      selectedSessionId: 'session-1',
      cardsTotalCount: 2,
      cards: [
        {
          cardId: 'card-1',
          interviewId: 'session-1',
          questionText: 'Q1',
          createdAt: 1,
        },
        {
          cardId: 'card-2',
          interviewId: 'session-1',
          questionText: 'Q2',
          createdAt: 2,
        },
      ],
      activeCardDetail: { cardId: 'card-2', interviewId: 'session-1' },
      activeCardDetailStatus: 'ready',
      cardsStatus: 'ready',
    };

    await service.deleteCard('session-1', 'card-1');

    const state = service.getViewState();
    expect(state.cards.map(card => card.cardId)).toEqual(['card-2']);
    expect(state.activeCardDetail).toEqual({
      cardId: 'card-2',
      interviewId: 'session-1',
    });
    expect(state.activeCardDetailStatus).toBe('ready');
  });

  it('keeps cards visible when deleteCard fails', async () => {
    const facade = createFacade();
    facade.deleteCard.mockRejectedValue(new Error('db down'));
    const service = new InterviewReplayService({ facade });
    (service as unknown as { viewState: unknown }).viewState = {
      ...service.getViewState(),
      selectedSessionId: 'session-1',
      cardsTotalCount: 1,
      cards: [
        {
          cardId: 'card-1',
          interviewId: 'session-1',
          questionText: 'Q1',
          createdAt: 1,
        },
      ],
      cardsStatus: 'ready',
    };

    await expect(service.deleteCard('session-1', 'card-1')).resolves.toBe(
      false
    );

    const state = service.getViewState();
    expect(state.cards).toHaveLength(1);
    expect(state.cardsTotalCount).toBe(1);
    expect(state.errorMessage).toBe('db down');
  });

  it('deletes the selected session and clears cards', async () => {
    const facade = createFacade();
    facade.deleteSession.mockResolvedValue(true);
    const service = new InterviewReplayService({ facade });
    (service as unknown as { viewState: unknown }).viewState = {
      ...service.getViewState(),
      sessions: [
        {
          id: 'session-1',
          title: 'Interview',
          description: '',
          interviewer: '',
          startedAt: 1,
          endedAt: null,
          tags: [],
          metadata: {},
        },
        {
          id: 'session-2',
          title: 'Interview 2',
          description: '',
          interviewer: '',
          startedAt: 2,
          endedAt: null,
          tags: [],
          metadata: {},
        },
      ],
      selectedSessionId: 'session-1',
      selectedSession: {
        id: 'session-1',
        title: 'Interview',
        description: '',
        interviewer: '',
        startedAt: 1,
        endedAt: null,
        tags: [],
        metadata: {},
      },
      cards: [
        {
          cardId: 'card-1',
          interviewId: 'session-1',
          questionText: 'Question',
          createdAt: 2,
        },
      ],
      cardsStatus: 'ready',
    };

    const deleted = await service.deleteSession('session-1');

    expect(deleted).toBe(true);
    const state = service.getViewState();
    expect(state.sessions).toHaveLength(1);
    expect(state.selectedSessionId).toBeNull();
    expect(state.selectedSession).toBeNull();
    expect(state.cards).toHaveLength(0);
    expect(state.cardsStatus).toBe('idle');
  });

  it('deletes multiple sessions without clearing selection when kept', async () => {
    const facade = createFacade();
    facade.deleteSession.mockResolvedValue(true);
    const service = new InterviewReplayService({ facade });
    (service as unknown as { viewState: unknown }).viewState = {
      ...service.getViewState(),
      sessions: [
        {
          id: 'session-1',
          title: 'Interview',
          description: '',
          interviewer: '',
          startedAt: 1,
          endedAt: null,
          tags: [],
          metadata: {},
        },
        {
          id: 'session-2',
          title: 'Interview 2',
          description: '',
          interviewer: '',
          startedAt: 2,
          endedAt: null,
          tags: [],
          metadata: {},
        },
      ],
      selectedSessionId: 'session-2',
      selectedSession: {
        id: 'session-2',
        title: 'Interview 2',
        description: '',
        interviewer: '',
        startedAt: 2,
        endedAt: null,
        tags: [],
        metadata: {},
      },
    };

    const deleted = await service.deleteSessions(['session-1']);

    expect(deleted).toBe(true);
    expect(facade.deleteSession).toHaveBeenCalledWith('session-1');
    const state = service.getViewState();
    expect(state.sessions).toHaveLength(1);
    expect(state.selectedSessionId).toBe('session-2');
  });

  it('cancels answer with card-scoped scopeKey when cardId is provided', () => {
    const facade = createFacade();
    const cancelAiTask = vi.fn();
    const service = new InterviewReplayService({
      facade,
      ai: {
        aiFacade: {
          cancelAiTask,
        },
      } as never,
    });

    service.cancelAnswer('card-7');

    expect(cancelAiTask).toHaveBeenCalledWith(
      'user_interrupt',
      { scopeKey: 'interview-answer:card:card-7' }
    );
  });

  it('cancels answer within the selected replay session', () => {
    const facade = createFacade();
    const cancelAiTask = vi.fn();
    const service = new InterviewReplayService({
      facade,
      ai: {
        aiFacade: {
          cancelAiTask,
        },
      } as never,
    });
    (service as unknown as { viewState: unknown }).viewState = {
      ...service.getViewState(),
      selectedSessionId: 'session-7',
    };

    service.cancelAnswer('card-7');

    expect(cancelAiTask).toHaveBeenCalledWith(
      'user_interrupt',
      {
        scopeKey: 'interview-answer:session:session-7:card:card-7',
      }
    );
  });

  it('取消时优先使用请求固定的会话，而不是当前页面选择', () => {
    const facade = createFacade();
    const cancelAiTask = vi.fn();
    const service = new InterviewReplayService({
      facade,
      ai: {
        aiFacade: {
          cancelAiTask,
        },
      } as never,
    });
    (service as unknown as { viewState: unknown }).viewState = {
      ...service.getViewState(),
      selectedSessionId: 'session-current',
    };

    service.cancelAnswer('card-7', 'session-started');

    expect(cancelAiTask).toHaveBeenCalledWith(
      'user_interrupt',
      {
        scopeKey: 'interview-answer:session:session-started:card:card-7',
      }
    );
  });

  it('没有明确卡片目标时不取消最近一次其他任务请求', () => {
    const facade = createFacade();
    const cancelAiTask = vi.fn();
    const service = new InterviewReplayService({
      facade,
      ai: {
        aiFacade: {
          cancelAiTask,
        },
      } as never,
    });

    service.cancelAnswer();

    expect(cancelAiTask).not.toHaveBeenCalled();
  });

});
