// 真实 IPC 复习链路：主进程 handler、Preload API、Facade 与 SQLite 真相源贯通。
import Database from 'better-sqlite3';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReviewPlanFacade } from 'renderer/facade/domain/ReviewPlanFacade';
import { createPreloadReviewPlanFacade } from 'renderer/facade/preload/PreloadReviewPlanFacade';
import { createReviewPlanAPI } from 'preload/reviewPlan/reviewPlanAPI';
import { PracticeAttemptService } from '../../../renderer/application/domain/reviewPlan/PracticeAttemptService';
import {
  getActionableQueueItems,
  loadReviewPlanPageQueue,
} from '../../../renderer/application/domain/reviewPlan/ReviewPlanPageQueueService';
import { loadReviewPlanProgress } from '../../../renderer/application/domain/reviewPlan/ReviewPlanProgressLoader';
import { ReviewPracticeSessionService } from '../../../renderer/application/domain/reviewPlan/ReviewPracticeSessionService';
import { initializeReplayDatabase } from '../../interviewReplay/replayDbInit';
import { createReviewPlanStore } from '../ReviewPlanStore';
import { registerReviewPlanIpc } from '../registerReviewPlanIpc';
import { createTraceBundle, TRACE_NOW } from '../../../renderer/application/domain/reviewPlan/__test__/reviewPlanLifecycleTraceFixture';

const { handlers, invoke } = vi.hoisted(() => {
  const registered = new Map<
    string,
    (event: unknown, ...args: unknown[]) => unknown
  >();
  return {
    handlers: registered,
    invoke: async (channel: string, ...args: unknown[]) => {
      const handler = registered.get(channel);
      if (!handler) throw new Error(`missing-ipc-handler:${channel}`);
      return handler({}, ...args);
    },
  };
});

vi.mock('electron', () => ({
  app: { getPath: vi.fn(() => '/mock/userData') },
  ipcMain: {
    handle: (
      channel: string,
      handler: (event: unknown, ...args: unknown[]) => unknown
    ) => {
      handlers.set(channel, handler);
    },
  },
  ipcRenderer: { invoke },
}));

const logger = {
  debug: () => undefined,
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined,
};

const seedCards = (db: Database.Database, cardCount: number) => {
  db.prepare(
    'INSERT INTO InterviewSessions (id, title, startedAt) VALUES (?, ?, ?)'
  ).run('ipc-chain-session', 'IPC 真实链路测试', TRACE_NOW - 86_400_000);
  const insertCard = db.prepare(
    `INSERT INTO Cards (
      cardId, interviewId, questionText, answerText, summary, createdAt,
      metadata, contentVersion
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (let index = 1; index <= cardCount; index += 1) {
    insertCard.run(
      `card-${index}`,
      'ipc-chain-session',
      `Q${index}：IPC 卡片问题`,
      `Q${index}：IPC 卡片答案`,
      `Q${index} 摘要`,
      TRACE_NOW - 86_400_000 + index,
      JSON.stringify({ review: { status: 'ready' } }),
      1
    );
  }
};

const createFacadeWithRealStore = (cardCount: number) => {
  const directory = mkdtempSync(join(tmpdir(), 'review-plan-ipc-'));
  const dbPath = join(directory, 'review.sqlite');
  const db = new Database(dbPath);
  initializeReplayDatabase(db, logger);
  seedCards(db, cardCount);
  const store = createReviewPlanStore({ logger, deps: { db } });
  registerReviewPlanIpc(logger as never, store);
  vi.stubGlobal('window', { App: { reviewPlan: createReviewPlanAPI() } });
  return {
    db,
    directory,
    facade: createPreloadReviewPlanFacade(),
  } satisfies { db: Database.Database; directory: string; facade: ReviewPlanFacade };
};

const createAttemptService = (
  facade: ReviewPlanFacade,
  completedAt: number
) =>
  new PracticeAttemptService({
    listPracticeAttempts: facade.listPracticeAttempts,
    savePracticeAttempt: facade.savePracticeAttempt,
    saveArtifact: facade.saveArtifact,
    // 本链路只验证持久化与 FSRS；AI 请求边界明确不应被调用。
    executeCardReview: async () => {
      throw new Error('ai-review-not-part-of-ipc-chain');
    },
    cancelAiRequest: () => undefined,
    resolveCardReviewIntensity: async () => 'standard',
    listCardMemoryStates: facade.listCardMemoryStates,
    commitPracticeReview: facade.commitPracticeReview,
    now: () => completedAt,
    createId: prefix => `${prefix}:ipc-chain`,
  });

describe('ReviewPlan IPC persistence integration', () => {
  beforeEach(() => {
    handlers.clear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('通过真实 IPC 与 SQLite 提交计划版本并读取完整结构', async () => {
    const { db, directory, facade } = createFacadeWithRealStore(5);
    try {
      const bundle = createTraceBundle({
        planId: 'ipc-plan',
        versionId: 'ipc-plan-version',
        cardCount: 5,
        durationDays: 3,
      });
      await facade.createPlan({
        ...bundle.plan,
        status: 'generating',
        currentVersionId: undefined,
      });
      const committed = await facade.commitPlanVersion({
        planId: bundle.plan.id,
        version: bundle.version,
        stages: bundle.stages,
        cards: bundle.cards,
        newCardIntents: bundle.newCardIntents,
        nextPlanStatus: 'active',
        committedAt: TRACE_NOW,
      });

      const loaded = await facade.getCurrentPlanBundle(bundle.plan.id);
      expect(committed.cards).toHaveLength(5);
      expect(loaded).toMatchObject({
        plan: { id: bundle.plan.id, status: 'active' },
        version: { id: bundle.version.id, durationDays: 3 },
      });
      expect(loaded?.cards.map(card => card.cardId)).toEqual([
        'card-1',
        'card-2',
        'card-3',
        'card-4',
        'card-5',
      ]);
    } finally {
      db.close();
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it('通过真实 IPC 贯通队列、可恢复会话、Attempt 与 FSRS 持久化', async () => {
    const { db, directory, facade } = createFacadeWithRealStore(5);
    try {
      const bundle = createTraceBundle({
        planId: 'ipc-lifecycle-plan',
        versionId: 'ipc-lifecycle-version',
        cardCount: 5,
        durationDays: 3,
      });
      await facade.createPlan({
        ...bundle.plan,
        status: 'generating',
        currentVersionId: undefined,
      });
      const committed = await facade.commitPlanVersion({
        planId: bundle.plan.id,
        version: bundle.version,
        stages: bundle.stages,
        cards: bundle.cards,
        newCardIntents: bundle.newCardIntents,
        nextPlanStatus: 'active',
        committedAt: TRACE_NOW,
      });

      const progress = await loadReviewPlanProgress(facade, [committed]);
      const pageQueue = await loadReviewPlanPageQueue(
        facade,
        [committed],
        TRACE_NOW,
        progress
      );
      const initialItems = getActionableQueueItems(
        pageQueue.queue,
        bundle.plan.id
      );
      expect(initialItems.map(item => item.cardId)).toEqual([
        'card-1',
        'card-2',
        'card-3',
        'card-4',
        'card-5',
      ]);

      const sessionService = new ReviewPracticeSessionService({
        savePracticeSession: facade.savePracticeSession,
        getActivePracticeSession: facade.getActivePracticeSession,
        getPracticeSession: facade.getPracticeSession,
        now: () => TRACE_NOW + 1_000,
        createId: () => 'ipc-session',
      });
      const session = await sessionService.start({
        planId: bundle.plan.id,
        planVersionId: bundle.version.id,
        practiceMode: 'scheduled',
        orderedCardIds: initialItems.map(item => item.cardId),
        orderedQueueItems: initialItems.map(item => ({
          id: item.id,
          cardId: item.cardId,
          practiceMode: item.practiceMode ?? 'scheduled',
          recommendation: item.recommendation,
        })),
      });
      const restoredSession = await sessionService.resume(bundle.plan.id);
      expect(restoredSession).toEqual(session);

      const card = await facade.getPracticeCard('card-1');
      expect(card?.questionText).toContain('Q1');
      const attempts = createAttemptService(facade, TRACE_NOW + 2_000);
      const draft = await attempts.openDraft({
        card: card!,
        planId: bundle.plan.id,
        planVersionId: bundle.version.id,
        practiceMode: 'scheduled',
      });
      const completed = await attempts.complete(
        await attempts.saveAnswer(draft, 'IPC 链路回答'),
        'again'
      );
      const advanced = await sessionService.advance(session, {
        newlyDueCardIds: [],
        completedAttempt: completed,
      });

      expect(advanced.queueItems).toHaveLength(6);
      expect(
        advanced.queueItems.filter(
          item =>
            item.cardId === 'card-1' &&
            item.practiceMode === 'reinforcement' &&
            item.sourceAttemptId === completed.id
        )
      ).toHaveLength(1);

      const reloaded = await loadReviewPlanProgress(facade, [bundle]);
      expect(reloaded.attempts).toHaveLength(1);
      expect(reloaded.memoryStates).toMatchObject([
        { cardId: 'card-1', version: 1 },
      ]);
      expect(reloaded.reviewLogs).toMatchObject([
        { cardId: 'card-1', attemptId: completed.id, rating: 'again' },
      ]);
    } finally {
      db.close();
      rmSync(directory, { recursive: true, force: true });
    }
  });
});
