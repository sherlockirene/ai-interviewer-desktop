// 复习计划主进程 IPC 注册测试。
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { REVIEW_PLAN_IPC_CHANNELS } from 'shared/review-plan/ipc';

const { handlers, handle, listPlans, updatePlanStatus, archivePlan, restorePlan, deletePlan, savePracticeSession, getPracticeSession, getActivePracticeSession, saveEvaluation, getLatestEvaluation, getGraphCheckpoint, saveExamResult, listExamResults } =
  vi.hoisted(() => {
  const registered = new Map<string, (...args: unknown[]) => unknown>();
  return {
    handlers: registered,
    handle: vi.fn(
      (channel: string, handler: (...args: unknown[]) => unknown) => {
        registered.set(channel, handler);
      }
    ),
    listPlans: vi.fn(async () => []),
    updatePlanStatus: vi.fn(async () => null),
    archivePlan: vi.fn(async () => null),
    restorePlan: vi.fn(async () => null),
    deletePlan: vi.fn(async () => true),
    savePracticeSession: vi.fn(async (value: unknown) => value),
    getPracticeSession: vi.fn(async () => null),
    getActivePracticeSession: vi.fn(async () => null),
    saveEvaluation: vi.fn(async (value: unknown) => value),
    getLatestEvaluation: vi.fn(async () => null),
    getGraphCheckpoint: vi.fn(async () => null),
    saveExamResult: vi.fn(async (value: unknown) => value),
    listExamResults: vi.fn(async () => []),
  };
});

vi.mock('electron', () => ({ ipcMain: { handle } }));
vi.mock('../ReviewPlanStore', () => ({
  createReviewPlanStore: () => ({
    saveStudyDirectionProposal: vi.fn(),
    getStudyDirectionProposal: vi.fn(),
    saveArtifact: vi.fn(),
    getArtifact: vi.fn(),
    createPlan: vi.fn(),
    listPlans,
    getCurrentPlanBundle: vi.fn(),
    updatePlanStatus,
    archivePlan,
    restorePlan,
    deletePlan,
    savePracticeSession,
    getPracticeSession,
    getActivePracticeSession,
    saveEvaluation,
    getLatestEvaluation,
    commitPlanVersion: vi.fn(),
    savePracticeAttempt: vi.fn(),
    commitPracticeReview: vi.fn(),
    saveCardMemoryState: vi.fn(),
    saveDailyQueueSnapshot: vi.fn(),
    saveGraphCheckpoint: vi.fn(),
    getGraphCheckpoint,
    saveExamResult,
    listExamResults,
    listCardReviewLogs: vi.fn(),
  }),
}));

import { registerReviewPlanIpc } from '../registerReviewPlanIpc';

describe('registerReviewPlanIpc', () => {
  beforeEach(() => {
    handlers.clear();
    handle.mockClear();
  });

  it('注册全部计划端口并保持状态更新参数顺序', async () => {
    registerReviewPlanIpc({} as never);

    expect(handlers.size).toBe(Object.keys(REVIEW_PLAN_IPC_CHANNELS).length);
    await handlers
      .get(REVIEW_PLAN_IPC_CHANNELS.listPlans)?.({}, { includeArchived: true });
    await handlers.get(REVIEW_PLAN_IPC_CHANNELS.updatePlanStatus)?.(
      {},
      'plan-1',
      'paused',
      9
    );
    await handlers.get(REVIEW_PLAN_IPC_CHANNELS.archivePlan)?.({}, 'plan-1', 10);
    await handlers.get(REVIEW_PLAN_IPC_CHANNELS.restorePlan)?.({}, 'plan-1', 11);
    await handlers.get(REVIEW_PLAN_IPC_CHANNELS.deletePlan)?.({}, 'plan-1');
    const practiceSession = { sessionId: 'practice-session-1' };
    await handlers.get(REVIEW_PLAN_IPC_CHANNELS.savePracticeSession)?.(
      {},
      practiceSession
    );
    await handlers.get(REVIEW_PLAN_IPC_CHANNELS.getPracticeSession)?.(
      {},
      'practice-session-1'
    );
    await handlers.get(REVIEW_PLAN_IPC_CHANNELS.getActivePracticeSession)?.(
      {},
      'plan-1'
    );
    const evaluation = { id: 'evaluation-1' };
    await handlers.get(REVIEW_PLAN_IPC_CHANNELS.saveEvaluation)?.(
      {},
      evaluation
    );
    await handlers.get(REVIEW_PLAN_IPC_CHANNELS.getLatestEvaluation)?.(
      {},
      'plan-1'
    );
    await handlers.get(REVIEW_PLAN_IPC_CHANNELS.getGraphCheckpoint)?.(
      {},
      'review-plan:evaluate:plan-1'
    );
    const examResult = { id: 'exam-1' };
    await handlers.get(REVIEW_PLAN_IPC_CHANNELS.saveExamResult)?.(
      {},
      'plan-1',
      'version-1',
      examResult
    );
    await handlers.get(REVIEW_PLAN_IPC_CHANNELS.listExamResults)?.(
      {},
      'plan-1'
    );
    expect(listPlans).toHaveBeenCalledWith({ includeArchived: true });
    expect(updatePlanStatus).toHaveBeenCalledWith('plan-1', 'paused', 9);
    expect(archivePlan).toHaveBeenCalledWith('plan-1', 10);
    expect(restorePlan).toHaveBeenCalledWith('plan-1', 11);
    expect(deletePlan).toHaveBeenCalledWith('plan-1');
    expect(savePracticeSession).toHaveBeenCalledWith(practiceSession);
    expect(getPracticeSession).toHaveBeenCalledWith('practice-session-1');
    expect(getActivePracticeSession).toHaveBeenCalledWith('plan-1');
    expect(saveEvaluation).toHaveBeenCalledWith(evaluation);
    expect(getLatestEvaluation).toHaveBeenCalledWith('plan-1');
    expect(getGraphCheckpoint).toHaveBeenCalledWith(
      'review-plan:evaluate:plan-1'
    );
    expect(saveExamResult).toHaveBeenCalledWith(
      'plan-1',
      'version-1',
      examResult
    );
    expect(listExamResults).toHaveBeenCalledWith('plan-1');
  });
});
