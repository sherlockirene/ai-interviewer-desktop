// 复习计划 SQLite 真相源的版本、练习、记忆和恢复行为测试。
import Database from 'better-sqlite3';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import type {
  CardMemoryState,
  CommitReviewPlanVersionInput,
  DailyQueueSnapshot,
  PracticeAttempt,
  ReviewPlan,
  ReviewPlanArtifact,
  ReviewPlanGraphCheckpoint,
  ReviewPlanPendingPatchRecord,
  ReviewPlanGenerationJob,
  ReviewPlanEvaluation,
  StudyDirectionProposal,
} from 'shared/review-plan/types';
import type { ReviewPlanExamResult } from 'shared/review-plan/types';
import { initializeReplayDatabase } from '../../interviewReplay/replayDbInit';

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

/** 创建包含一张真实原子卡片的内存数据库。 */
const createStore = () => {
  const db = new Database(':memory:');
  initializeReplayDatabase(db, logger);
  db.prepare(
    'INSERT INTO InterviewSessions (id, title, startedAt) VALUES (?, ?, ?)'
  ).run('session-1', '后端模拟面试', 1);
  db.prepare(
    `INSERT INTO Cards (
      cardId, interviewId, questionText, answerText, summary, createdAt,
      metadata, contentVersion
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    'card-1',
    'session-1',
    '如何保证缓存一致性？',
    '先更新数据库，再删除缓存。',
    '缓存一致性',
    2,
    JSON.stringify({ review: { status: 'ready' } }),
    3
  );
  return { db, store: createReviewPlanStore({ logger, deps: { db } }) };
};

/** 创建一个生成态长期计划。 */
const plan = (/** 计划标识。 */ id: string): ReviewPlan => ({
  id,
  status: 'generating',
  graphSchemaVersion: 1,
  createdAt: 10,
  updatedAt: 10,
});

/** 创建可激活的完整版本提交。 */
const versionInput = (
  /** 所属计划标识。 */ planId: string,
  /** 版本标识。 */ versionId: string,
  /** 计划内版本序号。 */ versionNumber: number,
  /** 乐观锁读取的基础版本。 */ baseVersionId?: string
): CommitReviewPlanVersionInput => ({
  planId,
  expectedBaseVersionId: baseVersionId,
  version: {
    id: versionId,
    planId,
    versionNumber,
    baseVersionId,
    proposalArtifactId: 'artifact-plan-1',
    title: '缓存一致性补强',
    goal: '能够完整解释一致性窗口与失败补偿',
    rationale: '单卡复盘显示失败恢复说明不足',
    durationDays: 14,
    dailyMinutes: 25,
    intensity: 'standard',
    successCriteria: [{ type: 'minimum_attempts', count: 3 }],
    createdBy: 'ai',
    createdAt: 20 + versionNumber,
  },
  stages: [
    {
      id: `${versionId}-stage-1`,
      planVersionId: versionId,
      order: 1,
      title: '一致性基础',
      objective: '明确失败窗口和补偿路径',
      focusAreas: ['一致性窗口', '失败补偿'],
      successCriteria: [{ type: 'minimum_attempts', count: 2 }],
      kind: 'main',
    },
  ],
  cards: [
    {
      planVersionId: versionId,
      stageId: `${versionId}-stage-1`,
      cardId: 'card-1',
      priority: 'high',
      reason: '当前最主要的证据缺口',
      source: 'existing_card',
      baselineScore: 52,
    },
  ],
  newCardIntents: [],
  nextPlanStatus: 'active',
  committedAt: 30 + versionNumber,
});

/** 创建一条可持久化的整轮复盘方向提案。 */
const directionProposal = (): StudyDirectionProposal => ({
  id: 'direction-1',
  source: {
    kind: 'session_review',
    sessionId: 'session-1',
    reviewFingerprint: 'review-fingerprint-1',
  },
  suggestion: {
    id: 'suggestion-1',
    title: '补强失败恢复表达',
    reason: '多道题缺少异常窗口与补偿机制说明',
    expectedOutcome: '能完整解释失败路径和恢复闭环',
    relatedEvidenceIds: ['E1'],
    focusDimensions: ['完整度', '可靠性'],
    priority: 'high',
  },
  relatedCardIds: ['card-1'],
  inputFingerprint: 'direction-fingerprint-1',
  status: 'available',
  createdAt: 11,
});

describe('createReviewPlanStore', () => {
  it('考试结果按标识幂等保存并兼容旧记录缺少通过率字段', async () => {
    const { db, store } = createStore();
    await store.createPlan(plan('plan-exam'));
    await store.commitPlanVersion(versionInput('plan-exam', 'version-exam', 1));
    const result: ReviewPlanExamResult = {
      id: 'exam-1',
      planVersionId: 'version-exam',
      attemptedCardIds: ['card-1'],
      passedCardIds: ['card-1'],
      failedCardIds: [],
      passRate: 1,
      minimumPassRate: 0.8,
      passed: true,
      completedAt: 50,
    };
    await expect(
      store.saveExamResult('plan-exam', 'version-exam', result)
    ).resolves.toEqual(result);
    await expect(
      store.saveExamResult('plan-exam', 'version-exam', result)
    ).resolves.toEqual(result);
    await expect(
      store.saveExamResult('plan-other', 'version-other', result)
    ).rejects.toThrow('review_plan_exam_result_conflict');
    await expect(store.listExamResults('plan-exam')).resolves.toEqual([result]);

    db.prepare(
      `INSERT INTO ReviewPlanExamResults
       (id, planId, planVersionId, resultJson, completedAt)
       VALUES (?, ?, ?, ?, ?)`
    ).run(
      'exam-legacy',
      'plan-exam',
      'version-exam',
      JSON.stringify({
        id: 'exam-legacy',
        attemptedCardIds: ['card-1'],
        passedCardIds: [],
        failedCardIds: ['card-1'],
        passed: false,
        completedAt: 40,
      }),
      40
    );
    await expect(store.listExamResults('plan-exam')).resolves.toEqual([
      expect.objectContaining({
        id: 'exam-legacy',
        planVersionId: 'version-exam',
        passRate: 0,
        minimumPassRate: 0.8,
        passed: false,
      }),
      result,
    ]);
  });

  it('调整补丁按计划恢复最新记录并保留已校验动作', async () => {
    const { store } = createStore();
    await store.createPlan(plan('plan-a'));
    await store.commitPlanVersion(versionInput('plan-a', 'version-a1', 1));
    const record: ReviewPlanPendingPatchRecord = {
      patch: {
        id: 'patch-1',
        planId: 'plan-a',
        baseVersionId: 'version-a1',
        proposalArtifactId: 'artifact-adjustment-1',
        summary: '提高失败恢复优先级',
        rationale: '连续困难',
        changeLevel: 'major',
        status: 'pending',
        errorCode: 'review_plan_stage_mapping_required',
        createdAt: 40,
      },
      validatedPatch: {
        summary: '提高失败恢复优先级',
        rationale: '连续困难',
        actions: [
          {
            kind: 'change_plan_contract',
            durationDays: 10,
          },
        ],
      },
    };

    await expect(store.savePendingPatch(record)).resolves.toEqual(record);
    await expect(store.getPendingPatch('patch-1')).resolves.toEqual(record);
    await expect(store.getLatestPendingPatch('plan-a')).resolves.toEqual(
      record
    );
    await store.saveArtifact({
      id: 'artifact-adjustment-1',
      kind: 'plan_adjustment',
      payload: {},
      inputFingerprint: 'adjustment-fingerprint-1',
      createdAt: 39,
    });
    await expect(
      store.getPendingPatchByInputFingerprint(
        'plan-a',
        'version-a1',
        'adjustment-fingerprint-1'
      )
    ).resolves.toEqual(record);

    const rejected = {
      ...record,
      patch: { ...record.patch, status: 'rejected' as const, resolvedAt: 50 },
    };
    await store.savePendingPatch(rejected);
    await expect(store.getPendingPatch('patch-1')).resolves.toEqual(rejected);
  });
  it('计划评估按输入指纹幂等保存并可在重启后恢复最新结果', async () => {
    const { db, store } = createStore();
    await store.createPlan(plan('plan-a'));
    await store.commitPlanVersion(versionInput('plan-a', 'version-a1', 1));
    const evaluation: ReviewPlanEvaluation = {
      id: 'evaluation-1',
      planId: 'plan-a',
      planVersionId: 'version-a1',
      windowStartAt: 40,
      windowEndAt: 50,
      evaluatedAttemptIds: [],
      diagnoses: [
        {
          id: 'queue-overload',
          title: '今日负担已触发顺延保护',
          detail: '有三张卡片已顺延。',
          tone: 'watch',
          source: 'scheduler',
          evidence: [
            {
              kind: 'metric',
              metricId: 'deferred_card_count',
              value: 3,
            },
          ],
        },
      ],
      triggerMode: 'automatic',
      triggerReasons: [
        {
          code: 'queue_overload',
          tone: 'watch',
          evidence: [
            {
              kind: 'metric',
              metricId: 'deferred_card_count',
              value: 3,
            },
          ],
        },
      ],
      aiStatus: 'not_requested',
      inputFingerprint: 'fingerprint-1',
      createdAt: 50,
    };

    await store.saveEvaluation(evaluation);
    await store.saveEvaluation({
      ...evaluation,
      aiStatus: 'ready',
      aiArtifactId: 'artifact-diagnosis-1',
    });
    await store.saveEvaluation({ ...evaluation, id: 'evaluation-duplicate' });
    await store.saveEvaluation({
      ...evaluation,
      id: 'evaluation-2',
      inputFingerprint: 'fingerprint-2',
      createdAt: 60,
    });

    const restored = createReviewPlanStore({ logger, deps: { db } });
    await expect(restored.getLatestEvaluation('plan-a')).resolves.toEqual({
      ...evaluation,
      id: 'evaluation-2',
      inputFingerprint: 'fingerprint-2',
      createdAt: 60,
    });
    expect(
      db
        .prepare('SELECT COUNT(*) AS count FROM ReviewPlanEvaluations')
        .get()
    ).toEqual({ count: 2 });
    const enhanced = db
      .prepare(
        'SELECT evaluationJson FROM ReviewPlanEvaluations WHERE planId = ? AND inputFingerprint = ?'
      )
      .get('plan-a', 'fingerprint-1') as { evaluationJson: string };
    expect(JSON.parse(enhanced.evaluationJson)).toEqual({
      ...evaluation,
      aiStatus: 'ready',
      aiArtifactId: 'artifact-diagnosis-1',
    });
  });

  it('持久化计划生成任务并可按更新时间恢复最新状态', async () => {
    const { db, store } = createStore();
    const job: ReviewPlanGenerationJob = {
      id: 'job-1',
      requestId: 'confirm-1',
      planId: 'plan-a',
      directionProposalId: 'direction-1',
      destination: { kind: 'new_plan' },
      cards: [
        {
          cardId: 'card-1',
          questionTitle: '缓存一致性',
          reviewFocus: '失败窗口',
          priority: 'high',
        },
      ],
      status: 'queued',
      attempt: 0,
      missingLabels: [],
      createdAt: 10,
      updatedAt: 10,
    };

    await store.saveGenerationJob(job);
    await store.saveGenerationJob({
      ...job,
      status: 'repairing',
      attempt: 1,
      missingLabels: ['训练阶段'],
      updatedAt: 20,
    });

    const restored = createReviewPlanStore({ logger, deps: { db } });
    await expect(restored.getGenerationJob('job-1')).resolves.toMatchObject({
      status: 'repairing',
      attempt: 1,
      missingLabels: ['训练阶段'],
    });
    await expect(restored.listGenerationJobs()).resolves.toEqual([
      expect.objectContaining({ id: 'job-1', updatedAt: 20 }),
    ]);
  });

  it('方向提案与 AI 产物可幂等保存并从同一数据库恢复', async () => {
    const { db, store } = createStore();
    const artifact: ReviewPlanArtifact = {
      id: 'artifact-plan-1',
      kind: 'plan_proposal',
      payload: { title: '缓存一致性补强', stages: [{ order: 1 }] },
      inputFingerprint: 'plan-fingerprint-1',
      createdAt: 12,
    };

    await store.saveStudyDirectionProposal(directionProposal());
    await store.saveArtifact(artifact);
    const restoredStore = createReviewPlanStore({ logger, deps: { db } });

    await expect(
      restoredStore.getStudyDirectionProposal('direction-1')
    ).resolves.toEqual(directionProposal());
    await expect(restoredStore.getArtifact('artifact-plan-1')).resolves.toEqual(
      artifact
    );
  });

  it('可恢复计划列表、当前完整版本并独立更新暂停状态', async () => {
    const { db, store } = createStore();
    await store.saveStudyDirectionProposal(directionProposal());
    await store.createPlan(plan('plan-a'));
    const input = versionInput('plan-a', 'version-a1', 1);
    input.version.directionProposalId = 'direction-1';
    await store.commitPlanVersion(input);

    const versionRow = db
      .prepare('SELECT proposalArtifactId FROM ReviewPlanVersions WHERE id = ?')
      .get('version-a1') as { proposalArtifactId: string };
    expect(versionRow.proposalArtifactId).toBe('artifact-plan-1');

    const restoredStore = createReviewPlanStore({ logger, deps: { db } });
    await expect(restoredStore.listPlans()).resolves.toEqual([
      expect.objectContaining({
        id: 'plan-a',
        status: 'active',
        currentVersionId: 'version-a1',
      }),
    ]);
    await expect(restoredStore.getCurrentPlanBundle('plan-a')).resolves.toEqual(
      expect.objectContaining({
        plan: expect.objectContaining({ id: 'plan-a' }),
        version: input.version,
        stages: input.stages,
        cards: input.cards,
        newCardIntents: [],
      })
    );
    await expect(
      restoredStore.updatePlanStatus('plan-a', 'paused', 99)
    ).resolves.toEqual(
      expect.objectContaining({
        id: 'plan-a',
        status: 'paused',
        currentVersionId: 'version-a1',
        updatedAt: 99,
      })
    );
  });

  it('重新读取当前版本时保留程序编译的阶段策略', async () => {
    const { db, store } = createStore();
    await store.createPlan(plan('plan-policy'));
    const input = versionInput('plan-policy', 'version-policy-1', 1);
    const policy = {
      policyVersion: 'stage-policy-v1' as const,
      template: 'baseline' as const,
      scope: 'all_cards' as const,
      minCoverage: 1,
      minMastery: 55,
      maxWeakCardRate: 1,
      minSpacedRecallCoverage: 0,
      requireRecentPassForRiskCards: false,
      provenance: 'system_policy' as const,
    };
    input.stages = input.stages.map(stage => ({ ...stage, policy }));

    await store.commitPlanVersion(input);

    const restored = await store.getCurrentPlanBundle('plan-policy');
    expect(restored?.stages[0]?.policy).toEqual(policy);
    db.close();
  });

  it('读取空策略列时继续按 legacy 读取', async () => {
    const { db, store } = createStore();
    await store.createPlan(plan('plan-policy-legacy'));
    await store.commitPlanVersion(
      versionInput('plan-policy-legacy', 'version-policy-legacy-1', 1)
    );

    await expect(
      store.getCurrentPlanBundle('plan-policy-legacy')
    ).resolves.toMatchObject({
      stages: [expect.objectContaining({ policy: undefined })],
    });
    db.close();
  });

  it('读取 malformed policyJson 时传播稳定 invalid 错误', async () => {
    const { db, store } = createStore();
    await store.createPlan(plan('plan-policy-invalid'));
    await store.commitPlanVersion(
      versionInput('plan-policy-invalid', 'version-policy-invalid-1', 1)
    );
    db.prepare('UPDATE ReviewPlanStages SET policyJson = ? WHERE id = ?').run(
      '{"raw-policy-value":',
      'version-policy-invalid-1-stage-1'
    );

    await expect(
      store.getCurrentPlanBundle('plan-policy-invalid')
    ).rejects.toMatchObject({
      code: 'review_plan_policy_invalid',
      planId: 'plan-policy-invalid',
      versionId: 'version-policy-invalid-1',
      stageId: 'version-policy-invalid-1-stage-1',
    });
    db.close();
  });

  it('读取未知 policyVersion 时传播稳定 unsupported 错误', async () => {
    const { db, store } = createStore();
    await store.createPlan(plan('plan-policy-unsupported'));
    await store.commitPlanVersion(
      versionInput('plan-policy-unsupported', 'version-policy-unsupported-1', 1)
    );
    db.prepare('UPDATE ReviewPlanStages SET policyJson = ? WHERE id = ?').run(
      JSON.stringify({ policyVersion: 'stage-policy-v2' }),
      'version-policy-unsupported-1-stage-1'
    );

    await expect(
      store.getCurrentPlanBundle('plan-policy-unsupported')
    ).rejects.toMatchObject({
      code: 'review_plan_policy_version_unsupported',
      planId: 'plan-policy-unsupported',
      versionId: 'version-policy-unsupported-1',
      stageId: 'version-policy-unsupported-1-stage-1',
    });
    db.close();
  });

  it('旧阶段表迁移后保留空策略列并继续允许 legacy 读取', () => {
    const db = new Database(':memory:');
    initializeReplayDatabase(db, logger);
    db.exec(`
      CREATE TABLE ReviewPlanStages (
        id TEXT PRIMARY KEY,
        planVersionId TEXT NOT NULL,
        stageOrder INTEGER NOT NULL,
        title TEXT NOT NULL,
        objective TEXT NOT NULL,
        focusAreas TEXT NOT NULL,
        successCriteria TEXT NOT NULL,
        kind TEXT NOT NULL,
        returnToStageId TEXT,
        maximumDurationDays INTEGER,
        UNIQUE(planVersionId, stageOrder)
      )
    `);

    createReviewPlanStore({ logger, deps: { db } });

    const columns = db
      .prepare('PRAGMA table_info(ReviewPlanStages)')
      .all() as Array<{ name: string }>;
    expect(columns.some(column => column.name === 'policyJson')).toBe(true);
    db.close();
  });

  it('归档计划默认隐藏并在恢复时回到归档前状态', async () => {
    const { store } = createStore();
    await store.createPlan(plan('plan-a'));
    await store.commitPlanVersion(versionInput('plan-a', 'version-a1', 1));

    await expect(store.archivePlan('plan-a', 100)).resolves.toMatchObject({
      id: 'plan-a',
      status: 'archived',
      archivedFromStatus: 'active',
      updatedAt: 100,
    });
    await expect(store.listPlans()).resolves.toEqual([]);
    await expect(
      store.listPlans({ includeArchived: true })
    ).resolves.toEqual([
      expect.objectContaining({ id: 'plan-a', status: 'archived' }),
    ]);
    await expect(store.listPlans({ archivedOnly: true })).resolves.toEqual([
      expect.objectContaining({ id: 'plan-a', status: 'archived' }),
    ]);

    await expect(store.restorePlan('plan-a', 110)).resolves.toMatchObject({
      id: 'plan-a',
      status: 'active',
      archivedFromStatus: undefined,
      updatedAt: 110,
    });
    await expect(store.listPlans()).resolves.toEqual([
      expect.objectContaining({ id: 'plan-a', status: 'active' }),
    ]);
  });

  it('生成中的计划禁止归档', async () => {
    const { store } = createStore();
    await store.createPlan(plan('plan-a'));

    await expect(store.archivePlan('plan-a', 100)).rejects.toThrow(
      'review_plan_archive_in_progress'
    );
  });

  it('永久删除计划只清理计划边界并保留卡片成长事实', async () => {
    const { db, store } = createStore();
    await store.saveStudyDirectionProposal(directionProposal());
    await store.saveArtifact({
      id: 'artifact-plan-1',
      kind: 'plan_proposal',
      payload: { title: '缓存一致性补强' },
      inputFingerprint: 'plan-fingerprint',
      createdAt: 11,
    });
    await store.saveArtifact({
      id: 'artifact-attempt-1',
      kind: 'attempt_review',
      payload: { score: 82 },
      inputFingerprint: 'attempt-fingerprint',
      createdAt: 12,
    });
    await store.createPlan(plan('plan-a'));
    const input = versionInput('plan-a', 'version-a1', 1);
    input.version.directionProposalId = 'direction-1';
    await store.commitPlanVersion(input);
    await store.savePracticeAttempt({
      id: 'attempt-1',
      cardId: 'card-1',
      planId: 'plan-a',
      planVersionId: 'version-a1',
      practiceMode: 'scheduled',
      answerText: '完整回答',
      audioBindings: [
        {
          segmentId: 'audio-1',
          storageRef: '/tmp/review-answer.wav',
          durationSec: 1,
          effectiveSpeechSec: 1,
          capturedAt: 30,
          boundAt: 30,
          providerId: 'macos',
        },
      ],
      aiReviewArtifactId: 'artifact-attempt-1',
      cardSnapshot: {
        cardId: 'card-1',
        contentVersion: 3,
        questionText: '如何保证缓存一致性？',
        capturedAt: 30,
      },
      status: 'completed',
      selfRating: 'good',
      startedAt: 30,
      completedAt: 40,
    });
    db.prepare(
      `INSERT INTO CardMemoryStates (cardId, stateJson, version)
       VALUES (?, ?, ?)`
    ).run('card-1', JSON.stringify({ cardId: 'card-1' }), 1);
    db.prepare(
      `INSERT INTO CardReviewLogs (id, cardId, attemptId, logJson, reviewedAt)
       VALUES (?, ?, ?, ?, ?)`
    ).run(
      'review-log-1',
      'card-1',
      'attempt-1',
      JSON.stringify({ id: 'review-log-1', cardId: 'card-1' }),
      40
    );
    await store.saveGenerationJob({
      id: 'job-completed',
      requestId: 'request-completed',
      planId: 'plan-a',
      destination: { kind: 'new_plan' },
      cards: [],
      status: 'succeeded',
      attempt: 1,
      missingLabels: [],
      proposalArtifactId: 'artifact-plan-1',
      createdAt: 10,
      updatedAt: 40,
    });
    await store.saveGraphCheckpoint({
      threadId: 'plan-a:adjust',
      graphSchemaVersion: 1,
      state: {
        planId: 'plan-a',
        baseVersionId: 'version-a1',
        operation: 'adjust',
        retryCount: 0,
        validationStatus: 'valid',
        graphSchemaVersion: 1,
      },
      updatedAt: 40,
    });
    await store.saveDailyQueueSnapshot({
      id: 'queue-1',
      queueDate: '2026-07-29',
      items: [
        {
          id: 'queue-item-1',
          queueDate: '2026-07-29',
          cardId: 'card-1',
          planIds: ['plan-a'],
          stageIds: ['version-a1-stage-1'],
          reasonCodes: ['due'],
          availability: 'ready',
          rank: 1,
          estimatedMinutes: 4,
          memoryVersion: 1,
          ruleVersion: 'fsrs-v1',
        },
      ],
      generatedAt: 40,
      ruleVersion: 'fsrs-v1',
    });

    await expect(store.deletePlan('plan-a')).resolves.toBe(true);
    await expect(store.deletePlan('plan-a')).resolves.toBe(false);

    expect(
      db.prepare('SELECT 1 FROM ReviewPlans WHERE id = ?').get('plan-a')
    ).toBeUndefined();
    expect(
      db
        .prepare('SELECT 1 FROM ReviewPlanVersions WHERE planId = ?')
        .get('plan-a')
    ).toBeUndefined();
    expect(
      db.prepare('SELECT 1 FROM Cards WHERE cardId = ?').get('card-1')
    ).toBeTruthy();
    expect(
      db
        .prepare(
          'SELECT planId, planVersionId, audioBindings FROM PracticeAttempts WHERE id = ?'
        )
        .get('attempt-1')
    ).toEqual({
      planId: null,
      planVersionId: null,
      audioBindings: expect.stringContaining('review-answer.wav'),
    });
    expect(
      db.prepare('SELECT 1 FROM CardMemoryStates WHERE cardId = ?').get('card-1')
    ).toBeTruthy();
    expect(
      db.prepare('SELECT 1 FROM CardReviewLogs WHERE cardId = ?').get('card-1')
    ).toBeTruthy();
    expect(
      db.prepare('SELECT kind FROM ReviewPlanArtifacts WHERE id = ?').get(
        'artifact-attempt-1'
      )
    ).toEqual({ kind: 'attempt_review' });
    expect(
      db.prepare('SELECT 1 FROM ReviewPlanArtifacts WHERE id = ?').get(
        'artifact-plan-1'
      )
    ).toBeUndefined();
    expect(
      db.prepare('SELECT 1 FROM StudyDirectionProposals WHERE id = ?').get(
        'direction-1'
      )
    ).toBeTruthy();
    expect(
      db.prepare('SELECT 1 FROM ReviewPlanGenerationJobs WHERE id = ?').get(
        'job-completed'
      )
    ).toBeUndefined();
    expect(
      db
        .prepare(
          'SELECT 1 FROM ReviewPlanGraphCheckpoints WHERE threadId = ?'
        )
        .get('plan-a:adjust')
    ).toBeUndefined();
    expect(
      db
        .prepare('SELECT 1 FROM DailyQueueSnapshots WHERE queueDate = ?')
        .get('2026-07-29')
    ).toBeUndefined();
  });

  it('执行中的计划工作流禁止永久删除', async () => {
    const { store } = createStore();
    await store.createPlan(plan('plan-a'));
    await store.saveGenerationJob({
      id: 'job-active',
      requestId: 'request-active',
      planId: 'plan-a',
      destination: { kind: 'new_plan' },
      cards: [],
      status: 'repairing',
      attempt: 1,
      missingLabels: ['阶段退出条件'],
      createdAt: 10,
      updatedAt: 20,
    });

    await expect(store.deletePlan('plan-a')).rejects.toThrow(
      'review_plan_delete_in_progress'
    );
    await expect(store.listPlans()).resolves.toEqual([
      expect.objectContaining({ id: 'plan-a' }),
    ]);
  });

  it('同一原子卡片可以被两个计划版本引用且不复制 Cards 数据', async () => {
    const { db, store } = createStore();
    await expect(store.createPlan(plan('plan-a'))).resolves.toMatchObject({
      id: 'plan-a',
      status: 'generating',
    });
    await store.createPlan(plan('plan-b'));
    await store.commitPlanVersion(versionInput('plan-a', 'version-a1', 1));
    await store.commitPlanVersion(versionInput('plan-b', 'version-b1', 1));

    const memberships = db
      .prepare(
        'SELECT planVersionId, cardId FROM ReviewPlanCards ORDER BY planVersionId'
      )
      .all();
    const cardCount = db
      .prepare('SELECT COUNT(*) AS count FROM Cards WHERE cardId = ?')
      .get('card-1') as { count: number };

    expect(memberships).toEqual([
      { planVersionId: 'version-a1', cardId: 'card-1' },
      { planVersionId: 'version-b1', cardId: 'card-1' },
    ]);
    expect(cardCount.count).toBe(1);
  });

  it('关闭并重开临时数据库后恢复共享计划、唯一记忆、练习日志和去重队列', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'review-plan-lifecycle-'));
    const databasePath = join(directory, 'review-plan.sqlite');
    try {
      const firstDb = new Database(databasePath);
      initializeReplayDatabase(firstDb, logger);
      firstDb
        .prepare(
          'INSERT INTO InterviewSessions (id, title, startedAt) VALUES (?, ?, ?)'
        )
        .run('session-reopen', '重开验证面试', 1);
      firstDb
        .prepare(
          `INSERT INTO Cards (
            cardId, interviewId, questionText, answerText, summary, createdAt,
            metadata, contentVersion
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          'card-1',
          'session-reopen',
          '共享卡问题',
          '共享卡答案',
          '共享卡摘要',
          2,
          '{}',
          1
        );
      const firstStore = createReviewPlanStore({
        logger,
        deps: { db: firstDb },
      });
      await firstStore.createPlan(plan('plan-a'));
      await firstStore.createPlan(plan('plan-b'));
      await firstStore.commitPlanVersion(
        versionInput('plan-a', 'version-a1', 1)
      );
      await firstStore.commitPlanVersion(
        versionInput('plan-b', 'version-b1', 1)
      );
      const attempt: PracticeAttempt = {
        id: 'attempt-shared-reopen',
        cardId: 'card-1',
        planId: 'plan-a',
        planVersionId: 'version-a1',
        practiceMode: 'scheduled',
        answerText: '完成共享卡回答',
        audioBindings: [],
        selfRating: 'good',
        cardSnapshot: {
          cardId: 'card-1',
          contentVersion: 1,
          questionText: '共享卡问题',
          capturedAt: 99,
        },
        status: 'completed',
        startedAt: 100,
        completedAt: 110,
      };
      const stateBefore: CardMemoryState = {
        cardId: 'card-1',
        state: 'new',
        dueAt: 100,
        stability: 0,
        difficulty: 0,
        elapsedDays: 0,
        scheduledDays: 0,
        learningSteps: 0,
        repetitions: 0,
        lapses: 0,
        schedulerVersion: 'fsrs-v1',
        version: 0,
      };
      const stateAfter: CardMemoryState = {
        ...stateBefore,
        state: 'learning',
        dueAt: 200,
        stability: 1,
        difficulty: 5,
        learningSteps: 1,
        repetitions: 1,
        lastReviewedAt: 110,
        version: 1,
      };
      await firstStore.commitPracticeReview({
        attempt,
        memoryState: stateAfter,
        reviewLog: {
          id: 'review-log:attempt-shared-reopen',
          cardId: 'card-1',
          attemptId: attempt.id,
          rating: 'good',
          reviewedAt: 110,
          stateBefore,
          stateAfter,
          schedulerVersion: 'fsrs-v1',
        },
        expectedMemoryVersion: 0,
      });
      const queue: DailyQueueSnapshot = {
        id: 'queue-reopen',
        queueDate: '2026-07-26',
        generatedAt: 120,
        ruleVersion: 'review-queue-v1',
        items: [
          {
            id: '2026-07-26:card-1',
            queueDate: '2026-07-26',
            cardId: 'card-1',
            planIds: ['plan-a', 'plan-b'],
            stageIds: ['version-a1-stage-1', 'version-b1-stage-1'],
            reasonCodes: ['due'],
            availability: 'ready',
            availableAt: 100,
            rank: 1,
            estimatedMinutes: 4,
            memoryVersion: 0,
            ruleVersion: 'review-queue-v1',
          },
        ],
      };
      await firstStore.saveDailyQueueSnapshot(queue);
      firstDb.close();

      const reopenedDb = new Database(databasePath);
      const reopenedStore = createReviewPlanStore({
        logger,
        deps: { db: reopenedDb },
      });
      await expect(reopenedStore.listPlans()).resolves.toHaveLength(2);
      await expect(
        reopenedStore.listPracticeAttempts('card-1')
      ).resolves.toEqual([attempt]);
      await expect(
        reopenedStore.listCardMemoryStates(['card-1'])
      ).resolves.toEqual([stateAfter]);
      await expect(
        reopenedStore.listCardReviewLogs(['card-1'])
      ).resolves.toEqual([
        expect.objectContaining({ attemptId: attempt.id, stateAfter }),
      ]);
      await expect(
        reopenedStore.getDailyQueueSnapshot('2026-07-26')
      ).resolves.toEqual(queue);
      reopenedDb.close();
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it('计划卡关系冻结入池基线并在重新打开数据库后保持不变', async () => {
    const { db, store } = createStore();
    await store.createPlan(plan('plan-a'));
    await store.commitPlanVersion(versionInput('plan-a', 'version-a1', 1));

    const restored = createReviewPlanStore({ logger, deps: { db } });
    const bundle = await restored.getCurrentPlanBundle('plan-a');

    expect(bundle?.cards).toEqual([
      expect.objectContaining({
        cardId: 'card-1',
        baselineScore: 52,
      }),
    ]);
    expect(
      db
        .prepare(
          'SELECT baselineScore FROM ReviewPlanCards WHERE planVersionId = ?'
        )
        .get('version-a1')
    ).toEqual({ baselineScore: 52 });
  });

  it('计划版本不可修改且基础版本冲突时不覆盖当前版本', async () => {
    const { db, store } = createStore();
    await store.createPlan(plan('plan-a'));
    await store.commitPlanVersion(versionInput('plan-a', 'version-a1', 1));

    await expect(
      store.commitPlanVersion({
        ...versionInput('plan-a', 'version-a2', 2, 'version-stale'),
        expectedBaseVersionId: 'version-stale',
      })
    ).rejects.toThrow('review_plan_version_conflict');

    const current = db
      .prepare('SELECT currentVersionId FROM ReviewPlans WHERE id = ?')
      .get('plan-a') as { currentVersionId: string };
    const versions = db
      .prepare('SELECT id FROM ReviewPlanVersions WHERE planId = ?')
      .all('plan-a');
    expect(current.currentVersionId).toBe('version-a1');
    expect(versions).toEqual([{ id: 'version-a1' }]);
  });

  it('完成态 Attempt 重试保持幂等并保留音频、快照和 AI 复盘引用', async () => {
    const { db, store } = createStore();
    const attempt: PracticeAttempt = {
      id: 'attempt-1',
      cardId: 'card-1',
      practiceMode: 'reinforcement',
      answerText: '先写数据库，再删缓存。',
      audioBindings: [
        {
          segmentId: 'segment-1',
          storageRef: 'app://audio/attempt-1.wav',
          durationSec: 18,
          effectiveSpeechSec: 15,
          capturedAt: 100,
          boundAt: 101,
          providerId: 'macos',
          transcriptionText: '先写数据库，再删缓存。',
        },
      ],
      selfRating: 'good',
      aiReviewArtifactId: 'artifact-review-1',
      cardSnapshot: {
        cardId: 'card-1',
        contentVersion: 3,
        questionText: '如何保证缓存一致性？',
        summary: '缓存一致性',
        capturedAt: 99,
      },
      status: 'completed',
      startedAt: 90,
      completedAt: 110,
    };

    await store.savePracticeAttempt(attempt);
    const retried = await store.savePracticeAttempt({
      ...attempt,
      answerText: '重复请求不应覆盖',
    });
    const row = db
      .prepare('SELECT * FROM PracticeAttempts WHERE id = ?')
      .get('attempt-1') as Record<string, unknown>;

    expect(retried.answerText).toBe(attempt.answerText);
    expect(JSON.parse(String(row.audioBindings))).toEqual(
      attempt.audioBindings
    );
    expect(JSON.parse(String(row.cardSnapshot))).toEqual(attempt.cardSnapshot);
    expect(row.aiReviewArtifactId).toBe('artifact-review-1');
    expect(row.practiceMode).toBe('reinforcement');
    await expect(store.listPracticeAttempts('card-1')).resolves.toEqual([
      attempt,
    ]);
  });

  it('记忆状态使用乐观锁，队列和 Graph checkpoint 可覆盖保存并恢复', async () => {
    const { db, store } = createStore();
    const memory: CardMemoryState = {
      cardId: 'card-1',
      state: 'learning',
      dueAt: 200,
      stability: 1.2,
      difficulty: 5.5,
      elapsedDays: 0,
      scheduledDays: 1,
      learningSteps: 1,
      repetitions: 1,
      lapses: 0,
      lastReviewedAt: 100,
      schedulerVersion: 'fsrs-1',
      version: 1,
    };
    const queue: DailyQueueSnapshot = {
      id: 'queue-2026-07-22',
      queueDate: '2026-07-22',
      items: [],
      generatedAt: 300,
      ruleVersion: 'queue-1',
    };
    const checkpoint: ReviewPlanGraphCheckpoint = {
      threadId: 'review-plan:plan-a:1',
      graphSchemaVersion: 1,
      state: {
        planId: 'plan-a',
        operation: 'initialize',
        retryCount: 0,
        graphSchemaVersion: 1,
      },
      updatedAt: 400,
    };

    await store.saveCardMemoryState(memory, 0);
    await expect(
      store.saveCardMemoryState({ ...memory, version: 2 }, 0)
    ).rejects.toThrow('card_memory_version_conflict');
    await store.saveDailyQueueSnapshot(queue);
    await store.saveGraphCheckpoint(checkpoint);
    await expect(
      store.getGraphCheckpoint(checkpoint.threadId)
    ).resolves.toEqual(checkpoint);

    const memoryRow = db
      .prepare('SELECT stateJson FROM CardMemoryStates WHERE cardId = ?')
      .get('card-1') as { stateJson: string };
    const queueRow = db
      .prepare('SELECT snapshotJson FROM DailyQueueSnapshots WHERE queueDate = ?')
      .get('2026-07-22') as { snapshotJson: string };
    const checkpointRow = db
      .prepare(
        'SELECT stateJson FROM ReviewPlanGraphCheckpoints WHERE threadId = ?'
      )
      .get(checkpoint.threadId) as { stateJson: string };

    expect(JSON.parse(memoryRow.stateJson)).toEqual(memory);
    expect(JSON.parse(queueRow.snapshotJson)).toEqual(queue);
    expect(JSON.parse(checkpointRow.stateJson)).toEqual(checkpoint.state);
  });

  it('按复习业务标识读取卡片、历次回答、记忆状态和今日队列', async () => {
    const { store } = createStore();
    const attempt: PracticeAttempt = {
      id: 'attempt-read-1',
      cardId: 'card-1',
      planId: undefined,
      planVersionId: undefined,
      practiceMode: 'scheduled',
      answerText: '先更新数据库，再删除缓存。',
      audioBindings: [],
      cardSnapshot: {
        cardId: 'card-1',
        contentVersion: 3,
        questionText: '如何保证缓存一致性？',
        capturedAt: 10,
      },
      status: 'completed',
      selfRating: 'good',
      aiReviewArtifactId: undefined,
      startedAt: 10,
      completedAt: 20,
    };
    const memory: CardMemoryState = {
      cardId: 'card-1',
      state: 'review',
      dueAt: 100,
      stability: 2,
      difficulty: 5,
      elapsedDays: 1,
      scheduledDays: 2,
      learningSteps: 0,
      repetitions: 1,
      lapses: 0,
      schedulerVersion: 'fsrs-1',
      version: 1,
    };
    const queue: DailyQueueSnapshot = {
      id: 'queue-2026-07-23',
      queueDate: '2026-07-23',
      items: [],
      generatedAt: 30,
      ruleVersion: 'review-queue-v1',
    };
    await store.savePracticeAttempt(attempt);
    await store.saveCardMemoryState(memory, 0);
    await store.saveDailyQueueSnapshot(queue);

    await expect(store.getPracticeCard('card-1')).resolves.toMatchObject({
      cardId: 'card-1',
      sourceSessionId: 'session-1',
      questionText: '如何保证缓存一致性？',
      summary: '缓存一致性',
      contentVersion: 3,
    });
    await expect(store.listPracticeAttempts('card-1')).resolves.toEqual([
      attempt,
    ]);
    await expect(store.listCardMemoryStates(['card-1'])).resolves.toEqual([
      memory,
    ]);
    await expect(
      store.getDailyQueueSnapshot('2026-07-23')
    ).resolves.toEqual(queue);
  });

  it('在同一事务中提交完成态练习、记忆状态和迁移日志', async () => {
    const { db, store } = createStore();
    const attempt: PracticeAttempt = {
      id: 'attempt-atomic-1',
      cardId: 'card-1',
      answerText: '先更新数据库，再删除缓存。',
      audioBindings: [],
      cardSnapshot: {
        cardId: 'card-1',
        contentVersion: 3,
        questionText: '如何保证缓存一致性？',
        capturedAt: 10,
      },
      selfRating: 'good',
      status: 'completed',
      startedAt: 10,
      completedAt: 20,
    };
    const stateBefore: CardMemoryState = {
      cardId: 'card-1',
      state: 'new',
      dueAt: 20,
      stability: 0,
      difficulty: 0,
      elapsedDays: 0,
      scheduledDays: 0,
      learningSteps: 0,
      repetitions: 0,
      lapses: 0,
      schedulerVersion: 'fsrs-1',
      version: 0,
    };
    const stateAfter: CardMemoryState = {
      ...stateBefore,
      state: 'learning',
      dueAt: 600_020,
      stability: 1,
      difficulty: 5,
      scheduledDays: 1,
      learningSteps: 1,
      repetitions: 1,
      lastReviewedAt: 20,
      version: 1,
    };

    await (store as any).commitPracticeReview({
      attempt,
      memoryState: stateAfter,
      reviewLog: {
        id: 'review-log:attempt-atomic-1',
        cardId: 'card-1',
        attemptId: attempt.id,
        rating: 'good',
        reviewedAt: 20,
        stateBefore,
        stateAfter,
        schedulerVersion: 'fsrs-1',
      },
      expectedMemoryVersion: 0,
    });

    expect(
      db
        .prepare('SELECT status FROM PracticeAttempts WHERE id = ?')
        .get(attempt.id)
    ).toEqual({ status: 'completed' });
    expect(
      db
        .prepare('SELECT version FROM CardMemoryStates WHERE cardId = ?')
        .get('card-1')
    ).toEqual({ version: 1 });
    expect(
      db
        .prepare('SELECT attemptId FROM CardReviewLogs WHERE attemptId = ?')
        .get(attempt.id)
    ).toEqual({ attemptId: attempt.id });
    await expect(
      (store as any).listCardReviewLogs(['card-1'])
    ).resolves.toEqual([
      expect.objectContaining({
        attemptId: attempt.id,
        stateBefore: expect.objectContaining({ state: 'new' }),
        stateAfter: expect.objectContaining({ state: 'learning' }),
      }),
    ]);
  });
});
