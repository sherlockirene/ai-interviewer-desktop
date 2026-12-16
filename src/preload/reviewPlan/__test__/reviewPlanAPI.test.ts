// Preload 复习计划 IPC 桥接测试。
import { describe, expect, it, vi } from 'vitest';
import { REVIEW_PLAN_IPC_CHANNELS } from 'shared/review-plan/ipc';
import { createReviewPlanAPI } from '../reviewPlanAPI';

const invoke = vi.fn();

vi.mock('electron', () => ({
  ipcRenderer: { invoke: (...args: unknown[]) => invoke(...args) },
}));

describe('createReviewPlanAPI', () => {
  it('保持计划读写参数不变地转发到主进程', async () => {
    invoke.mockResolvedValue(undefined);
    const api = createReviewPlanAPI();
    const plan = {
      id: 'plan-1',
      status: 'generating' as const,
      graphSchemaVersion: 1,
      createdAt: 1,
      updatedAt: 1,
    };

    await api.createPlan(plan);
    await api.listPlans({ includeArchived: true });
    await api.getCurrentPlanBundle('plan-1');
    await api.updatePlanStatus('plan-1', 'paused', 2);
    await api.archivePlan('plan-1', 3);
    await api.restorePlan('plan-1', 4);
    await api.deletePlan('plan-1');
    const practiceSession = { sessionId: 'practice-session-1' } as never;
    await api.savePracticeSession(practiceSession);
    await api.getPracticeSession('practice-session-1');
    await api.getActivePracticeSession('plan-1');
    await api.getPracticeCard('card-1');
    await api.listPracticeAttempts('card-1');
    await api.listCardMemoryStates(['card-1']);
    await api.listCardReviewLogs(['card-1']);
    await api.getDailyQueueSnapshot('2026-07-23');
    const examResult = { id: 'exam-1' } as never;
    await api.saveExamResult('plan-1', 'version-1', examResult);
    await api.listExamResults('plan-1');
    const evaluation = { id: 'evaluation-1' } as never;
    await api.saveEvaluation(evaluation);
    await api.getLatestEvaluation('plan-1');
    await api.getGraphCheckpoint('review-plan:evaluate:plan-1');
    const pendingPatch = { patch: { id: 'patch-1' } } as never;
    await api.savePendingPatch(pendingPatch);
    await api.getPendingPatch('patch-1');
    await api.getLatestPendingPatch('plan-1');
    await api.getPendingPatchByInputFingerprint(
      'plan-1',
      'version-1',
      'fingerprint-1'
    );

    expect(invoke).toHaveBeenCalledWith(
      REVIEW_PLAN_IPC_CHANNELS.createPlan,
      plan
    );
    expect(invoke).toHaveBeenCalledWith(REVIEW_PLAN_IPC_CHANNELS.listPlans, {
      includeArchived: true,
    });
    expect(invoke).toHaveBeenCalledWith(
      REVIEW_PLAN_IPC_CHANNELS.getCurrentPlanBundle,
      'plan-1'
    );
    expect(invoke).toHaveBeenCalledWith(
      REVIEW_PLAN_IPC_CHANNELS.updatePlanStatus,
      'plan-1',
      'paused',
      2
    );
    expect(invoke).toHaveBeenCalledWith(
      REVIEW_PLAN_IPC_CHANNELS.archivePlan,
      'plan-1',
      3
    );
    expect(invoke).toHaveBeenCalledWith(
      REVIEW_PLAN_IPC_CHANNELS.restorePlan,
      'plan-1',
      4
    );
    expect(invoke).toHaveBeenCalledWith(
      REVIEW_PLAN_IPC_CHANNELS.deletePlan,
      'plan-1'
    );
    expect(invoke).toHaveBeenCalledWith(
      REVIEW_PLAN_IPC_CHANNELS.savePracticeSession,
      practiceSession
    );
    expect(invoke).toHaveBeenCalledWith(
      REVIEW_PLAN_IPC_CHANNELS.getPracticeSession,
      'practice-session-1'
    );
    expect(invoke).toHaveBeenCalledWith(
      REVIEW_PLAN_IPC_CHANNELS.getActivePracticeSession,
      'plan-1'
    );
    expect(invoke).toHaveBeenCalledWith(
      REVIEW_PLAN_IPC_CHANNELS.getPracticeCard,
      'card-1'
    );
    expect(invoke).toHaveBeenCalledWith(
      REVIEW_PLAN_IPC_CHANNELS.listPracticeAttempts,
      'card-1'
    );
    expect(invoke).toHaveBeenCalledWith(
      REVIEW_PLAN_IPC_CHANNELS.listCardMemoryStates,
      ['card-1']
    );
    expect(invoke).toHaveBeenCalledWith(
      REVIEW_PLAN_IPC_CHANNELS.listCardReviewLogs,
      ['card-1']
    );
    expect(invoke).toHaveBeenCalledWith(
      REVIEW_PLAN_IPC_CHANNELS.getDailyQueueSnapshot,
      '2026-07-23'
    );
    expect(invoke).toHaveBeenCalledWith(
      REVIEW_PLAN_IPC_CHANNELS.saveExamResult,
      'plan-1',
      'version-1',
      examResult
    );
    expect(invoke).toHaveBeenCalledWith(
      REVIEW_PLAN_IPC_CHANNELS.listExamResults,
      'plan-1'
    );
    expect(invoke).toHaveBeenCalledWith(
      REVIEW_PLAN_IPC_CHANNELS.saveEvaluation,
      evaluation
    );
    expect(invoke).toHaveBeenCalledWith(
      REVIEW_PLAN_IPC_CHANNELS.getLatestEvaluation,
      'plan-1'
    );
    expect(invoke).toHaveBeenCalledWith(
      REVIEW_PLAN_IPC_CHANNELS.getGraphCheckpoint,
      'review-plan:evaluate:plan-1'
    );
    expect(invoke).toHaveBeenCalledWith(
      REVIEW_PLAN_IPC_CHANNELS.savePendingPatch,
      pendingPatch
    );
    expect(invoke).toHaveBeenCalledWith(
      REVIEW_PLAN_IPC_CHANNELS.getPendingPatch,
      'patch-1'
    );
    expect(invoke).toHaveBeenCalledWith(
      REVIEW_PLAN_IPC_CHANNELS.getLatestPendingPatch,
      'plan-1'
    );
    expect(invoke).toHaveBeenCalledWith(
      REVIEW_PLAN_IPC_CHANNELS.getPendingPatchByInputFingerprint,
      'plan-1',
      'version-1',
      'fingerprint-1'
    );
  });
});

it('卡片语音资产参数通过既有 reviewPlan 桥接原样传递', async () => {
  const api = createReviewPlanAPI();
  expect(api.getCardQuestionSpeech).toBeTypeOf('function');
  expect(api.getCardQuestionSpeechHistory).toBeTypeOf('function');
  expect(api.deleteCardQuestionSpeech).toBeTypeOf('function');
  expect(api.saveCardQuestionSpeech).toBeTypeOf('function');
  const input = { asset: { cardId: 'c' }, replaceAssetId: 'old' } as never;
  await api.getCardQuestionSpeech('c');
  await api.getCardQuestionSpeechHistory('c');
  await api.deleteCardQuestionSpeech('c', 'a');
  await api.saveCardQuestionSpeech(input);
  expect(invoke).toHaveBeenCalledWith('review-plan:get-card-speech', 'c');
  expect(invoke).toHaveBeenCalledWith('review-plan:get-card-speech-history', 'c');
  expect(invoke).toHaveBeenCalledWith('review-plan:delete-card-speech', 'c', 'a');
  expect(invoke).toHaveBeenCalledWith('review-plan:save-card-speech', input);
});
