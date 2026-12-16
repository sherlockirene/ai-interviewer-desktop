// 使用真实 SQLite 锁定重大调整跨关闭恢复与版本事务。
import Database from 'better-sqlite3';
import { initializeReplayDatabase } from 'main/interviewReplay/replayDbInit';
import { createReviewPlanStore } from 'main/reviewPlan/ReviewPlanStore';
import type {
  CommitReviewPlanVersionInput,
  ReviewPlanAiDiagnosisProposal,
} from 'shared/review-plan/types';
import { describe, expect, it, vi } from 'vitest';
import { createAiTaskBusinessDelivery } from 'renderer/application/flows/ai/aiTaskBusinessDelivery';
import { createTestAiTaskPresentationScope } from 'renderer/application/flows/ai/__test__/createTestAiTaskPresentationScope';
import { ReviewPlanAdjustmentService } from '../ReviewPlanAdjustmentService';

vi.mock('electron', () => ({ app: { getPath: () => '/mock/userData' } }));

const logger = {
  debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn(),
};

const initialVersion = (): CommitReviewPlanVersionInput => ({
  planId: 'plan-1',
  version: {
    id: 'version-1', planId: 'plan-1', versionNumber: 1,
    title: '面试补强', goal: '说清失败补偿', rationale: '初始计划',
    durationDays: 7, dailyMinutes: 20, intensity: 'standard',
    successCriteria: [{ type: 'minimum_attempts', count: 2 }],
    createdBy: 'ai', createdAt: 2,
  },
  stages: [{
    id: 'stage-1', planVersionId: 'version-1', order: 1,
    title: '失败闭环', objective: '补齐补偿路径', focusAreas: ['补偿'],
    successCriteria: [{ type: 'minimum_attempts', count: 2 }], kind: 'main',
  }],
  cards: [{
    planVersionId: 'version-1', stageId: 'stage-1', cardId: 'card-1',
    priority: 'medium', reason: '初始证据', source: 'existing_card', baselineScore: 58,
  }],
  newCardIntents: [], nextPlanStatus: 'active', committedAt: 2,
});

describe('ReviewPlanAdjustment SQLite integration', () => {
  it('重大补丁关闭恢复后可批准，旧版本和卡片基线保留', async () => {
    const db = new Database(':memory:');
    initializeReplayDatabase(db, logger);
    db.prepare('INSERT INTO InterviewSessions (id, title, startedAt) VALUES (?, ?, ?)')
      .run('session-1', '模拟面试', 1);
    db.prepare(`INSERT INTO Cards (
      cardId, interviewId, questionText, answerText, summary, createdAt,
      metadata, contentVersion
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
      .run('card-1', 'session-1', '失败后如何恢复？', '补偿', '失败恢复', 1, '{}', 1);
    const store = createReviewPlanStore({ logger, deps: { db } });
    await store.createPlan({
      id: 'plan-1', status: 'generating', graphSchemaVersion: 1,
      createdAt: 1, updatedAt: 1,
    });
    await store.commitPlanVersion(initialVersion());
    let sequence = 0;
    const service = new ReviewPlanAdjustmentService({
      executeAdjustment: async (_input, handler) =>
        handler.handle(
          createAiTaskBusinessDelivery({
            outcome: {
              status: 'complete',
              result: {
                status: 'ready',
                proposal: {
                  summary: '延长训练周期',
                  rationale: '连续练习仍困难',
                  actions: [
                    { kind: 'change_plan_contract', durationDays: 14 },
                  ],
                },
              },
              terminalReason: 'completed',
            },
            // 中文：SQLite 集成夹具也模拟真实执行器传入的请求作用域。
            presentationScope: createTestAiTaskPresentationScope({
              sessionId: 'session-1',
              taskType: 'review-plan-adjustment',
              target: 'plan',
              requestIdPrefix: 'review-plan-adjustment-integration',
            }),
            context: {
              canCommit: () => true,
              acceptCommit: () => true,
              runGuardedCommit: async operation => operation(),
              registerAfterCommit: () => undefined,
              completeCommit: async committed => committed !== false,
            },
          })
        ),
      saveArtifact: value => store.saveArtifact(value),
      savePendingPatch: value => store.savePendingPatch(value),
      getPendingPatch: id => store.getPendingPatch(id),
      getCurrentPlanBundle: id => store.getCurrentPlanBundle(id),
      commitPlanVersion: value => store.commitPlanVersion(value),
      now: () => 100,
      createId: scope => `${scope}:${++sequence}`,
    });
    const diagnosis: ReviewPlanAiDiagnosisProposal = {
      summary: '连续困难', confidence: { level: 'high', reason: '证据完整' },
      insights: [{ title: '闭环不足', detail: '补偿路径缺失', tone: 'focus', evidenceRefs: ['C1'] }],
      actionIntents: [{ kind: 'reprioritize_cards', summary: '延长训练', rationale: '连续困难', targetRefs: ['C1'] }],
    };
    const current = await store.getCurrentPlanBundle('plan-1');
    if (!current) throw new Error('fixture_missing');
    const pending = await service.propose({
      bundle: current, diagnosisStatus: 'ready', diagnosis,
      referenceMap: { stages: { S1: 'stage-1' }, cards: { C1: 'card-1' }, attempts: {}, metrics: {} },
      diagnosisArtifactId: 'diagnosis-1', inputFingerprint: 'fingerprint-1',
    });
    expect(pending.patch.status).toBe('pending');

    const reopenedStore = createReviewPlanStore({ logger, deps: { db } });
    const recovered = await reopenedStore.getLatestPendingPatch('plan-1');
    expect(recovered?.patch.id).toBe(pending.patch.id);
    await service.approve(pending.patch.id);

    const applied = await reopenedStore.getCurrentPlanBundle('plan-1');
    expect(applied?.version).toMatchObject({
      versionNumber: 2, baseVersionId: 'version-1', durationDays: 14,
    });
    expect(applied?.cards[0]).toMatchObject({ cardId: 'card-1', baselineScore: 58 });
    expect(
      db.prepare('SELECT COUNT(*) AS count FROM ReviewPlanVersions WHERE planId = ?')
        .get('plan-1')
    ).toEqual({ count: 2 });
  });
});
