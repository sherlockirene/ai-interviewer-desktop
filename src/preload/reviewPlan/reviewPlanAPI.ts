// Renderer 可访问的复习计划 IPC 桥接。
import { ipcRenderer } from 'electron';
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
import type {
  CardQuestionSpeechAsset,
  SaveCardQuestionSpeechInput,
} from 'shared/tts/cardQuestionSpeech';

/** 创建不包含业务逻辑的复习计划 Preload API。 */
export const createReviewPlanAPI = () => ({
  /** 卡片拥有的持久语音，和实时 TTS 合成 IO 分离。 */
  getCardQuestionSpeech: (
    cardId: string
  ): Promise<CardQuestionSpeechAsset | null> =>
    ipcRenderer.invoke(REVIEW_PLAN_IPC_CHANNELS.getCardQuestionSpeech, cardId),
  /** 读取题卡关联的所有已保存朗读版本。 */
  getCardQuestionSpeechHistory: (
    cardId: string
  ): Promise<CardQuestionSpeechAsset[]> =>
    ipcRenderer.invoke(
      REVIEW_PLAN_IPC_CHANNELS.getCardQuestionSpeechHistory,
      cardId
    ),
  /** 删除用户明确移除的卡片朗读资产。 */
  deleteCardQuestionSpeech: (cardId: string, assetId: string): Promise<void> =>
    ipcRenderer.invoke(
      REVIEW_PLAN_IPC_CHANNELS.deleteCardQuestionSpeech,
      cardId,
      assetId
    ),
  saveCardQuestionSpeech: (
    input: SaveCardQuestionSpeechInput
  ): Promise<CardQuestionSpeechAsset> =>
    ipcRenderer.invoke(REVIEW_PLAN_IPC_CHANNELS.saveCardQuestionSpeech, input),
  saveStudyDirectionProposal: (
    /** 方向提案。 */ value: StudyDirectionProposal
  ) =>
    ipcRenderer.invoke(
      REVIEW_PLAN_IPC_CHANNELS.saveStudyDirectionProposal,
      value
    ),
  getStudyDirectionProposal: (/** 方向标识。 */ id: string) =>
    ipcRenderer.invoke(REVIEW_PLAN_IPC_CHANNELS.getStudyDirectionProposal, id),
  saveArtifact: (/** AI 产物。 */ value: ReviewPlanArtifact) =>
    ipcRenderer.invoke(REVIEW_PLAN_IPC_CHANNELS.saveArtifact, value),
  getArtifact: (/** AI 产物标识。 */ id: string) =>
    ipcRenderer.invoke(REVIEW_PLAN_IPC_CHANNELS.getArtifact, id),
  createPlan: (/** 生成态计划。 */ value: ReviewPlan) =>
    ipcRenderer.invoke(REVIEW_PLAN_IPC_CHANNELS.createPlan, value),
  listPlans: (/** 归档可见性。 */ query?: ReviewPlanListQuery) =>
    ipcRenderer.invoke(REVIEW_PLAN_IPC_CHANNELS.listPlans, query),
  getCurrentPlanBundle: (/** 计划标识。 */ id: string) =>
    ipcRenderer.invoke(REVIEW_PLAN_IPC_CHANNELS.getCurrentPlanBundle, id),
  updatePlanStatus: (
    /** 计划标识。 */ id: string,
    /** 新生命周期状态。 */ status: ReviewPlan['status'],
    /** 更新时间。 */ updatedAt: number
  ) =>
    ipcRenderer.invoke(
      REVIEW_PLAN_IPC_CHANNELS.updatePlanStatus,
      id,
      status,
      updatedAt
    ),
  archivePlan: (
    /** 计划标识。 */ id: string,
    /** 归档时间。 */ updatedAt: number
  ) => ipcRenderer.invoke(REVIEW_PLAN_IPC_CHANNELS.archivePlan, id, updatedAt),
  restorePlan: (
    /** 计划标识。 */ id: string,
    /** 恢复时间。 */ updatedAt: number
  ) => ipcRenderer.invoke(REVIEW_PLAN_IPC_CHANNELS.restorePlan, id, updatedAt),
  deletePlan: (/** 要永久删除的计划标识。 */ id: string) =>
    ipcRenderer.invoke(REVIEW_PLAN_IPC_CHANNELS.deletePlan, id),
  commitPlanVersion: (
    /** 不可变版本提交。 */ value: CommitReviewPlanVersionInput
  ) => ipcRenderer.invoke(REVIEW_PLAN_IPC_CHANNELS.commitPlanVersion, value),
  savePracticeAttempt: (/** 练习记录。 */ value: PracticeAttempt) =>
    ipcRenderer.invoke(REVIEW_PLAN_IPC_CHANNELS.savePracticeAttempt, value),
  commitPracticeReview: (
    /** 完成练习产生的原子提交。 */ value: CommitPracticeReviewInput
  ) => ipcRenderer.invoke(REVIEW_PLAN_IPC_CHANNELS.commitPracticeReview, value),
  saveCardMemoryState: (
    /** 新记忆状态。 */ value: CardMemoryState,
    /** 读取到的旧版本。 */ expectedVersion?: number
  ) =>
    ipcRenderer.invoke(
      REVIEW_PLAN_IPC_CHANNELS.saveCardMemoryState,
      value,
      expectedVersion
    ),
  saveDailyQueueSnapshot: (/** 今日队列。 */ value: DailyQueueSnapshot) =>
    ipcRenderer.invoke(REVIEW_PLAN_IPC_CHANNELS.saveDailyQueueSnapshot, value),
  saveGraphCheckpoint: (/** Graph 游标。 */ value: ReviewPlanGraphCheckpoint) =>
    ipcRenderer.invoke(REVIEW_PLAN_IPC_CHANNELS.saveGraphCheckpoint, value),
  getGraphCheckpoint: (/** Graph 线程标识。 */ threadId: string) =>
    ipcRenderer.invoke(REVIEW_PLAN_IPC_CHANNELS.getGraphCheckpoint, threadId),
  saveGenerationJob: (
    /** 完整计划生成任务。 */ value: ReviewPlanGenerationJob
  ) => ipcRenderer.invoke(REVIEW_PLAN_IPC_CHANNELS.saveGenerationJob, value),
  getGenerationJob: (/** 生成任务标识。 */ id: string) =>
    ipcRenderer.invoke(REVIEW_PLAN_IPC_CHANNELS.getGenerationJob, id),
  listGenerationJobs: () =>
    ipcRenderer.invoke(REVIEW_PLAN_IPC_CHANNELS.listGenerationJobs),
  saveEvaluation: (/** 确定性计划评估。 */ value: ReviewPlanEvaluation) =>
    ipcRenderer.invoke(REVIEW_PLAN_IPC_CHANNELS.saveEvaluation, value),
  getLatestEvaluation: (/** 长期计划标识。 */ planId: string) =>
    ipcRenderer.invoke(REVIEW_PLAN_IPC_CHANNELS.getLatestEvaluation, planId),
  savePendingPatch: (
    /** 已校验的调整补丁记录。 */ value: ReviewPlanPendingPatchRecord
  ) => ipcRenderer.invoke(REVIEW_PLAN_IPC_CHANNELS.savePendingPatch, value),
  getPendingPatch: (/** 调整补丁标识。 */ patchId: string) =>
    ipcRenderer.invoke(REVIEW_PLAN_IPC_CHANNELS.getPendingPatch, patchId),
  getLatestPendingPatch: (/** 长期计划标识。 */ planId: string) =>
    ipcRenderer.invoke(REVIEW_PLAN_IPC_CHANNELS.getLatestPendingPatch, planId),
  getPendingPatchByInputFingerprint: (
    /** 长期计划标识。 */
    planId: string,
    /** 生成补丁时读取的基础版本。 */
    baseVersionId: string,
    /** 调整输入稳定指纹。 */
    inputFingerprint: string
  ) =>
    ipcRenderer.invoke(
      REVIEW_PLAN_IPC_CHANNELS.getPendingPatchByInputFingerprint,
      planId,
      baseVersionId,
      inputFingerprint
    ),
  getPracticeCard: (/** 全局原子卡片标识。 */ cardId: string) =>
    ipcRenderer.invoke(REVIEW_PLAN_IPC_CHANNELS.getPracticeCard, cardId),
  listPracticeAttempts: (/** 卡片标识。 */ cardId: string) =>
    ipcRenderer.invoke(REVIEW_PLAN_IPC_CHANNELS.listPracticeAttempts, cardId),
  listCardMemoryStates: (/** 卡片标识集合。 */ cardIds: string[]) =>
    ipcRenderer.invoke(REVIEW_PLAN_IPC_CHANNELS.listCardMemoryStates, cardIds),
  listCardReviewLogs: (/** 卡片标识集合。 */ cardIds: string[]) =>
    ipcRenderer.invoke(REVIEW_PLAN_IPC_CHANNELS.listCardReviewLogs, cardIds),
  getDailyQueueSnapshot: (/** 本地队列日期。 */ queueDate: string) =>
    ipcRenderer.invoke(
      REVIEW_PLAN_IPC_CHANNELS.getDailyQueueSnapshot,
      queueDate
    ),
  saveExamResult: (
    /** 所属长期计划。 */ planId: string,
    /** 结算时锁定的版本。 */ planVersionId: string,
    /** 统一结算结果。 */ result: ReviewPlanExamResult
  ) =>
    ipcRenderer.invoke(
      REVIEW_PLAN_IPC_CHANNELS.saveExamResult,
      planId,
      planVersionId,
      result
    ),
  listExamResults: (/** 所属长期计划。 */ planId: string) =>
    ipcRenderer.invoke(REVIEW_PLAN_IPC_CHANNELS.listExamResults, planId),
  savePracticeSession: (
    /** 要创建或推进的专注复习会话。 */ value: ReviewPracticeSession
  ) => ipcRenderer.invoke(REVIEW_PLAN_IPC_CHANNELS.savePracticeSession, value),
  getPracticeSession: (/** 专注复习会话标识。 */ sessionId: string) =>
    ipcRenderer.invoke(REVIEW_PLAN_IPC_CHANNELS.getPracticeSession, sessionId),
  getActivePracticeSession: (/** 长期复习计划标识。 */ planId: string) =>
    ipcRenderer.invoke(
      REVIEW_PLAN_IPC_CHANNELS.getActivePracticeSession,
      planId
    ),
});

export type ReviewPlanAPI = ReturnType<typeof createReviewPlanAPI>;
