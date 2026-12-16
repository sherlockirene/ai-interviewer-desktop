// Unit tests for InterviewReplayStore SQLite persistence.
import Database from 'better-sqlite3';
import { describe, expect, it, vi } from 'vitest';

vi.mock('electron', () => ({
  app: {
    getPath: vi.fn(() => '/mock/userData'),
  },
}));

import { createInterviewReplayStore } from '../InterviewReplayStore';
import { initializeReviewPlanDatabase } from '../../reviewPlan/reviewPlanDbInit';
import { createAiTaskDeliveryContext } from '../../../renderer/application/flows/ai/aiTaskOutcome';
import { createAiTaskLifecycle } from '../../../renderer/application/flows/ai/aiTaskLifecycle';

const createStore = (
  /** 测试注入的物理音频删除器，用于验证卡片删除边界。 */
  deleteAudioFile?: (path: string) => Promise<void>
) => {
  const db = new Database(':memory:');
  const logger = {
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  };
  return {
    db,
    logger,
    store: createInterviewReplayStore({
      logger,
      deps: { db, deleteAudioFile },
    }),
  };
};

/** 测试用的 AI 提交身份；版本越大表示同一作用域的请求越新。 */
type TestAiTaskCommitContext = {
  scopeKey: string;
  requestVersion: number;
};

describe('createInterviewReplayStore', () => {
  it('按当前卡片读取同一会话此前的完整短期上下文，不受最近页面和其他会话影响', async () => {
    const { store } = createStore();
    await store.upsertSession({ id: 's1', title: '面试一', startedAt: 1 });
    await store.upsertSession({ id: 's2', title: '面试二', startedAt: 1 });
    for (const [cardId, interviewId, createdAt, summary] of [
      ['a', 's1', 1, '摘要一'],
      ['b', 's1', 2, '摘要二'],
      ['c', 's1', 2, '摘要三'],
      ['d', 's1', 3, '后续摘要'],
      ['foreign', 's2', 1, '其他会话'],
    ] as const) {
      await store.upsertCard({
        cardId,
        interviewId,
        createdAt,
        questionText: cardId,
        summary,
      });
    }
    const result = await store.listContextCardsBefore('s1', 'c', 2);
    expect(result.map(card => [card.cardId, card.summary])).toEqual([
      ['a', '摘要一'],
      ['b', '摘要二'],
    ]);
    await expect(store.listContextCardsBefore('s2', 'c', 2)).rejects.toThrow('context_target_unavailable');
    await expect(
      store.listContextCardsBefore('s1', 'missing', 2)
    ).rejects.toThrow('context_target_unavailable');
    await expect(store.listContextCardsBefore('s1', 'a', 2)).resolves.toEqual([]);
  });

  it('历史部分答案没有字段完成证据时只提供问题', async () => {
    const { store } = createStore();
    await store.upsertSession({ id: 's', title: '面试', startedAt: 1 });
    await store.upsertCard({
      cardId: 'a',
      interviewId: 's',
      createdAt: 1,
      questionText: '问题',
      summary: '可能截断',
      metadata: { answerStatus: 'partial' },
    });
    await store.upsertCard({
      cardId: 'b',
      interviewId: 's',
      createdAt: 2,
      questionText: '下一题',
    });
    const history = await store.listContextCardsBefore('s', 'b', 1);
    expect(history[0]).toMatchObject({ questionText: '问题' });
    expect(history[0].summary).toBeUndefined();
  });

  it('超过界面分页的历史仍按卡片边界读取并遵守 30 轮上限', async () => {
    const { store } = createStore();
    await store.upsertSession({ id: 's', title: '面试', startedAt: 1 });
    for (let index = 0; index < 70; index += 1) {
      await store.upsertCard({
        cardId: `c${index}`,
        interviewId: 's',
        createdAt: index,
        questionText: `问题${index}`,
      });
    }
    const cards = await store.listContextCardsBefore('s', 'c65', 100);
    expect(cards).toHaveLength(30);
    expect(cards[0].cardId).toBe('c35');
    expect(cards[29].cardId).toBe('c64');
  });
  it('stores and lists sessions', async () => {
    const { store } = createStore();
    await store.upsertSession({
      id: 'session-1',
      title: 'Interview',
      startedAt: 10,
    });
    await store.upsertSession({
      id: 'session-2',
      title: 'Other',
      startedAt: 20,
    });

    const sessions = await store.listSessions({ order: 'asc' });

    expect(sessions[0].id).toBe('session-1');
    expect(sessions[1].id).toBe('session-2');
  });

  it('updates and deletes sessions', async () => {
    const { store } = createStore();
    await store.upsertSession({
      id: 'session-1',
      title: 'Interview',
      startedAt: 10,
    });

    const updated = await store.updateSession('session-1', {
      title: 'Updated',
    });

    expect(updated?.title).toBe('Updated');

    const deleted = await store.deleteSession('session-1');
    const sessions = await store.listSessions();

    expect(deleted).toBe(true);
    expect(sessions).toHaveLength(0);
  });

  it('rejects an older AI session result after a newer result is persisted', async () => {
    const { store } = createStore();
    await store.upsertSession({
      id: 'session-1',
      title: 'Interview',
      startedAt: 10,
    });
    const updateSession = store.updateSession as unknown as (
      id: string,
      patch: Parameters<typeof store.updateSession>[1],
      commitContext: TestAiTaskCommitContext
    ) => Promise<Awaited<ReturnType<typeof store.updateSession>>>;

    await updateSession(
      'session-1',
      { metadata: { source: 'new-result' } },
      { scopeKey: 'context:session-1', requestVersion: 2 }
    );
    const staleResult = await updateSession(
      'session-1',
      { metadata: { source: 'old-result' } },
      { scopeKey: 'context:session-1', requestVersion: 1 }
    );

    expect(staleResult).toBeNull();
    await expect(store.getSession('session-1')).resolves.toMatchObject({
      metadata: { source: 'new-result' },
    });
  });

  it('keeps AI commit versions isolated by scope', async () => {
    const { store } = createStore();
    await store.upsertSession({
      id: 'session-1',
      title: 'Interview',
      startedAt: 10,
    });
    const updateSession = store.updateSession as unknown as (
      id: string,
      patch: Parameters<typeof store.updateSession>[1],
      commitContext: TestAiTaskCommitContext
    ) => Promise<Awaited<ReturnType<typeof store.updateSession>>>;

    await updateSession(
      'session-1',
      { metadata: { source: 'context' } },
      { scopeKey: 'context:session-1', requestVersion: 1 }
    );
    const reviewResult = await updateSession(
      'session-1',
      { metadata: { source: 'review' } },
      { scopeKey: 'review:session-1', requestVersion: 1 }
    );

    expect(reviewResult).not.toBeNull();
    await expect(store.getSession('session-1')).resolves.toMatchObject({
      metadata: { source: 'review' },
    });
  });

  it('stores and searches cards', async () => {
    const { store } = createStore();
    await store.upsertSession({
      id: 'session-1',
      title: 'Interview',
      startedAt: 10,
    });
    await store.upsertCard({
      cardId: 'card-1',
      interviewId: 'session-1',
      questionText: 'How to scale?',
      answerText: 'Cache and shard.',
      createdAt: 1,
    });
    await store.upsertCard({
      cardId: 'card-2',
      interviewId: 'session-1',
      questionText: 'Design a queue.',
      answerText: 'Use visibility timeout.',
      createdAt: 2,
    });

    const cards = await store.listCards('session-1', { query: 'queue' });

    expect(cards).toHaveLength(1);
    expect(cards[0].cardId).toBe('card-2');
  });

  it('往返保存并读取 AI 结果的模型、token 用量和性能数据', async () => {
    const { store } = createStore();
    await store.upsertSession({
      id: 'session-1',
      title: 'Interview',
      startedAt: 10,
    });
    /** 中文：一次 Provider 无关的最终 AI 结果元数据。 */
    const performance = {
      totalDurationMs: 8621,
      firstTokenLatencyMs: 923.22,
      streamDeltaCount: 136,
      streamFallbackOccurred: false,
    };

    await store.upsertCard({
      cardId: 'card-1',
      interviewId: 'session-1',
      questionText: '问题',
      summary: '摘要',
      keyPoints: ['要点'],
      explanation: '解释',
      reasoning: '推理',
      createdAt: 1,
      provider: { id: 'deepseek', displayName: 'DeepSeek' },
      model: 'deepseek-flash',
      finalTokenUsage: { input: 352, output: 2000 },
      metadata: { contextUsage: { interviewContext: true, shortTermTurns: 1, knowledgeChunks: 1, details: { shortTerm: [{ question: '前题', answer: '前答' }], knowledge: [{ content: '补齐后的片段', source: '文档.md', score: 0.767, contextExpanded: true }] }, estimatedTokens: { system: 1, question: 2, interview: 3, shortTerm: 4, knowledge: 5 } } },
      performance,
    });

    await expect(
      store.getCardDetail('session-1', 'card-1')
    ).resolves.toMatchObject({
      summary: '摘要',
      keyPoints: ['要点'],
      explanation: '解释',
      reasoning: '推理',
      provider: { id: 'deepseek', displayName: 'DeepSeek' },
      model: 'deepseek-flash',
      finalTokenUsage: { input: 352, output: 2000 },
      metadata: { contextUsage: { interviewContext: true, shortTermTurns: 1, knowledgeChunks: 1, details: { shortTerm: [{ question: '前题', answer: '前答' }], knowledge: [{ content: '补齐后的片段', source: '文档.md', score: 0.767, contextExpanded: true }] }, estimatedTokens: { system: 1, question: 2, interview: 3, shortTerm: 4, knowledge: 5 } } },
      performance,
    });
  });

  it('updates cards', async () => {
    const { store } = createStore();
    await store.upsertSession({
      id: 'session-1',
      title: 'Interview',
      startedAt: 10,
    });
    await store.upsertCard({
      cardId: 'card-1',
      interviewId: 'session-1',
      questionText: 'Question',
      createdAt: 1,
    });

    const updated = await store.updateCard('session-1', 'card-1', {
      questionText: 'Updated question',
      model: 'deepseek-flash',
      performance: {
        totalDurationMs: 100,
        streamDeltaCount: 2,
        streamFallbackOccurred: false,
      },
    });

    expect(updated).toMatchObject({
      questionText: 'Updated question',
      model: 'deepseek-flash',
      performance: {
        totalDurationMs: 100,
        streamDeltaCount: 2,
        streamFallbackOccurred: false,
      },
    });
  });

  it('rejects an older AI card result after a newer result is persisted', async () => {
    const { store } = createStore();
    await store.upsertSession({
      id: 'session-1',
      title: 'Interview',
      startedAt: 10,
    });
    await store.upsertCard({
      cardId: 'card-1',
      interviewId: 'session-1',
      questionText: 'Question',
      createdAt: 1,
    });
    const updateCard = store.updateCard as unknown as (
      interviewId: string,
      cardId: string,
      patch: Parameters<typeof store.updateCard>[2],
      commitContext: TestAiTaskCommitContext
    ) => Promise<Awaited<ReturnType<typeof store.updateCard>>>;

    await updateCard(
      'session-1',
      'card-1',
      { answerText: '新回答' },
      { scopeKey: 'qa:card-1', requestVersion: 2 }
    );
    const staleResult = await updateCard(
      'session-1',
      'card-1',
      { answerText: '旧回答' },
      { scopeKey: 'qa:card-1', requestVersion: 1 }
    );

    expect(staleResult).toBeNull();
    await expect(store.listCards('session-1')).resolves.toMatchObject([
      expect.objectContaining({ answerText: '新回答' }),
    ]);
  });

  it('rejects an older AI card upsert after a newer result is persisted', async () => {
    const { store } = createStore();
    await store.upsertSession({
      id: 'session-1',
      title: 'Interview',
      startedAt: 10,
    });
    const upsertCard = store.upsertCard as unknown as (
      input: Parameters<typeof store.upsertCard>[0],
      commitContext: TestAiTaskCommitContext
    ) => Promise<Awaited<ReturnType<typeof store.upsertCard>> | null>;

    await upsertCard(
      {
        cardId: 'card-versioned',
        interviewId: 'session-1',
        questionText: 'Question',
        answerText: '新回答',
        createdAt: 1,
      },
      { scopeKey: 'qa:card-versioned', requestVersion: 2 }
    );
    await expect(
      upsertCard(
        {
          cardId: 'card-versioned',
          interviewId: 'session-1',
          questionText: 'Question',
          answerText: '旧回答',
          createdAt: 1,
        },
        { scopeKey: 'qa:card-versioned', requestVersion: 1 }
      )
    ).rejects.toThrow('interview_ai_result_superseded');
    await expect(store.listCards('session-1')).resolves.toMatchObject([
      expect.objectContaining({ answerText: '新回答' }),
    ]);
  });

  it('接受新进程提交的版本，不被旧进程的小 requestId 阻塞', async () => {
    const { store } = createStore();
    await store.upsertSession({
      id: 'session-1',
      title: 'Interview',
      startedAt: 10,
    });
    await store.upsertCard({
      cardId: 'card-1',
      interviewId: 'session-1',
      questionText: 'Question',
      createdAt: 1,
    });
    const updateCard = store.updateCard as unknown as (
      interviewId: string,
      cardId: string,
      patch: Parameters<typeof store.updateCard>[2],
      commitContext: TestAiTaskCommitContext
    ) => Promise<Awaited<ReturnType<typeof store.updateCard>>>;

    await updateCard(
      'session-1',
      'card-1',
      { metadata: { source: 'previous-process' } },
      { scopeKey: 'replay-card-review:session-1:card-1', requestVersion: 3 }
    );
    const newProcessLifecycle = createAiTaskLifecycle({
      taskType: 'replay-card-review',
      requestId: 1,
      scopeKey: 'replay-card-review:session-1:card-1',
      cancelPolicy: 'supersede',
    });
    const newProcessCommitContext =
      createAiTaskDeliveryContext(newProcessLifecycle).commitContext;

    const updated = await updateCard(
      'session-1',
      'card-1',
      { metadata: { source: 'new-process' } },
      newProcessCommitContext as TestAiTaskCommitContext
    );

    expect(updated).not.toBeNull();
    await expect(
      store.getCardDetail('session-1', 'card-1')
    ).resolves.toMatchObject({
      metadata: { source: 'new-process' },
    });
  });

  it('does not overwrite an existing card when retrying the same source draft', async () => {
    const { store } = createStore();
    await store.upsertSession({
      id: 'session-1',
      title: 'Interview',
      startedAt: 10,
    });
    const retryInput = {
      cardId: 'next-draft-1',
      interviewId: 'session-1',
      questionText: '模型生成的下一题',
      summary: '模型摘要',
      createdAt: 20,
      metadata: {
        sourceDraftId: 'draft-1',
        sourceCardId: 'card-1',
      },
    };
    await store.upsertCard(retryInput);
    await store.updateCard('session-1', 'next-draft-1', {
      questionText: '用户修改后的下一题',
      summary: '用户修改后的摘要',
    });

    const retried = await store.upsertCard(retryInput);

    expect(retried).toMatchObject({
      questionText: '用户修改后的下一题',
      summary: '用户修改后的摘要',
      metadata: expect.objectContaining({ sourceDraftId: 'draft-1' }),
    });
    await expect(
      store.getCardDetail('session-1', 'next-draft-1')
    ).resolves.toMatchObject({
      summary: '用户修改后的摘要',
    });
  });

  it('returns persisted replay metadata in card list items', async () => {
    const { store } = createStore();
    await store.upsertSession({
      id: 'session-1',
      title: 'Interview',
      startedAt: 10,
    });
    await store.upsertCard({
      cardId: 'card-1',
      interviewId: 'session-1',
      questionText: 'Question',
      createdAt: 1,
      metadata: {
        candidateAnswerText: '实际回答',
        review: {
          version: 1,
          status: 'ready',
          inputCompleteness: 'with_candidate_answer',
          inputHash: 'hash-1',
          intent: '考察表达',
          expectedCapabilities: ['沟通'],
          reviewFocus: '结构化表达',
          priority: 'high',
        },
      },
    });

    const cards = await store.listCards('session-1');

    expect(cards[0].metadata).toMatchObject({
      candidateAnswerText: '实际回答',
      review: expect.objectContaining({
        status: 'ready',
        intent: '考察表达',
      }),
    });
  });

  it('round-trips a ready next-question draft with an empty rationale', async () => {
    const { store } = createStore();
    await store.upsertSession({
      id: 'session-1',
      title: 'Interview',
      startedAt: 10,
    });
    await store.upsertCard({
      cardId: 'card-1',
      interviewId: 'session-1',
      questionText: '解释 useMemo',
      createdAt: 1,
      metadata: { candidateAnswerText: 'useMemo 可以缓存计算。' },
    });

    await store.updateCard('session-1', 'card-1', {
      metadata: {
        nextQuestionDraft: {
          status: 'ready',
          sourceCardId: 'card-1',
          questionText: 'useMemo 和 React.memo 有什么区别？',
          referenceAnswer: {
            summary: '缓存值与缓存组件渲染不同',
            keyPoints: ['useMemo', 'React.memo'],
            explanation: '二者优化对象不同',
          },
          rationale: '',
          createdAt: 100,
          updatedAt: 100,
        },
      },
    });

    const liteCards = await store.listCardsLite('session-1');
    const detail = await store.getCardDetail('session-1', 'card-1');
    const expectedDraft = {
      status: 'ready',
      sourceCardId: 'card-1',
      questionText: 'useMemo 和 React.memo 有什么区别？',
      referenceAnswer: {
        summary: '缓存值与缓存组件渲染不同',
        keyPoints: ['useMemo', 'React.memo'],
        explanation: '二者优化对象不同',
      },
      rationale: '',
      createdAt: 100,
      updatedAt: 100,
    };

    expect(liteCards[0].metadata).toMatchObject({
      candidateAnswerText: 'useMemo 可以缓存计算。',
      nextQuestionDraft: expectedDraft,
    });
    expect(detail?.metadata).toMatchObject({
      candidateAnswerText: 'useMemo 可以缓存计算。',
      nextQuestionDraft: expectedDraft,
    });
  });

  it('deletes one card scoped by interview id', async () => {
    const { store } = createStore();
    await store.upsertSession({
      id: 'session-1',
      title: 'One',
      startedAt: 1,
    });
    await store.upsertSession({
      id: 'session-2',
      title: 'Two',
      startedAt: 2,
    });
    await store.upsertCard({
      cardId: 'card-1',
      interviewId: 'session-1',
      questionText: 'Delete me',
      createdAt: 1,
    });
    await store.upsertCard({
      cardId: 'card-2',
      interviewId: 'session-2',
      questionText: 'Keep me',
      createdAt: 2,
    });

    const deleted = await store.deleteCard('session-1', 'card-1');

    expect(deleted).toBe(true);
    expect(await store.getCardDetail('session-1', 'card-1')).toBeNull();
    expect(await store.countCards('session-1')).toBe(0);
    expect(await store.countCards('session-2')).toBe(1);
  });

  it('returns false when deleting a missing card', async () => {
    const { store } = createStore();
    await store.upsertSession({
      id: 'session-1',
      title: 'One',
      startedAt: 1,
    });

    await expect(store.deleteCard('session-1', 'missing')).resolves.toBe(false);
  });

  it('计划引用的卡片删除后保留无内容墓碑和计划历史关系', async () => {
    const { db, logger, store } = createStore();
    initializeReviewPlanDatabase(db, logger);
    await store.upsertSession({
      id: 'session-1',
      title: 'One',
      startedAt: 1,
    });
    await store.upsertCard({
      cardId: 'card-1',
      interviewId: 'session-1',
      questionText: '需要长期复习的问题',
      createdAt: 2,
    });
    db.prepare(
      `INSERT INTO ReviewPlans (
        id, status, graphSchemaVersion, createdAt, updatedAt
      ) VALUES (?, ?, ?, ?, ?)`
    ).run('plan-1', 'active', 1, 3, 3);
    db.prepare(
      `INSERT INTO ReviewPlanVersions (
        id, planId, versionNumber, title, goal, rationale, durationDays,
        dailyMinutes, intensity, successCriteria, createdBy, createdAt
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      'version-1',
      'plan-1',
      1,
      '计划',
      '目标',
      '依据',
      7,
      20,
      'standard',
      '[]',
      'ai',
      4
    );
    db.prepare(
      `INSERT INTO ReviewPlanStages (
        id, planVersionId, stageOrder, title, objective, focusAreas,
        successCriteria, kind
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run('stage-1', 'version-1', 1, '阶段', '目标', '[]', '[]', 'main');
    db.prepare(
      `INSERT INTO ReviewPlanCards (
        planVersionId, stageId, cardId, priority, reason, source
      ) VALUES (?, ?, ?, ?, ?, ?)`
    ).run(
      'version-1',
      'stage-1',
      'card-1',
      'high',
      '关键弱项',
      'existing_card'
    );

    await expect(store.deleteCard('session-1', 'card-1')).resolves.toBe(true);

    expect(await store.listCards('session-1')).toEqual([]);
    expect(await store.listCardsLite('session-1')).toEqual([]);
    expect(await store.countCards('session-1')).toBe(0);
    const persisted = db
      .prepare('SELECT interviewId, archivedAt FROM Cards WHERE cardId = ?')
      .get('card-1') as {
      interviewId: string | null;
      archivedAt: number | null;
    };
    const reference = db
      .prepare('SELECT cardId FROM ReviewPlanCards WHERE cardId = ?')
      .get('card-1');
    expect(persisted.interviewId).toBeNull();
    expect(persisted.archivedAt).toEqual(expect.any(Number));
    expect(reference).toEqual({ cardId: 'card-1' });
  });

  it('永久删除卡片内容、历次回答、音频、复盘和记忆但保留计划墓碑关系', async () => {
    const deleteAudioFile = vi.fn(async () => undefined);
    const { db, logger, store } = createStore(deleteAudioFile);
    initializeReviewPlanDatabase(db, logger);
    await store.upsertSession({
      id: 'session-1',
      title: 'One',
      startedAt: 1,
      metadata: {
        review: { status: 'ready', result: { summary: '整轮复盘' } },
        interviewerReview: { status: 'ready', result: { score: 80 } },
      },
    });
    await store.upsertCard({
      cardId: 'card-1',
      interviewId: 'session-1',
      questionText: '需要永久删除的问题',
      answerText: '参考答案',
      summary: '摘要',
      createdAt: 2,
      metadata: {
        candidateAnswerText: '实际回答',
        review: { status: 'ready', result: { score: 70 } },
        audioBindings: {
          questionSource: [
            { segmentId: 'q-1', storageRef: '/recordings/q-1.wav' },
          ],
          candidateAnswerSource: [],
        },
      },
    });
    db.prepare(
      `INSERT INTO ReviewPlans (
        id, status, graphSchemaVersion, createdAt, updatedAt
      ) VALUES (?, ?, ?, ?, ?)`
    ).run('plan-1', 'active', 1, 3, 3);
    db.prepare(
      `INSERT INTO ReviewPlanVersions (
        id, planId, versionNumber, title, goal, rationale, durationDays,
        dailyMinutes, intensity, successCriteria, createdBy, createdAt
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      'version-1',
      'plan-1',
      1,
      '计划',
      '目标',
      '依据',
      7,
      20,
      'standard',
      '[]',
      'ai',
      4
    );
    db.prepare(
      `INSERT INTO ReviewPlanStages (
        id, planVersionId, stageOrder, title, objective, focusAreas,
        successCriteria, kind
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run('stage-1', 'version-1', 1, '阶段', '目标', '[]', '[]', 'main');
    db.prepare(
      `INSERT INTO ReviewPlanCards (
        planVersionId, stageId, cardId, priority, reason, source
      ) VALUES (?, ?, ?, ?, ?, ?)`
    ).run(
      'version-1',
      'stage-1',
      'card-1',
      'high',
      '关键弱项',
      'existing_card'
    );
    db.prepare(
      `INSERT INTO ReviewPlanArtifacts (
        id, kind, payloadJson, inputFingerprint, createdAt
      ) VALUES (?, ?, ?, ?, ?)`
    ).run('artifact-review-1', 'attempt_review', '{}', 'fingerprint', 5);
    db.prepare(
      `INSERT INTO PracticeAttempts (
        id, cardId, answerText, audioBindings, aiReviewArtifactId,
        cardSnapshot, status, startedAt, completedAt
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      'attempt-1',
      'card-1',
      '历次回答',
      JSON.stringify([
        {
          segmentId: 'a-1',
          storageRef: '/recordings/a-1.wav',
        },
      ]),
      'artifact-review-1',
      JSON.stringify({ cardId: 'card-1', questionText: '旧问题' }),
      'completed',
      6,
      7
    );
    db.prepare(
      `INSERT INTO CardMemoryStates (cardId, stateJson, version)
       VALUES (?, ?, ?)`
    ).run('card-1', '{}', 1);
    db.prepare(
      `INSERT INTO CardReviewLogs (
        id, cardId, attemptId, logJson, reviewedAt
      ) VALUES (?, ?, ?, ?, ?)`
    ).run('log-1', 'card-1', 'attempt-1', '{}', 7);
    db.prepare(
      `INSERT INTO DailyQueueSnapshots (
        id, queueDate, snapshotJson, generatedAt
      ) VALUES (?, ?, ?, ?)`
    ).run(
      'queue-1',
      '2026-07-29',
      JSON.stringify({
        id: 'queue-1',
        queueDate: '2026-07-29',
        items: [
          { cardId: 'card-1', planIds: ['plan-1'] },
          { cardId: 'card-2', planIds: ['plan-1'] },
        ],
        generatedAt: 8,
        ruleVersion: 'test',
      }),
      8
    );

    await expect(store.deleteCard('session-1', 'card-1')).resolves.toBe(true);

    const tombstone = db
      .prepare('SELECT * FROM Cards WHERE cardId = ?')
      .get('card-1') as Record<string, unknown>;
    expect(tombstone).toMatchObject({
      interviewId: null,
      questionText: '',
      answerText: null,
      summary: null,
      metadata: null,
    });
    expect(tombstone.deletedAt).toEqual(expect.any(Number));
    expect(
      db
        .prepare('SELECT cardId FROM ReviewPlanCards WHERE cardId = ?')
        .get('card-1')
    ).toEqual({ cardId: 'card-1' });
    for (const table of [
      'PracticeAttempts',
      'CardMemoryStates',
      'CardReviewLogs',
    ]) {
      expect(
        db.prepare(`SELECT 1 FROM ${table} WHERE cardId = ?`).get('card-1')
      ).toBeUndefined();
    }
    expect(
      db
        .prepare('SELECT 1 FROM ReviewPlanArtifacts WHERE id = ?')
        .get('artifact-review-1')
    ).toBeUndefined();
    const queue = JSON.parse(
      String(
        (
          db
            .prepare(
              'SELECT snapshotJson FROM DailyQueueSnapshots WHERE id = ?'
            )
            .get('queue-1') as { snapshotJson: string }
        ).snapshotJson
      )
    ) as { items: Array<{ cardId: string }> };
    expect(queue.items.map(item => item.cardId)).toEqual(['card-2']);
    expect(deleteAudioFile).toHaveBeenCalledTimes(2);
    expect(deleteAudioFile).toHaveBeenCalledWith('/recordings/q-1.wav');
    expect(deleteAudioFile).toHaveBeenCalledWith('/recordings/a-1.wav');
  });

  it('物理音频删除失败时保留清理任务并在后续删除时重试', async () => {
    const deleteAudioFile = vi
      .fn<(path: string) => Promise<void>>()
      .mockRejectedValueOnce(new Error('disk busy'))
      .mockResolvedValue(undefined);
    const { db, store } = createStore(deleteAudioFile);
    await store.upsertSession({
      id: 'session-1',
      title: 'One',
      startedAt: 1,
    });
    for (const cardId of ['card-1', 'card-2']) {
      await store.upsertCard({
        cardId,
        interviewId: 'session-1',
        questionText: cardId,
        createdAt: 2,
        metadata: {
          audioBindings: {
            questionSource: [
              {
                segmentId: `${cardId}-audio`,
                storageRef: `/recordings/${cardId}.wav`,
              },
            ],
            candidateAnswerSource: [],
          },
        },
      });
    }

    await store.deleteCard('session-1', 'card-1');

    expect(
      db.prepare('SELECT path FROM PendingAudioFileDeletions').all()
    ).toEqual([{ path: '/recordings/card-1.wav' }]);

    await store.deleteCard('session-1', 'card-2');

    expect(
      db.prepare('SELECT path FROM PendingAudioFileDeletions').all()
    ).toEqual([]);
    expect(deleteAudioFile).toHaveBeenCalledWith('/recordings/card-1.wav');
    expect(deleteAudioFile).toHaveBeenCalledWith('/recordings/card-2.wav');
  });

  it('loads lite cards and detail by card id', async () => {
    const { store } = createStore();
    await store.upsertSession({
      id: 'session-1',
      title: 'Interview',
      startedAt: 10,
    });
    await store.upsertCard({
      cardId: 'card-1',
      interviewId: 'session-1',
      questionText: 'How to scale?',
      summary: 'Use cache',
      metadata: { answerStatus: 'partial', keyPoints: ['cache'] },
      inputImages: ['app://screenshots/session-1/shot-1.png'],
      createdAt: 1,
    });
    await store.upsertCard({
      cardId: 'card-2',
      interviewId: 'session-1',
      questionText: 'How to design failover?',
      summary: 'Use active-active replication',
      createdAt: 2,
    });

    const liteCards = await store.listCardsLite('session-1');
    expect(liteCards).toHaveLength(2);
    expect(liteCards[0]).toMatchObject({
      cardId: 'card-2',
      questionText: 'How to design failover?',
      answerStatus: 'done',
    });
    expect(liteCards[1]).toMatchObject({
      cardId: 'card-1',
      questionText: 'How to scale?',
      answerStatus: 'partial',
      inputImages: ['app://screenshots/session-1/shot-1.png'],
    });

    const detail = await store.getCardDetail('session-1', 'card-1');
    expect(detail).toMatchObject({
      cardId: 'card-1',
      interviewId: 'session-1',
      summary: 'Use cache',
    });
    expect(detail?.metadata).toMatchObject({
      answerStatus: 'partial',
      keyPoints: ['cache'],
    });
  });

  it('preserves partial answer status when upserting card content later', async () => {
    const { store } = createStore();
    await store.upsertSession({
      id: 'session-1',
      title: 'Interview',
      startedAt: 10,
    });
    await store.upsertCard({
      cardId: 'card-1',
      interviewId: 'session-1',
      questionText: 'Question',
      summary: 'Partial summary',
      metadata: { answerStatus: 'partial' },
      createdAt: 1,
    });

    await store.upsertCard({
      cardId: 'card-1',
      interviewId: 'session-1',
      questionText: 'Question',
      summary: 'Partial summary updated',
      createdAt: 1,
    });

    const liteCards = await store.listCardsLite('session-1');
    const detail = await store.getCardDetail('session-1', 'card-1');

    expect(liteCards[0]).toMatchObject({
      cardId: 'card-1',
      answerStatus: 'partial',
    });
    expect(detail?.metadata).toMatchObject({
      answerStatus: 'partial',
    });
  });

  it('returns null for cancelled detail request id', async () => {
    const { store } = createStore();
    await store.upsertSession({
      id: 'session-1',
      title: 'Interview',
      startedAt: 10,
    });
    await store.upsertCard({
      cardId: 'card-1',
      interviewId: 'session-1',
      questionText: 'How to scale?',
      summary: 'Use cache',
      createdAt: 1,
    });

    await store.cancelCardDetail('req-1');
    const detail = await store.getCardDetail('session-1', 'card-1', 'req-1');
    expect(detail).toBeNull();

    const nextDetail = await store.getCardDetail(
      'session-1',
      'card-1',
      'req-2'
    );
    expect(nextDetail?.cardId).toBe('card-1');
  });
});
