// Renderer 复习计划 Facade 的 Preload 适配测试。
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PreloadReviewPlanFacade } from '../preload/PreloadReviewPlanFacade';

describe('PreloadReviewPlanFacade', () => {
  const originalWindow = globalThis.window;

  afterEach(() => vi.stubGlobal('window', originalWindow));

  it('读取计划列表并原样提交不可变版本', async () => {
    const listPlans = vi.fn(async () => []);
    const commitPlanVersion = vi.fn(async (input: unknown) => input);
    vi.stubGlobal('window', {
      App: { reviewPlan: { listPlans, commitPlanVersion } },
    });
    const facade = new PreloadReviewPlanFacade();
    const input = {
      planId: 'plan-1',
      version: { id: 'version-1' },
      stages: [],
      cards: [],
      newCardIntents: [],
      nextPlanStatus: 'active' as const,
      committedAt: 2,
    };

    await expect(facade.listPlans()).resolves.toEqual([]);
    await facade.commitPlanVersion(input as never);

    expect(listPlans).toHaveBeenCalledTimes(1);
    expect(commitPlanVersion).toHaveBeenCalledWith(input);
  });

  it('通过 Preload 薄转发专注复习会话的保存与恢复', async () => {
    const value = { sessionId: 'practice-session-1' };
    const savePracticeSession = vi.fn(async () => value);
    const getPracticeSession = vi.fn(async () => value);
    const getActivePracticeSession = vi.fn(async () => value);
    vi.stubGlobal('window', {
      App: {
        reviewPlan: {
          savePracticeSession,
          getPracticeSession,
          getActivePracticeSession,
        },
      },
    });
    const facade = new PreloadReviewPlanFacade();

    await facade.savePracticeSession(value as never);
    await facade.getPracticeSession('practice-session-1');
    await facade.getActivePracticeSession('plan-1');

    expect(savePracticeSession).toHaveBeenCalledWith(value);
    expect(getPracticeSession).toHaveBeenCalledWith('practice-session-1');
    expect(getActivePracticeSession).toHaveBeenCalledWith('plan-1');
  });

  it('通过 Preload 薄转发计划评估的保存与最新结果恢复', async () => {
    const value = { id: 'evaluation-1' };
    const saveEvaluation = vi.fn(async () => value);
    const getLatestEvaluation = vi.fn(async () => value);
    vi.stubGlobal('window', {
      App: { reviewPlan: { saveEvaluation, getLatestEvaluation } },
    });
    const facade = new PreloadReviewPlanFacade();

    await facade.saveEvaluation(value as never);
    await facade.getLatestEvaluation('plan-1');

    expect(saveEvaluation).toHaveBeenCalledWith(value);
    expect(getLatestEvaluation).toHaveBeenCalledWith('plan-1');
  });

  it('通过 Preload 恢复轻量Graph checkpoint', async () => {
    const checkpoint = { threadId: 'review-plan:evaluate:plan-1' };
    const getGraphCheckpoint = vi.fn(async () => checkpoint);
    vi.stubGlobal('window', {
      App: { reviewPlan: { getGraphCheckpoint } },
    });
    const facade = new PreloadReviewPlanFacade();

    await expect(
      facade.getGraphCheckpoint(checkpoint.threadId)
    ).resolves.toEqual(checkpoint);
    expect(getGraphCheckpoint).toHaveBeenCalledWith(checkpoint.threadId);
  });

  it('通过 Preload 保存并恢复计划调整补丁', async () => {
    const record = { patch: { id: 'patch-1' } };
    const savePendingPatch = vi.fn(async () => record);
    const getPendingPatch = vi.fn(async () => record);
    const getLatestPendingPatch = vi.fn(async () => record);
    const getPendingPatchByInputFingerprint = vi.fn(async () => record);
    vi.stubGlobal('window', {
      App: {
        reviewPlan: {
          savePendingPatch,
          getPendingPatch,
          getLatestPendingPatch,
          getPendingPatchByInputFingerprint,
        },
      },
    });
    const facade = new PreloadReviewPlanFacade();

    await facade.savePendingPatch(record as never);
    await facade.getPendingPatch('patch-1');
    await facade.getLatestPendingPatch('plan-1');
    await facade.getPendingPatchByInputFingerprint(
      'plan-1',
      'version-1',
      'fingerprint-1'
    );

    expect(savePendingPatch).toHaveBeenCalledWith(record);
    expect(getPendingPatch).toHaveBeenCalledWith('patch-1');
    expect(getLatestPendingPatch).toHaveBeenCalledWith('plan-1');
    expect(getPendingPatchByInputFingerprint).toHaveBeenCalledWith(
      'plan-1',
      'version-1',
      'fingerprint-1'
    );
  });

  it('通过 Preload 保存并恢复考试历史', async () => {
    const result = { id: 'exam-1' };
    const saveExamResult = vi.fn(async () => result);
    const listExamResults = vi.fn(async () => [result]);
    vi.stubGlobal('window', {
      App: { reviewPlan: { saveExamResult, listExamResults } },
    });
    const facade = new PreloadReviewPlanFacade();

    await facade.saveExamResult('plan-1', 'version-1', result as never);
    await facade.listExamResults('plan-1');

    expect(saveExamResult).toHaveBeenCalledWith('plan-1', 'version-1', result);
    expect(listExamResults).toHaveBeenCalledWith('plan-1');
  });
});
