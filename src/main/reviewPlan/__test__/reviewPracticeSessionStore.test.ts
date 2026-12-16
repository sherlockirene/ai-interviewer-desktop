// 专注复习会话的 SQLite 恢复、推进与删除边界测试。
import Database from 'better-sqlite3';
import { describe, expect, it, vi } from 'vitest';
import type {
  ReviewPlan,
  ReviewPracticeQueueItem,
  ReviewPracticeSession,
} from 'shared/review-plan/types';
import { initializeReplayDatabase } from '../../interviewReplay/replayDbInit';
import { validateReviewPracticeSessionTransition } from '../reviewPracticeSessionStore';

vi.mock('electron', () => ({
  app: { getPath: vi.fn(() => '/mock/userData') },
}));

import { createReviewPlanStore } from '../ReviewPlanStore';

const logger = {
  debug: vi.fn(),
  info: vi.fn(),
  warn: vi.fn(),
  error: vi.fn(),
};

/** 创建可承载专注复习会话的内存计划存储。 */
const createStore = () => {
  const db = new Database(':memory:');
  initializeReplayDatabase(db, logger);
  return { db, store: createReviewPlanStore({ logger, deps: { db } }) };
};

/** 创建测试使用的长期计划。 */
const createPlan = async (
  /** 计划存储。 */ store: ReturnType<typeof createReviewPlanStore>,
  /** 计划标识。 */ planId = 'plan-1'
) => {
  const plan: ReviewPlan = {
    id: planId,
    status: 'active',
    currentVersionId: `${planId}-version-1`,
    graphSchemaVersion: 1,
    createdAt: 10,
    updatedAt: 10,
  };
  await store.createPlan(plan);
  return plan;
};

/** 创建一轮尚未完成的稳定复习队列。 */
const session = (
  /** 会话标识。 */ sessionId = 'practice-session-1',
  /** 所属计划标识。 */ planId = 'plan-1'
): ReviewPracticeSession => ({
  sessionId,
  planId,
  planVersionId: `${planId}-version-1`,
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
  currentAttemptId: 'attempt-1',
  status: 'active',
  startedAt: 20,
  updatedAt: 20,
});

describe('ReviewPracticeSession store', () => {
  it('允许重来补救项插入未完成队列，同时保持旧队列顺序', () => {
    const current = session();
    const retry: ReviewPracticeQueueItem = {
      id: 'reinforcement:attempt-1',
      cardId: 'card-1',
      practiceMode: 'reinforcement',
      sourceAttemptId: 'attempt-1',
    };
    const next: ReviewPracticeSession = {
      ...current,
      queueItems: [current.queueItems[0]!, retry, current.queueItems[1]!],
      currentIndex: 1,
      updatedAt: 30,
    };

    expect(() =>
      validateReviewPracticeSessionTransition(current, next)
    ).not.toThrow();
  });

  it('可幂等创建并在重建 Store 后恢复同一活动会话', async () => {
    const { db, store } = createStore();
    await createPlan(store);
    const value = session();

    await expect(store.savePracticeSession(value)).resolves.toEqual(value);
    await expect(store.savePracticeSession(value)).resolves.toEqual(value);

    const restored = createReviewPlanStore({ logger, deps: { db } });
    await expect(
      restored.getPracticeSession(value.sessionId)
    ).resolves.toEqual(value);
    await expect(restored.getActivePracticeSession('plan-1')).resolves.toEqual(
      value
    );
  });

  it('允许游标单向推进，但拒绝正式卡追加或重排稳定队列', async () => {
    const { store } = createStore();
    await createPlan(store);
    await store.savePracticeSession(session());
    const advanced: ReviewPracticeSession = {
      ...session(),
      currentIndex: 1,
      currentAttemptId: 'attempt-2',
      updatedAt: 30,
    };

    await expect(store.savePracticeSession(advanced)).resolves.toEqual(
      advanced
    );
    await expect(
      store.savePracticeSession({
        ...advanced,
        queueItems: [
          ...advanced.queueItems,
          {
            id: 'scheduled:card-3',
            cardId: 'card-3',
            practiceMode: 'scheduled',
          },
        ],
        updatedAt: 31,
      })
    ).rejects.toThrow('review_practice_session_queue_reordered');
    await expect(
      store.savePracticeSession({
        ...advanced,
        currentIndex: 0,
        updatedAt: 31,
      })
    ).rejects.toThrow('review_practice_session_index_regression');
    await expect(
      store.savePracticeSession({
        ...advanced,
        queueItems: [
          advanced.queueItems[1],
          advanced.queueItems[0],
        ],
        updatedAt: 31,
      })
    ).rejects.toThrow('review_practice_session_queue_reordered');
    await expect(
      store.savePracticeSession({
        ...advanced,
        queueItems: advanced.queueItems.map((item, index) =>
          index === 0 ? { ...item, cardId: 'card-replaced' } : item
        ),
        updatedAt: 31,
      })
    ).rejects.toThrow('review_practice_session_queue_reordered');
  });

  it('拒绝以不同队列项标识重复加入同一正式卡片', async () => {
    const { store } = createStore();
    await createPlan(store);
    const invalid: ReviewPracticeSession = {
      ...session(),
      queueItems: [
        ...session().queueItems,
        {
          id: 'scheduled-duplicate:card-1',
          cardId: 'card-1',
          practiceMode: 'scheduled',
        },
      ],
    };

    await expect(store.savePracticeSession(invalid)).rejects.toThrow(
      'review_practice_session_queue_invalid'
    );
  });

  it('允许强化卡以带来源的队尾补救项重复一次', async () => {
    const { store } = createStore();
    await createPlan(store);
    const reinforcementSession: ReviewPracticeSession = {
      ...session(),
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
    await store.savePracticeSession(reinforcementSession);

    const withTailRetry: ReviewPracticeSession = {
      ...reinforcementSession,
      queueItems: [
        ...reinforcementSession.queueItems,
        {
          id: 'reinforcement:attempt-card-1',
          cardId: 'card-1',
          practiceMode: 'reinforcement',
          sourceAttemptId: 'attempt-card-1',
        },
      ],
      currentIndex: 1,
      updatedAt: 30,
    };

    await expect(store.savePracticeSession(withTailRetry)).resolves.toEqual(
      withTailRetry
    );
  });

  it('完成态不可被旧请求回滚且不再作为可继续会话返回', async () => {
    const { store } = createStore();
    await createPlan(store);
    const active = session();
    await store.savePracticeSession(active);
    const completed: ReviewPracticeSession = {
      ...active,
      currentIndex: active.queueItems.length,
      currentAttemptId: undefined,
      status: 'completed',
      updatedAt: 40,
      completedAt: 40,
    };

    await expect(store.savePracticeSession(completed)).resolves.toEqual(
      completed
    );
    await expect(
      store.savePracticeSession({ ...active, updatedAt: 30 })
    ).resolves.toEqual(completed);
    await expect(store.getActivePracticeSession('plan-1')).resolves.toBeNull();
  });

  it('读取旧版 orderedCardIds 时恢复为正式排期队列项', async () => {
    const { db, store } = createStore();
    await createPlan(store);
    db.prepare(
      `INSERT INTO ReviewPracticeSessions (
        sessionId, planId, planVersionId, practiceMode, orderedCardIds,
        currentIndex, status, startedAt, updatedAt
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      'legacy-session',
      'plan-1',
      'plan-1-version-1',
      'scheduled',
      JSON.stringify(['card-1', 'card-2']),
      0,
      'active',
      20,
      20
    );

    await expect(store.getPracticeSession('legacy-session')).resolves.toEqual(
      expect.objectContaining({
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
      })
    );
  });

  it('归档保留活动会话，永久删除只清未完成会话并保留完成审计', async () => {
    const { store } = createStore();
    await createPlan(store);
    const completed: ReviewPracticeSession = {
      ...session('completed-session'),
      currentIndex: 2,
      currentAttemptId: undefined,
      status: 'completed',
      updatedAt: 30,
      completedAt: 30,
    };
    await store.savePracticeSession(completed);
    const active = session('active-session');
    await store.savePracticeSession(active);

    await store.archivePlan('plan-1', 40);
    await expect(store.getActivePracticeSession('plan-1')).resolves.toEqual(
      active
    );
    await store.restorePlan('plan-1', 50);
    await store.deletePlan('plan-1');

    await expect(
      store.getPracticeSession('active-session')
    ).resolves.toBeNull();
    await expect(
      store.getPracticeSession('completed-session')
    ).resolves.toEqual(completed);
  });
});
