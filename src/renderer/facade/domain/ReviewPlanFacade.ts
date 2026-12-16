// Renderer Application 层使用的复习计划 IO 边界。
import type {
  CardMemoryState,
  CardReviewLog,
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
  ReviewPlanVersionBundle,
  ReviewPracticeCard,
  ReviewPracticeSession,
  StudyDirectionProposal,
} from 'shared/review-plan/types';

/** Renderer 可使用的计划真相源；不反向依赖主进程实现。 */
export interface ReviewPlanFacade {
  saveStudyDirectionProposal(
    value: StudyDirectionProposal
  ): Promise<StudyDirectionProposal>;
  getStudyDirectionProposal(id: string): Promise<StudyDirectionProposal | null>;
  saveArtifact(value: ReviewPlanArtifact): Promise<ReviewPlanArtifact>;
  getArtifact(id: string): Promise<ReviewPlanArtifact | null>;
  createPlan(value: ReviewPlan): Promise<ReviewPlan>;
  listPlans(query?: ReviewPlanListQuery): Promise<ReviewPlan[]>;
  getCurrentPlanBundle(id: string): Promise<ReviewPlanVersionBundle | null>;
  updatePlanStatus(
    id: string,
    status: ReviewPlan['status'],
    updatedAt: number
  ): Promise<ReviewPlan | null>;
  /** 归档计划但保留计划与练习数据。 */
  archivePlan(id: string, updatedAt: number): Promise<ReviewPlan | null>;
  /** 恢复计划到归档前状态。 */
  restorePlan(id: string, updatedAt: number): Promise<ReviewPlan | null>;
  /** 永久删除计划定义与工作流，不删除卡片及成长记录。 */
  deletePlan(id: string): Promise<boolean>;
  commitPlanVersion(
    value: CommitReviewPlanVersionInput
  ): Promise<ReviewPlanVersionBundle>;
  savePracticeAttempt(value: PracticeAttempt): Promise<PracticeAttempt>;
  commitPracticeReview(
    value: CommitPracticeReviewInput
  ): Promise<PracticeAttempt>;
  saveCardMemoryState(
    value: CardMemoryState,
    expectedVersion?: number
  ): Promise<CardMemoryState>;
  saveDailyQueueSnapshot(
    value: DailyQueueSnapshot
  ): Promise<DailyQueueSnapshot>;
  saveGraphCheckpoint(
    value: ReviewPlanGraphCheckpoint
  ): Promise<ReviewPlanGraphCheckpoint>;
  getGraphCheckpoint(
    threadId: string
  ): Promise<ReviewPlanGraphCheckpoint | null>;
  saveGenerationJob(
    value: ReviewPlanGenerationJob
  ): Promise<ReviewPlanGenerationJob>;
  getGenerationJob(id: string): Promise<ReviewPlanGenerationJob | null>;
  listGenerationJobs(): Promise<ReviewPlanGenerationJob[]>;
  /** 按输入指纹幂等保存一次计划评估。 */
  saveEvaluation(value: ReviewPlanEvaluation): Promise<ReviewPlanEvaluation>;
  /** 读取计划最近一次已持久化评估。 */
  getLatestEvaluation(planId: string): Promise<ReviewPlanEvaluation | null>;
  /** 幂等保存或单向推进调整补丁。 */
  savePendingPatch(
    value: ReviewPlanPendingPatchRecord
  ): Promise<ReviewPlanPendingPatchRecord>;
  /** 按标识恢复调整补丁。 */
  getPendingPatch(id: string): Promise<ReviewPlanPendingPatchRecord | null>;
  /** 恢复计划最近一次调整补丁。 */
  getLatestPendingPatch(
    planId: string
  ): Promise<ReviewPlanPendingPatchRecord | null>;
  /** 按计划版本和输入指纹恢复已经持久化的调整补丁。 */
  getPendingPatchByInputFingerprint?(
    planId: string,
    baseVersionId: string,
    inputFingerprint: string
  ): Promise<ReviewPlanPendingPatchRecord | null>;
  getPracticeCard(cardId: string): Promise<ReviewPracticeCard | null>;
  listPracticeAttempts(cardId: string): Promise<PracticeAttempt[]>;
  listCardMemoryStates(cardIds: string[]): Promise<CardMemoryState[]>;
  listCardReviewLogs(cardIds: string[]): Promise<CardReviewLog[]>;
  getDailyQueueSnapshot(queueDate: string): Promise<DailyQueueSnapshot | null>;
  saveExamResult(
    planId: string,
    planVersionId: string,
    result: ReviewPlanExamResult
  ): Promise<ReviewPlanExamResult>;
  listExamResults(planId: string): Promise<ReviewPlanExamResult[]>;
  /** 创建或单向推进一轮可恢复的专注复习会话。 */
  savePracticeSession(
    value: ReviewPracticeSession
  ): Promise<ReviewPracticeSession>;
  /** 按会话标识恢复专注复习会话。 */
  getPracticeSession(id: string): Promise<ReviewPracticeSession | null>;
  /** 读取某计划最近一轮尚未完成的专注复习会话。 */
  getActivePracticeSession(
    planId: string
  ): Promise<ReviewPracticeSession | null>;
}
