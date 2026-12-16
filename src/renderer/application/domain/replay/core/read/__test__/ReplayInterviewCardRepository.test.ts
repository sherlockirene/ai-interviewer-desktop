import { describe, expect, it } from 'vitest';
import type { InterviewReplayViewState } from 'renderer/application/types/InterviewReplayTypes';
import { ReplayInterviewCardRepository } from '../ReplayInterviewCardRepository';

const createViewState = (): InterviewReplayViewState => ({
  status: 'ready',
  sessions: [],
  selectedSessionId: 'session-1',
  selectedSession: null,
  cards: [
    {
      cardId: 'card-2',
      interviewId: 'session-1',
      questionText: 'Q2',
      summary: 'A2',
      createdAt: 2,
    },
    {
      cardId: 'card-1',
      interviewId: 'session-1',
      questionText: 'Q1',
      summary: 'A1',
      createdAt: 1,
    },
    {
      cardId: 'card-3',
      interviewId: 'session-1',
      questionText: 'Q3',
      createdAt: 3,
    },
  ],
  cardsStatus: 'ready',
  cardsTotalCount: 0,
  cardsHasMore: false,
  sessionsTotalCount: 0,
  sessionsHasMore: false,
  sessionQuery: '',
  cardQuery: '',
});

describe('ReplayInterviewCardRepository', () => {
  it('降级只使用同会话当前页面中当前卡片之前的问题，不使用未经验证的答案', () => {
    const repository = new ReplayInterviewCardRepository(() => createViewState());
    expect(repository.getSafeBeforeForFallback('session-1', 'card-3', 2)).toEqual([
      expect.objectContaining({ cardId: 'card-1', questionText: 'Q1', summary: undefined }),
      expect.objectContaining({ cardId: 'card-2', questionText: 'Q2', summary: undefined }),
    ]);
    expect(repository.getSafeBeforeForFallback('other-session', 'card-3', 2)).toEqual([]);
    expect(repository.getSafeBeforeForFallback('session-1', 'missing', 2)).toEqual([]);
  });
  it('同毫秒的卡片缺少可靠顺序时不把可能的后题加入历史', () => {
    const view = createViewState();
    view.cards = [
      { cardId: 'later', interviewId: 'session-1', questionText: '后题', createdAt: 3 },
      { cardId: 'card-3', interviewId: 'session-1', questionText: '当前', createdAt: 3 },
    ];
    expect(new ReplayInterviewCardRepository(() => view).getSafeBeforeForFallback('session-1', 'card-3', 2)).toEqual([]);
  });
  it('读取失败时可以复用当前请求已闭合的流式摘要', () => {
    const repository = new ReplayInterviewCardRepository(() => createViewState(), {
      readBefore: async () => [],
      captureActiveAnswers: () => [{ sessionId: 'session-1', cardId: 'card-2', requestId: 'r', generation: 1, controllerIdentity: {}, rawText: '{"summary":"完整摘要","explanation":"进行中' }],
      isActiveAnswer: () => true,
    });
    expect(repository.getSafeBeforeForFallback('session-1', 'card-3', 2).map(card => card.summary)).toEqual([undefined, '完整摘要']);
  });
  it('从持久化历史读取并只合并当前请求已完成的流式摘要', async () => {
    const repository = new ReplayInterviewCardRepository(
      () => createViewState(),
      {
        readBefore: async () => [
          {
            cardId: 'card-1',
            interviewId: 'session-1',
            questionText: 'Q1',
            summary: '旧答案',
            createdAt: 1,
          },
          {
            cardId: 'card-2',
            interviewId: 'session-1',
            questionText: 'Q2',
            summary: '旧摘要',
            createdAt: 2,
          },
        ],
        captureActiveAnswers: () => [
          {
            sessionId: 'session-1',
            cardId: 'card-1',
            requestId: 'r1',
            generation: 1,
            controllerIdentity: {},
            rawText: '{"summary":"新摘要","explanation":"解释中',
          },
          {
            sessionId: 'session-1',
            cardId: 'card-2',
            requestId: 'r2',
            generation: 1,
            controllerIdentity: {},
            rawText: '{"summary":"未完成',
          },
          {
            sessionId: 'other',
            cardId: 'card-2',
            requestId: 'r3',
            generation: 1,
            controllerIdentity: {},
            rawText: '{"summary":"其他会话"',
          },
        ],
        isActiveAnswer: () => true,
      }
    );
    const cards = await repository.getBeforeForContext(
      'session-1',
      'card-3',
      2
    );
    expect(cards.map(card => [card.questionText, card.summary])).toEqual([
      ['Q1', '新摘要'],
      ['Q2', undefined],
    ]);
  });

  it('持久化读取期间请求被替换时不使用旧流式摘要', async () => {
    const repository = new ReplayInterviewCardRepository(
      () => createViewState(),
      {
        readBefore: async () => [
          {
            cardId: 'card-1',
            interviewId: 'session-1',
            questionText: 'Q1',
            summary: '旧已存答案',
            createdAt: 1,
          },
        ],
        captureActiveAnswers: () => [
          {
            sessionId: 'session-1',
            cardId: 'card-1',
            requestId: 'old',
            generation: 1,
            controllerIdentity: {},
            rawText: '{"summary":"旧流式摘要"',
          },
        ],
        isActiveAnswer: () => false,
      }
    );
    expect(
      (await repository.getBeforeForContext('session-1', 'card-3', 1))[0]
        .summary
    ).toBeUndefined();
  });

  it('在持久化读取前冻结流式正文，后续变化不回写已准备的问题', async () => {
    let release:
      | ((
          cards: {
            cardId: string;
            interviewId: string;
            questionText: string;
            createdAt: number;
          }[]
        ) => void)
      | undefined;
    const live = {
      sessionId: 'session-1',
      cardId: 'card-1',
      requestId: 'r1',
      generation: 1,
      controllerIdentity: {},
      rawText: '{"summary":"第一版"',
    };
    const repository = new ReplayInterviewCardRepository(
      () => createViewState(),
      {
        readBefore: () =>
          new Promise(resolve => {
            release = resolve;
          }),
        captureActiveAnswers: () => [live],
        isActiveAnswer: () => true,
      }
    );
    const pending = repository.getBeforeForContext('session-1', 'card-3', 1);
    live.rawText = '{"summary":"第二版"';
    release!([
      {
        cardId: 'card-1',
        interviewId: 'session-1',
        questionText: 'Q1',
        createdAt: 1,
      },
    ]);
    expect((await pending)[0].summary).toBe('第一版');
  });
  it('returns cards in chronological order and resolves getBefore correctly', () => {
    const viewState = createViewState();
    const repository = new ReplayInterviewCardRepository(() => viewState);

    expect(repository.getAll().map(card => card.cardId)).toEqual([
      'card-1',
      'card-2',
      'card-3',
    ]);
    expect(repository.getBefore('card-3', 2).map(card => card.cardId)).toEqual([
      'card-1',
      'card-2',
    ]);
  });

  it('tracks active card id and clears it on removeCard', () => {
    const repository = new ReplayInterviewCardRepository(() =>
      createViewState()
    );
    repository.setActiveCardId('card-2');
    expect(repository.getActiveCardId()).toBe('card-2');

    repository.removeCard('card-2');
    expect(repository.getActiveCardId()).toBeNull();
  });
});
