// 复习计划 SQLite 真相源的主进程 IPC 注册。
import { ipcMain } from 'electron';
import type { Logger } from 'lib/logger/Logger';
import { REVIEW_PLAN_IPC_CHANNELS } from 'shared/review-plan/ipc';
import type {
  CardMemoryState,
  CommitPracticeReviewInput,
  CommitReviewPlanVersionInput,
  DailyQueueSnapshot,
  PracticeAttempt,
  ReviewPlan,
  ReviewPlanArtifact,
  ReviewPlanEvaluation,
  ReviewPlanExamResult,
  ReviewPlanGenerationJob,
  ReviewPlanGraphCheckpoint,
  ReviewPlanListQuery,
  ReviewPlanPendingPatchRecord,
  ReviewPracticeSession,
  StudyDirectionProposal,
} from 'shared/review-plan/types';
import type { SaveCardQuestionSpeechInput } from 'shared/tts/cardQuestionSpeech';
import { type ReviewPlanStore, createReviewPlanStore } from './ReviewPlanStore';

/** 注册只负责参数转发的复习计划 IPC handler。 */
export const registerReviewPlanIpc = (
  /** 主进程日志。 */ logger: Logger,
  /** 可选真相源覆盖，用于组合测试复用真实 SQLite 连接。 */ storeOverride?: ReviewPlanStore
) => {
  const store = storeOverride ?? createReviewPlanStore({ logger });
  ipcMain.handle(
    REVIEW_PLAN_IPC_CHANNELS.getCardQuestionSpeech,
    (_event, cardId: string) => store.getCardQuestionSpeech(cardId)
  );
  ipcMain.handle(
    REVIEW_PLAN_IPC_CHANNELS.getCardQuestionSpeechHistory,
    (_event, cardId: string) => store.getCardQuestionSpeechHistory(cardId)
  );
  ipcMain.handle(
    REVIEW_PLAN_IPC_CHANNELS.deleteCardQuestionSpeech,
    (_event, cardId: string, assetId: string) =>
      store.deleteCardQuestionSpeech(cardId, assetId)
  );
  ipcMain.handle(
    REVIEW_PLAN_IPC_CHANNELS.saveCardQuestionSpeech,
    (_event, input: SaveCardQuestionSpeechInput) =>
      store.saveCardQuestionSpeech(input)
  );
  ipcMain.handle(
    REVIEW_PLAN_IPC_CHANNELS.saveStudyDirectionProposal,
    (_event, value: StudyDirectionProposal) =>
      store.saveStudyDirectionProposal(value)
  );
  ipcMain.handle(
    REVIEW_PLAN_IPC_CHANNELS.getStudyDirectionProposal,
    (_event, id: string) => store.getStudyDirectionProposal(id)
  );
  ipcMain.handle(
    REVIEW_PLAN_IPC_CHANNELS.saveArtifact,
    (_event, value: ReviewPlanArtifact) => store.saveArtifact(value)
  );
  ipcMain.handle(REVIEW_PLAN_IPC_CHANNELS.getArtifact, (_event, id: string) =>
    store.getArtifact(id)
  );
  ipcMain.handle(
    REVIEW_PLAN_IPC_CHANNELS.createPlan,
    (_event, value: ReviewPlan) => store.createPlan(value)
  );
  ipcMain.handle(
    REVIEW_PLAN_IPC_CHANNELS.listPlans,
    (_event, query?: ReviewPlanListQuery) => store.listPlans(query)
  );
  ipcMain.handle(
    REVIEW_PLAN_IPC_CHANNELS.getCurrentPlanBundle,
    (_event, id: string) => store.getCurrentPlanBundle(id)
  );
  ipcMain.handle(
    REVIEW_PLAN_IPC_CHANNELS.updatePlanStatus,
    (_event, id: string, status: ReviewPlan['status'], updatedAt: number) =>
      store.updatePlanStatus(id, status, updatedAt)
  );
  ipcMain.handle(
    REVIEW_PLAN_IPC_CHANNELS.archivePlan,
    (_event, id: string, updatedAt: number) => store.archivePlan(id, updatedAt)
  );
  ipcMain.handle(
    REVIEW_PLAN_IPC_CHANNELS.restorePlan,
    (_event, id: string, updatedAt: number) => store.restorePlan(id, updatedAt)
  );
  ipcMain.handle(REVIEW_PLAN_IPC_CHANNELS.deletePlan, (_event, id: string) =>
    store.deletePlan(id)
  );
  ipcMain.handle(
    REVIEW_PLAN_IPC_CHANNELS.commitPlanVersion,
    (_event, value: CommitReviewPlanVersionInput) =>
      store.commitPlanVersion(value)
  );
  ipcMain.handle(
    REVIEW_PLAN_IPC_CHANNELS.savePracticeAttempt,
    (_event, value: PracticeAttempt) => store.savePracticeAttempt(value)
  );
  ipcMain.handle(
    REVIEW_PLAN_IPC_CHANNELS.commitPracticeReview,
    (_event, value: CommitPracticeReviewInput) =>
      store.commitPracticeReview(value)
  );
  ipcMain.handle(
    REVIEW_PLAN_IPC_CHANNELS.saveCardMemoryState,
    (_event, value: CardMemoryState, expectedVersion?: number) =>
      store.saveCardMemoryState(value, expectedVersion)
  );
  ipcMain.handle(
    REVIEW_PLAN_IPC_CHANNELS.saveDailyQueueSnapshot,
    (_event, value: DailyQueueSnapshot) => store.saveDailyQueueSnapshot(value)
  );
  ipcMain.handle(
    REVIEW_PLAN_IPC_CHANNELS.saveGraphCheckpoint,
    (_event, value: ReviewPlanGraphCheckpoint) =>
      store.saveGraphCheckpoint(value)
  );
  ipcMain.handle(
    REVIEW_PLAN_IPC_CHANNELS.getGraphCheckpoint,
    (_event, threadId: string) => store.getGraphCheckpoint(threadId)
  );
  ipcMain.handle(
    REVIEW_PLAN_IPC_CHANNELS.saveGenerationJob,
    (_event, value: ReviewPlanGenerationJob) => store.saveGenerationJob(value)
  );
  ipcMain.handle(
    REVIEW_PLAN_IPC_CHANNELS.getGenerationJob,
    (_event, id: string) => store.getGenerationJob(id)
  );
  ipcMain.handle(REVIEW_PLAN_IPC_CHANNELS.listGenerationJobs, () =>
    store.listGenerationJobs()
  );
  ipcMain.handle(
    REVIEW_PLAN_IPC_CHANNELS.saveEvaluation,
    (_event, value: ReviewPlanEvaluation) => store.saveEvaluation(value)
  );
  ipcMain.handle(
    REVIEW_PLAN_IPC_CHANNELS.getLatestEvaluation,
    (_event, planId: string) => store.getLatestEvaluation(planId)
  );
  ipcMain.handle(
    REVIEW_PLAN_IPC_CHANNELS.savePendingPatch,
    (_event, value: ReviewPlanPendingPatchRecord) =>
      store.savePendingPatch(value)
  );
  ipcMain.handle(
    REVIEW_PLAN_IPC_CHANNELS.getPendingPatch,
    (_event, patchId: string) => store.getPendingPatch(patchId)
  );
  ipcMain.handle(
    REVIEW_PLAN_IPC_CHANNELS.getLatestPendingPatch,
    (_event, planId: string) => store.getLatestPendingPatch(planId)
  );
  ipcMain.handle(
    REVIEW_PLAN_IPC_CHANNELS.getPendingPatchByInputFingerprint,
    (_event, planId: string, baseVersionId: string, inputFingerprint: string) =>
      store.getPendingPatchByInputFingerprint(
        planId,
        baseVersionId,
        inputFingerprint
      )
  );
  ipcMain.handle(
    REVIEW_PLAN_IPC_CHANNELS.getPracticeCard,
    (_event, cardId: string) => store.getPracticeCard(cardId)
  );
  ipcMain.handle(
    REVIEW_PLAN_IPC_CHANNELS.listPracticeAttempts,
    (_event, cardId: string) => store.listPracticeAttempts(cardId)
  );
  ipcMain.handle(
    REVIEW_PLAN_IPC_CHANNELS.listCardMemoryStates,
    (_event, cardIds: string[]) => store.listCardMemoryStates(cardIds)
  );
  ipcMain.handle(
    REVIEW_PLAN_IPC_CHANNELS.listCardReviewLogs,
    (_event, cardIds: string[]) => store.listCardReviewLogs(cardIds)
  );
  ipcMain.handle(
    REVIEW_PLAN_IPC_CHANNELS.getDailyQueueSnapshot,
    (_event, queueDate: string) => store.getDailyQueueSnapshot(queueDate)
  );
  ipcMain.handle(
    REVIEW_PLAN_IPC_CHANNELS.saveExamResult,
    (
      _event,
      planId: string,
      planVersionId: string,
      result: ReviewPlanExamResult
    ) => store.saveExamResult(planId, planVersionId, result)
  );
  ipcMain.handle(
    REVIEW_PLAN_IPC_CHANNELS.listExamResults,
    (_event, planId: string) => store.listExamResults(planId)
  );
  ipcMain.handle(
    REVIEW_PLAN_IPC_CHANNELS.savePracticeSession,
    (_event, value: ReviewPracticeSession) => store.savePracticeSession(value)
  );
  ipcMain.handle(
    REVIEW_PLAN_IPC_CHANNELS.getPracticeSession,
    (_event, sessionId: string) => store.getPracticeSession(sessionId)
  );
  ipcMain.handle(
    REVIEW_PLAN_IPC_CHANNELS.getActivePracticeSession,
    (_event, planId: string) => store.getActivePracticeSession(planId)
  );
};
