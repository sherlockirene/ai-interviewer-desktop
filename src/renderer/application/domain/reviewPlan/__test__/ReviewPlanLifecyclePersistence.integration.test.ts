// 真实 SQLite 复习链路：创建、提交版本、生成队列、复习、断点恢复和重载。
import Database from 'better-sqlite3';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CardReviewMetadata } from 'renderer/application/domain/replay/review/types';
import type { ReviewPlanFacade } from 'renderer/facade/domain/ReviewPlanFacade';
import type { ReviewPlanVersionBundle } from 'shared/review-plan/types';
import { initializeReplayDatabase } from '../../../../../main/interviewReplay/replayDbInit';
import { createReviewPlanStore } from '../../../../../main/reviewPlan/ReviewPlanStore';
import { loadReviewPlanPageQueue, getActionableQueueItems } from '../ReviewPlanPageQueueService';
import { loadReviewPlanProgress } from '../ReviewPlanProgressLoader';
import { PracticeAttemptService } from '../PracticeAttemptService';
import { ReviewPracticeSessionService } from '../ReviewPracticeSessionService';
import {
  evaluateReviewPlanTrainingPath,
  settleReviewPlanExam,
} from '../ReviewPlanTrainingPath';
import {
  TRACE_NOW,
  createTraceBundle,
} from './reviewPlanLifecycleTraceFixture';

vi.mock('electron', () => ({
  app: { getPath: vi.fn(() => '/mock/userData') },
}));

const TEST_NOW = TRACE_NOW;
const QUEUE_DATE = '2026-08-20';
const logger = {
  debug: () => undefined,
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined,
};

const openStoreWithCards = (cardCount: number) => {
  const directory = mkdtempSync(join(tmpdir(), 'review-plan-lifecycle-'));
  const dbPath = join(directory, 'review.sqlite');
  const db = new Database(dbPath);
  initializeReplayDatabase(db, logger);
  db.prepare(
    'INSERT INTO InterviewSessions (id, title, startedAt) VALUES (?, ?, ?)'
  ).run('session-real-chain', '真实链路测试面试', TEST_NOW - 86_400_000);
  const insertCard = db.prepare(
    `INSERT INTO Cards (
      cardId, interviewId, questionText, answerText, summary, createdAt,
      metadata, contentVersion
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (let index = 1; index <= cardCount; index += 1) {
    insertCard.run(
      `card-${index}`,
      'session-real-chain',
      `Q${index}：真实链路问题`,
      `Q${index}：参考答案`,
      `Q${index} 摘要`,
      TEST_NOW - 86_400_000 + index,
      JSON.stringify({
        review: {
          status: 'ready',
          keyPoints: [`Q${index} 要点`],
          explanation: `Q${index} 解释`,
        },
      }),
      1
    );
  }
  return {
    db,
    dbPath,
    directory,
    store: createReviewPlanStore({ logger, deps: { db } }),
  };
};

const commitInitialBundle = async (
  store: ReturnType<typeof createReviewPlanStore>,
  bundle: ReviewPlanVersionBundle
) => {
  await store.createPlan({
    ...bundle.plan,
    status: 'generating',
    currentVersionId: undefined,
  });
  return store.commitPlanVersion({
    planId: bundle.plan.id,
    version: bundle.version,
    stages: bundle.stages,
    cards: bundle.cards,
    newCardIntents: bundle.newCardIntents,
    nextPlanStatus: 'active',
    committedAt: TEST_NOW,
  });
};

const createAttemptService = (
  store: ReviewPlanFacade,
  completedAt = TEST_NOW + 1_000,
  idSeed = 'real-chain'
) => {
  let idSequence = 0;
  return new PracticeAttemptService({
    listPracticeAttempts: store.listPracticeAttempts,
    savePracticeAttempt: store.savePracticeAttempt,
    saveArtifact: store.saveArtifact,
    // 本测试不走 AI 评分；请求边界明确禁止被误调用。
    executeCardReview: async () => {
      throw new Error('ai-review-not-part-of-persistence-chain');
    },
    cancelAiRequest: () => undefined,
    resolveCardReviewIntensity: async () => 'standard',
    listCardMemoryStates: store.listCardMemoryStates,
    commitPracticeReview: store.commitPracticeReview,
    now: () => completedAt,
    createId: prefix => `${prefix}:${idSeed}:${++idSequence}`,
  });
};

const createAiReviewFixture = (
  score: number,
  cardId: string
): CardReviewMetadata =>
  ({
    version: 2,
    status: 'ready',
    inputCompleteness: 'with_candidate_answer',
    inputHash: `fixture:${cardId}`,
    intent: `${cardId} 的知识点`,
    expectedCapabilities: ['准确回答'],
    reviewFocus: `${cardId} 重点`,
    scoreProfile: { rubricVersion: 1, totalScore: score },
  }) as CardReviewMetadata;

const createSessionService = (store: ReviewPlanFacade) =>
  new ReviewPracticeSessionService({
    savePracticeSession: store.savePracticeSession,
    getActivePracticeSession: store.getActivePracticeSession,
    getPracticeSession: store.getPracticeSession,
    now: () => TEST_NOW + 2_000,
    createId: () => 'session:real-chain',
  });

describe('ReviewPlan real persistence lifecycle', () => {
  const openedDatabases: Database.Database[] = [];
  const openedDirectories: string[] = [];

  afterEach(() => {
    for (const db of openedDatabases.splice(0)) db.close();
    for (const directory of openedDirectories.splice(0))
      rmSync(directory, { recursive: true, force: true });
  });

  it('从真实计划提交到复习断点重载，保留队列、Attempt、FSRS 记忆和日志', async () => {
    const { db, dbPath, directory, store } = openStoreWithCards(5);
    openedDatabases.push(db);
    openedDirectories.push(directory);
    const bundle = await commitInitialBundle(
      store,
      createTraceBundle({
        planId: 'real-chain-plan',
        versionId: 'real-chain-version',
        cardCount: 5,
        durationDays: 6,
      })
    );

    const before = await loadReviewPlanProgress(store, [bundle]);
    const pageQueue = await loadReviewPlanPageQueue(
      store,
      [bundle],
      TEST_NOW,
      before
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
    expect(
      initialItems.every(item =>
        item.reasonCodes.includes('stage_priority') &&
        item.reasonCodes.includes('new_card') &&
        item.practiceMode === 'scheduled'
      )
    ).toBe(true);
    expect(await store.getDailyQueueSnapshot(QUEUE_DATE)).toEqual(
      pageQueue.queue
    );

    const sessionService = createSessionService(store);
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
    // 关闭原连接后用新连接恢复，验证不是同一进程内存对象的假恢复。
    db.close();
    openedDatabases.splice(openedDatabases.indexOf(db), 1);
    const reopenedDb = new Database(dbPath);
    openedDatabases.push(reopenedDb);
    const restoredStore = createReviewPlanStore({
      logger,
      deps: { db: reopenedDb },
    });
    const restoredSessionService = createSessionService(restoredStore);
    await expect(
      restoredSessionService.resume(bundle.plan.id)
    ).resolves.toEqual(session);

    const card = await restoredStore.getPracticeCard('card-1');
    expect(card?.questionText).toContain('Q1');
    const attemptService = createAttemptService(restoredStore);
    const draft = await attemptService.openDraft({
      card: card!,
      planId: bundle.plan.id,
      planVersionId: bundle.version.id,
      practiceMode: 'scheduled',
    });
    const answered = await attemptService.saveAnswer(draft, '我的 Q1 回答');
    const completed = await attemptService.complete(answered, 'again');
    expect(completed).toMatchObject({
      cardId: 'card-1',
      status: 'completed',
      practiceMode: 'scheduled',
      selfRating: 'again',
    });

    const advanced = await restoredSessionService.advance(session, {
      newlyDueCardIds: [],
      completedAttempt: completed,
    });
    expect(advanced.currentIndex).toBe(1);
    expect(advanced.queueItems).toHaveLength(6);
    expect(
      advanced.queueItems.filter(
        item =>
          item.cardId === 'card-1' &&
          item.practiceMode === 'reinforcement' &&
          item.sourceAttemptId === completed.id
      )
    ).toHaveLength(1);

    const after = await loadReviewPlanProgress(restoredStore, [bundle]);
    expect(after.attempts).toHaveLength(1);
    expect(after.attempts[0]).toMatchObject({
      id: completed.id,
      selfRating: 'again',
      status: 'completed',
    });
    expect(after.memoryStates).toHaveLength(1);
    expect(after.memoryStates[0]).toMatchObject({
      cardId: 'card-1',
      version: 1,
    });
    expect(after.reviewLogs).toHaveLength(1);
    expect(after.reviewLogs[0]).toMatchObject({
      cardId: 'card-1',
      attemptId: completed.id,
      rating: 'again',
    });
    const reloadedQueue = await loadReviewPlanPageQueue(
      restoredStore,
      [bundle],
      TEST_NOW + 3_000,
      after
    );
    expect(await restoredStore.getDailyQueueSnapshot(QUEUE_DATE)).toEqual(
      reloadedQueue.queue
    );
  });

  it.each([
    { cardCount: 5, durationDays: 3 },
    { cardCount: 15, durationDays: 7 },
    { cardCount: 30, durationDays: 14 },
  ])(
    '真实 SQLite 参数矩阵：$cardCount 张卡 / $durationDays 天创建后逐卡进入基线队列',
    async ({ cardCount, durationDays }) => {
      const { db, directory, store } = openStoreWithCards(cardCount);
      openedDatabases.push(db);
      openedDirectories.push(directory);
      const bundle = await commitInitialBundle(
        store,
        createTraceBundle({
          planId: `real-matrix-${cardCount}-${durationDays}`,
          versionId: `real-matrix-${cardCount}-${durationDays}-version`,
          cardCount,
          durationDays,
        })
      );

      const progress = await loadReviewPlanProgress(store, [bundle]);
      const pageQueue = await loadReviewPlanPageQueue(
        store,
        [bundle],
        TEST_NOW,
        progress
      );
      const currentItems = getActionableQueueItems(
        pageQueue.queue,
        bundle.plan.id
      );

      expect(currentItems).toHaveLength(cardCount);
      expect(new Set(currentItems.map(item => item.cardId))).toEqual(
        new Set(bundle.cards.map(card => card.cardId))
      );
      expect(
        currentItems.every(
          item =>
            item.reasonCodes.includes('new_card') &&
            item.reasonCodes.includes('stage_priority') &&
            item.practiceMode === 'scheduled' &&
            item.recommendation !== undefined
        )
      ).toBe(true);
      expect(pageQueue.queue.candidateCount).toBe(cardCount);
      expect(pageQueue.queue.items).toHaveLength(cardCount);
    }
  );

  it('真实 FSRS 练习与持久化 AI 评分共同决定重点强化卡和队列标签', async () => {
    const { db, directory, store } = openStoreWithCards(5);
    openedDatabases.push(db);
    openedDirectories.push(directory);
    const bundle = await commitInitialBundle(
      store,
      createTraceBundle({
        planId: 'real-score-plan',
        versionId: 'real-score-version',
        cardCount: 5,
        durationDays: 6,
      })
    );
    const attemptService = createAttemptService(store);
    for (let index = 1; index <= 5; index += 1) {
      const cardId = `card-${index}`;
      const card = await store.getPracticeCard(cardId);
      const draft = await attemptService.openDraft({
        card: card!,
        planId: bundle.plan.id,
        planVersionId: bundle.version.id,
        practiceMode: 'scheduled',
      });
      const artifactId = `artifact:${cardId}`;
      await store.saveArtifact({
        id: artifactId,
        kind: 'attempt_review',
        payload: createAiReviewFixture(index === 1 ? 40 : 90, cardId),
        inputFingerprint: `fixture:${cardId}`,
        createdAt: TEST_NOW,
      });
      const withReview = await store.savePracticeAttempt({
        ...draft,
        answerText: `${cardId} 回答`,
        aiReviewArtifactId: artifactId,
      });
      await attemptService.complete(withReview, 'good');
    }

    const progress = await loadReviewPlanProgress(store, [bundle]);
    expect(Object.values(progress.reviewsByAttemptId)).toHaveLength(5);
    expect(
      Object.values(progress.reviewsByAttemptId)
        .map(review => review.scoreProfile?.totalScore)
        .sort((left, right) => (left ?? 0) - (right ?? 0))
    ).toEqual([40, 90, 90, 90, 90]);
    const pageQueue = await loadReviewPlanPageQueue(
      store,
      [bundle],
      TEST_NOW,
      progress
    );
    const current = getActionableQueueItems(pageQueue.queue, bundle.plan.id);
    expect(current.map(item => item.cardId)).toEqual(['card-1']);
    expect(current[0]?.reasonCodes).toEqual([
      'stage_priority',
      'scheduled',
    ]);
    expect(current[0]?.practiceMode).toBe('reinforcement');
    expect(pageQueue.queue.items).toHaveLength(5);
    expect(
      pageQueue.queue.items
        .filter(item => item.cardId !== 'card-1')
        .every(item =>
          item.availability === 'later' &&
          item.reasonCodes.includes('scheduled') &&
          !item.reasonCodes.includes('stage_priority')
        )
    ).toBe(true);
  });

  it.each(['again', 'hard', 'good', 'easy'] as const)(
    '正式复习自评“%s”经过真实服务写入对应 FSRS 迁移',
    async rating => {
      const { db, directory, store } = openStoreWithCards(1);
      openedDatabases.push(db);
      openedDirectories.push(directory);
      const bundle = await commitInitialBundle(
        store,
        createTraceBundle({
          planId: `real-fsrs-${rating}`,
          versionId: `real-fsrs-${rating}-version`,
          cardCount: 1,
          durationDays: 3,
        })
      );
      const attemptService = createAttemptService(store);
      const card = await store.getPracticeCard('card-1');
      const draft = await attemptService.openDraft({
        card: card!,
        planId: bundle.plan.id,
        planVersionId: bundle.version.id,
        practiceMode: 'scheduled',
      });
      const completed = await attemptService.complete(
        await attemptService.saveAnswer(draft, `回答 ${rating}`),
        rating
      );
      const [memory] = await store.listCardMemoryStates(['card-1']);
      const [log] = await store.listCardReviewLogs(['card-1']);
      expect(completed).toMatchObject({
        status: 'completed',
        selfRating: rating,
      });
      expect(memory).toMatchObject({ cardId: 'card-1', version: 1 });
      expect(memory?.dueAt).toBeGreaterThan(completed.completedAt ?? TEST_NOW);
      expect(log).toMatchObject({
        cardId: 'card-1',
        attemptId: completed.id,
        rating,
      });
    }
  );

  it('真实考试结算失败只补强失败卡，修复后重新锁定全卡考试', async () => {
    const { db, directory, store } = openStoreWithCards(5);
    openedDatabases.push(db);
    openedDirectories.push(directory);
    const bundle = await commitInitialBundle(
      store,
      createTraceBundle({
        planId: 'real-exam-plan',
        versionId: 'real-exam-version',
        cardCount: 5,
        durationDays: 6,
      })
    );
    const attemptService = createAttemptService(store);
    for (let index = 1; index <= 5; index += 1) {
      const cardId = `card-${index}`;
      const card = await store.getPracticeCard(cardId);
      const draft = await attemptService.openDraft({
        card: card!,
        planId: bundle.plan.id,
        planVersionId: bundle.version.id,
        practiceMode: 'scheduled',
      });
      const artifactId = `exam-artifact:${cardId}`;
      await store.saveArtifact({
        id: artifactId,
        kind: 'attempt_review',
        payload: createAiReviewFixture(90, cardId),
        inputFingerprint: `exam-fixture:${cardId}`,
        createdAt: TEST_NOW,
      });
      await attemptService.complete(
        await store.savePracticeAttempt({
          ...draft,
          answerText: `${cardId} 回答`,
          aiReviewArtifactId: artifactId,
        }),
        'good'
      );
    }
    const beforeExam = await loadReviewPlanProgress(store, [bundle]);
    const initialPath = evaluateReviewPlanTrainingPath({
      bundle,
      attempts: beforeExam.attempts,
      reviewsByAttemptId: beforeExam.reviewsByAttemptId,
      reviewLogs: beforeExam.reviewLogs,
      evaluatedAt: TEST_NOW,
    });
    expect(initialPath).toMatchObject({
      stage: 'exam',
      action: 'exam',
      examCardIds: ['card-1', 'card-2', 'card-3', 'card-4', 'card-5'],
    });

    const failedExam = settleReviewPlanExam({
      examId: 'real-exam-failed',
      completedAt: TEST_NOW + 5_000,
      examCardIds: bundle.cards.map(card => card.cardId),
      planCardIds: bundle.cards.map(card => card.cardId),
      highPriorityCardIds: bundle.cards
        .filter(card => card.priority === 'high')
        .map(card => card.cardId),
      results: bundle.cards.map(card => ({
        cardId: card.cardId,
        passed: card.cardId !== 'card-2',
      })),
    });
    await store.saveExamResult(bundle.plan.id, bundle.version.id, failedExam);
    const failedProgress = await loadReviewPlanProgress(store, [bundle]);
    const failedPath = evaluateReviewPlanTrainingPath({
      bundle,
      attempts: failedProgress.attempts,
      reviewsByAttemptId: failedProgress.reviewsByAttemptId,
      reviewLogs: failedProgress.reviewLogs,
      examResults: failedProgress.examResultsByPlanId[bundle.plan.id],
      evaluatedAt: TEST_NOW + 6_000,
    });
    expect(failedPath).toMatchObject({
      stage: 'focus',
      action: 'practice',
      focusCardIds: ['card-2'],
    });
    const failedQueue = await loadReviewPlanPageQueue(
      store,
      [bundle],
      TEST_NOW + 6_000,
      failedProgress
    );
    const failedNow = getActionableQueueItems(
      failedQueue.queue,
      bundle.plan.id
    );
    expect(failedNow.map(item => item.cardId)).toEqual(['card-2']);
    expect(failedNow[0]?.reasonCodes).toEqual([
      'exam_failed',
      'stage_priority',
      'scheduled',
    ]);
    expect(failedNow[0]?.practiceMode).toBe('reinforcement');

    const failedCard = await store.getPracticeCard('card-2');
    const recoveryService = createAttemptService(
      store,
      TEST_NOW + 8_000,
      'recovery'
    );
    const recoveryDraft = await recoveryService.openDraft({
      card: failedCard!,
      planId: bundle.plan.id,
      planVersionId: bundle.version.id,
      practiceMode: 'reinforcement',
    });
    await recoveryService.complete(
      await recoveryService.saveAnswer(recoveryDraft, '修复后的回答'),
      'good'
    );
    const recoveredProgress = await loadReviewPlanProgress(store, [bundle]);
    const recoveredPath = evaluateReviewPlanTrainingPath({
      bundle,
      attempts: recoveredProgress.attempts,
      reviewsByAttemptId: recoveredProgress.reviewsByAttemptId,
      reviewLogs: recoveredProgress.reviewLogs,
      examResults: recoveredProgress.examResultsByPlanId[bundle.plan.id],
      evaluatedAt: TEST_NOW + 7_000,
    });
    expect(recoveredPath).toMatchObject({
      stage: 'exam',
      action: 'exam',
      examCardIds: ['card-1', 'card-2', 'card-3', 'card-4', 'card-5'],
    });
    expect(
      recoveredPath.examCardIds
    ).toHaveLength(bundle.cards.length);
  });
});
