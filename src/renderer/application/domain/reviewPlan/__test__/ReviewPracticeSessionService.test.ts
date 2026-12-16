// 专注复习会话应用服务的开始、恢复、推进和完成测试。
import { describe, expect, it, vi } from 'vitest';
import type {
  PracticeAttempt,
  ReviewPracticeSession,
} from 'shared/review-plan/types';
import { ReviewPracticeSessionService } from '../ReviewPracticeSessionService';

const activeSession = (): ReviewPracticeSession => ({
  sessionId: 'session-1',
  planId: 'plan-1',
  planVersionId: 'version-1',
  practiceMode: 'scheduled',
  queueItems: [
    {
      id: 'scheduled:card-1',
      cardId: 'card-1',
      practiceMode: 'scheduled',
    },
    {
      id: 'scheduled:card-2',
      cardId: 'card-2',
      practiceMode: 'scheduled',
    },
  ],
  currentIndex: 0,
  status: 'active',
  startedAt: 10,
  updatedAt: 10,
});

const createService = (
  /** 当前计划可恢复的活动会话。 */ current: ReviewPracticeSession | null = null
) => {
  let persisted = current;
  const savePracticeSession = vi.fn(async (value: ReviewPracticeSession) => {
    persisted = value;
    return value;
  });
  const getActivePracticeSession = vi.fn(async () => persisted);
  const getPracticeSession = vi.fn(async (id: string) =>
    persisted?.sessionId === id ? persisted : null
  );
  const service = new ReviewPracticeSessionService({
    savePracticeSession,
    getActivePracticeSession,
    getPracticeSession,
    now: () => 100,
    createId: () => 'session-new',
  });
  return { service, savePracticeSession };
};

const completedAttempt = (
  /** 完成的卡片标识。 */ cardId: string,
  /** 本次自评结果。 */ selfRating: 'again' | 'good' = 'good',
  /** 当前练习是正式排期还是补救。 */
  practiceMode:
    | 'scheduled'
    | 'reinforcement'
    | 'consolidation'
    | 'exam' = 'scheduled'
): PracticeAttempt => ({
  id: `attempt-${cardId}-${practiceMode}`,
  cardId,
  planId: 'plan-1',
  practiceMode,
  answerText: '回答',
  audioBindings: [],
  cardSnapshot: {
    cardId,
    contentVersion: 1,
    questionText: '问题',
    capturedAt: 50,
  },
  selfRating,
  status: 'completed',
  startedAt: 50,
  completedAt: 90,
});

describe('ReviewPracticeSessionService', () => {
  it('开始会话时保留队列卡片的建议日标记', async () => {
    const { service } = createService();

    const started = await service.start({
      planId: 'plan-1',
      planVersionId: 'version-1',
      practiceMode: 'scheduled',
      orderedCardIds: ['card-1', 'card-2'],
      orderedQueueItems: [
        {
          id: 'queue:card-1',
          cardId: 'card-1',
          practiceMode: 'scheduled',
          recommendation: { kind: 'today', dayIndex: 1 },
        },
        {
          id: 'queue:card-2',
          cardId: 'card-2',
          practiceMode: 'scheduled',
          recommendation: { kind: 'ahead', dayIndex: 2 },
        },
      ],
    });

    expect(started.queueItems).toEqual([
      expect.objectContaining({
        cardId: 'card-1',
        recommendation: { kind: 'today', dayIndex: 1 },
      }),
      expect.objectContaining({
        cardId: 'card-2',
        recommendation: { kind: 'ahead', dayIndex: 2 },
      }),
    ]);
  });

  it('开始时创建稳定队列，继续时恢复同一活动会话', async () => {
    const { service, savePracticeSession } = createService();

    const created = await service.start({
      planId: 'plan-1',
      planVersionId: 'version-1',
      practiceMode: 'scheduled',
      orderedCardIds: ['card-1', 'card-2', 'card-1'],
    });

    expect(created).toEqual({
      sessionId: 'session-new',
      planId: 'plan-1',
      planVersionId: 'version-1',
      practiceMode: 'scheduled',
      queueItems: [
        {
          id: 'scheduled:card-1',
          cardId: 'card-1',
          practiceMode: 'scheduled',
        },
        {
          id: 'scheduled:card-2',
          cardId: 'card-2',
          practiceMode: 'scheduled',
        },
      ],
      currentIndex: 0,
      status: 'active',
      startedAt: 100,
      updatedAt: 100,
    });
    await expect(service.resume('plan-1')).resolves.toEqual(created);
    expect(savePracticeSession).toHaveBeenCalledOnce();
  });

  it('明确重新开始会放弃旧会话再创建新队列', async () => {
    const current = activeSession();
    const { service, savePracticeSession } = createService(current);

    await service.start({
      planId: current.planId,
      planVersionId: current.planVersionId,
      practiceMode: 'scheduled',
      orderedCardIds: ['card-3'],
      replaceActive: true,
    });

    expect(savePracticeSession).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        sessionId: current.sessionId,
        status: 'abandoned',
        updatedAt: 100,
      })
    );
    expect(savePracticeSession).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        sessionId: 'session-new',
        queueItems: [
          {
            id: 'scheduled:card-3',
            cardId: 'card-3',
            practiceMode: 'scheduled',
          },
        ],
        status: 'active',
      })
    );
  });

  it('会话队列冻结，不因刷新得到的新到期卡动态扩张', async () => {
    const { service } = createService(activeSession());

    const advanced = await service.advance(activeSession(), {
      newlyDueCardIds: ['card-2', 'card-3', 'card-3'],
      completedAttempt: completedAttempt('card-1'),
    });
    expect(advanced).toMatchObject({
      queueItems: [
        expect.objectContaining({ cardId: 'card-1' }),
        expect.objectContaining({ cardId: 'card-2' }),
      ],
      currentIndex: 1,
      status: 'active',
    });

    const second = await service.advance(advanced, {
      newlyDueCardIds: [],
      completedAttempt: completedAttempt('card-2'),
    });
    expect(second).toMatchObject({
      currentIndex: 2,
      currentAttemptId: undefined,
      status: 'completed',
      completedAt: 100,
    });
  });

  it('正式复习选择重来时只在本轮队尾追加一次补救', async () => {
    const { service } = createService(activeSession());

    const advanced = await service.advance(activeSession(), {
      newlyDueCardIds: ['card-3'],
      completedAttempt: completedAttempt('card-1', 'again'),
    });

    expect(advanced.queueItems).toEqual([
      expect.objectContaining({ id: 'scheduled:card-1' }),
      expect.objectContaining({ id: 'scheduled:card-2' }),
      {
        id: 'reinforcement:attempt-card-1-scheduled',
        cardId: 'card-1',
        practiceMode: 'reinforcement',
        sourceAttemptId: 'attempt-card-1-scheduled',
      },
    ]);
  });

  it('正式复习选择重来时插入尚未完成的可提前复习卡之前', async () => {
    const current: ReviewPracticeSession = {
      ...activeSession(),
      queueItems: [
        {
          id: 'scheduled:card-1',
          cardId: 'card-1',
          practiceMode: 'scheduled',
          recommendation: { kind: 'today', dayIndex: 1 },
        },
        {
          id: 'scheduled:card-2',
          cardId: 'card-2',
          practiceMode: 'scheduled',
          recommendation: { kind: 'today', dayIndex: 1 },
        },
        {
          id: 'scheduled:card-3',
          cardId: 'card-3',
          practiceMode: 'scheduled',
          recommendation: { kind: 'ahead', dayIndex: 2 },
        },
        {
          id: 'scheduled:card-4',
          cardId: 'card-4',
          practiceMode: 'scheduled',
          recommendation: { kind: 'ahead', dayIndex: 2 },
        },
      ],
    };

    const { service } = createService(current);
    const advanced = await service.advance(current, {
      newlyDueCardIds: [],
      completedAttempt: completedAttempt('card-1', 'again'),
    });

    expect(advanced.queueItems.map(item => item.cardId)).toEqual([
      'card-1',
      'card-2',
      'card-1',
      'card-3',
      'card-4',
    ]);
    expect(advanced.queueItems[2]).toMatchObject({
      practiceMode: 'reinforcement',
      sourceAttemptId: 'attempt-card-1-scheduled',
    });
  });

  it('本轮多个卡片选择重来时各自只在队尾追加一次补救', async () => {
    const { service } = createService();
    const first = await service.advance(activeSession(), {
      newlyDueCardIds: [],
      completedAttempt: completedAttempt('card-1', 'again'),
    });
    const second = await service.advance(first, {
      newlyDueCardIds: [],
      completedAttempt: completedAttempt('card-2', 'again'),
    });

    expect(second.queueItems).toEqual([
      expect.objectContaining({ id: 'scheduled:card-1' }),
      expect.objectContaining({ id: 'scheduled:card-2' }),
      expect.objectContaining({
        id: 'reinforcement:attempt-card-1-scheduled',
        cardId: 'card-1',
      }),
      expect.objectContaining({
        id: 'reinforcement:attempt-card-2-scheduled',
        cardId: 'card-2',
      }),
    ]);
    expect(
      second.queueItems.filter(item => item.cardId === 'card-1')
    ).toHaveLength(2);
    expect(
      second.queueItems.filter(item => item.cardId === 'card-2')
    ).toHaveLength(2);
  });

  it('强化阶段选择重来时也在本轮队尾追加一次补救', async () => {
    const current: ReviewPracticeSession = {
      ...activeSession(),
      practiceMode: 'reinforcement',
      queueItems: [
        {
          id: 'reinforcement:card-1',
          cardId: 'card-1',
          practiceMode: 'reinforcement',
        },
        {
          id: 'reinforcement:card-2',
          cardId: 'card-2',
          practiceMode: 'reinforcement',
        },
      ],
    };
    const { service } = createService(current);

    const withTailRetry = await service.advance(current, {
      newlyDueCardIds: [],
      completedAttempt: completedAttempt(
        'card-1',
        'again',
        'reinforcement'
      ),
    });

    expect(withTailRetry.queueItems).toEqual([
      expect.objectContaining({
        id: 'reinforcement:card-1',
        cardId: 'card-1',
      }),
      expect.objectContaining({
        id: 'reinforcement:card-2',
        cardId: 'card-2',
      }),
      {
        id: 'reinforcement:attempt-card-1-reinforcement',
        cardId: 'card-1',
        practiceMode: 'reinforcement',
        sourceAttemptId: 'attempt-card-1-reinforcement',
      },
    ]);

    const afterSecondCard = await service.advance(withTailRetry, {
      newlyDueCardIds: [],
      completedAttempt: completedAttempt('card-2', 'good', 'reinforcement'),
    });
    const afterTailAgain = await service.advance(afterSecondCard, {
      newlyDueCardIds: [],
      completedAttempt: completedAttempt(
        'card-1',
        'again',
        'reinforcement'
      ),
    });

    expect(afterTailAgain.queueItems).toHaveLength(3);
    expect(afterTailAgain.status).toBe('completed');
  });

  it('巩固一轮选择重来时不追加卡片，全部计划卡只出现一次', async () => {
    const current: ReviewPracticeSession = {
      ...activeSession(),
      practiceMode: 'consolidation',
      queueItems: [
        {
          id: 'consolidation:card-1',
          cardId: 'card-1',
          practiceMode: 'consolidation',
        },
        {
          id: 'consolidation:card-2',
          cardId: 'card-2',
          practiceMode: 'consolidation',
        },
      ],
    };
    const { service } = createService(current);

    const afterAgain = await service.advance(current, {
      newlyDueCardIds: [],
      completedAttempt: completedAttempt(
        'card-1',
        'again',
        'consolidation'
      ),
    });

    expect(afterAgain.queueItems).toEqual(current.queueItems);
    expect(afterAgain.currentIndex).toBe(1);
    expect(afterAgain.status).toBe('active');

    const completed = await service.advance(afterAgain, {
      newlyDueCardIds: [],
      completedAttempt: completedAttempt('card-2', 'good', 'consolidation'),
    });
    expect(completed.queueItems).toHaveLength(2);
    expect(completed.status).toBe('completed');
  });

  it('补救练习即使再次选择重来也不会递归追加', async () => {
    const current: ReviewPracticeSession = {
      ...activeSession(),
      queueItems: [
        ...activeSession().queueItems,
        {
          id: 'reinforcement:attempt-card-1-scheduled',
          cardId: 'card-1',
          practiceMode: 'reinforcement',
          sourceAttemptId: 'attempt-card-1-scheduled',
        },
      ],
      currentIndex: 2,
    };
    const { service } = createService(current);

    const completed = await service.advance(current, {
      newlyDueCardIds: [],
      completedAttempt: completedAttempt(
        'card-1',
        'again',
        'reinforcement'
      ),
    });

    expect(completed.queueItems).toHaveLength(3);
    expect(completed.status).toBe('completed');
  });

  it('模拟考试推进只消费固定卡片，不追加到期或补强队列', async () => {
    const current: ReviewPracticeSession = {
      ...activeSession(),
      practiceMode: 'exam',
      queueItems: [
        { id: 'exam:card-1', cardId: 'card-1', practiceMode: 'exam' },
        { id: 'exam:card-2', cardId: 'card-2', practiceMode: 'exam' },
      ],
    };
    const { service } = createService(current);

    const advanced = await service.advance(current, {
      newlyDueCardIds: ['card-3'],
      completedAttempt: completedAttempt('card-1', 'again', 'exam'),
    });

    expect(advanced.queueItems).toEqual(current.queueItems);
    expect(advanced.currentIndex).toBe(1);
    expect(advanced.status).toBe('active');
  });

  it('模拟考试按会话种子稳定乱序，恢复同一会话不重新排序', async () => {
    const first = createService();
    const created = await first.service.start({
      planId: 'plan-1',
      planVersionId: 'version-1',
      practiceMode: 'exam',
      orderedCardIds: ['card-1', 'card-2', 'card-3', 'card-4'],
    });
    const orderedIds = created.queueItems.map(item => item.cardId);
    expect(new Set(orderedIds)).toEqual(
      new Set(['card-1', 'card-2', 'card-3', 'card-4'])
    );

    const second = createService();
    const sameSeed = await second.service.start({
      planId: 'plan-1',
      planVersionId: 'version-1',
      practiceMode: 'exam',
      orderedCardIds: ['card-1', 'card-2', 'card-3', 'card-4'],
    });
    expect(sameSeed.queueItems.map(item => item.cardId)).toEqual(orderedIds);
    expect(orderedIds).not.toEqual(['card-1', 'card-2', 'card-3', 'card-4']);
  });

  it('混合 ready 队列保留每一项的正式或阶段补强模式', async () => {
    const { service } = createService();
    const started = await service.start({
      planId: 'plan-1',
      planVersionId: 'version-1',
      practiceMode: 'scheduled',
      orderedCardIds: ['card-due', 'card-stage'],
      orderedQueueItems: [
        {
          id: 'queue-due',
          cardId: 'card-due',
          practiceMode: 'scheduled',
        },
        {
          id: 'queue-stage',
          cardId: 'card-stage',
          practiceMode: 'reinforcement',
        },
      ],
    });

    expect(started.queueItems).toEqual([
      expect.objectContaining({ cardId: 'card-due', practiceMode: 'scheduled' }),
      expect.objectContaining({
        cardId: 'card-stage',
        practiceMode: 'reinforcement',
      }),
    ]);
  });
});

it.each(['scheduled', 'exam'] as const)('开始 %s 时按冻结后的真实顺序准备首个语音窗口，失败仍可进入', async mode => {
  const prepareQuestionSpeech = vi.fn(async (_ids: readonly string[]) => { throw new Error('offline'); });
  const service = new ReviewPracticeSessionService({
    savePracticeSession: async value => value, getActivePracticeSession: async () => null,
    getPracticeSession: async () => null, now: () => 1, createId: () => 'new', prepareQuestionSpeech,
  });
  const session = await service.start({ planId: 'p', planVersionId: 'v', practiceMode: mode, orderedCardIds: ['a','b','c','d'] });
  expect(prepareQuestionSpeech).toHaveBeenCalledWith(session.queueItems!.slice(0,3).map(item => item.cardId));
  expect(session.status).toBe('active');
});

it.each(['scheduled', 'exam'] as const)(
  '开始 %s 不等待语音窗口完成',
  async practiceMode => {
    let release!: () => void;
    const preparing = new Promise<void>(resolve => { release = resolve; });
    const prepareQuestionSpeech = vi.fn(() => preparing);
    const service = new ReviewPracticeSessionService({
      savePracticeSession: async value => value,
      getActivePracticeSession: async () => null,
      getPracticeSession: async () => null,
      now: () => 1,
      createId: () => 'non-blocking',
      prepareQuestionSpeech,
    });
    let entered = false;
    const started = service.start({planId: 'p', planVersionId: 'v', practiceMode,
      orderedCardIds: ['a', 'b', 'c']}).then(() => { entered = true; });
    try {
      await vi.waitFor(() => expect(entered).toBe(true), {timeout: 100});
      expect(prepareQuestionSpeech).toHaveBeenCalledOnce();
    } finally { release(); await started; }
  }
);
