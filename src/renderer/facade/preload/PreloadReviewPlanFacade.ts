// Preload API 到 Renderer 复习计划领域端口的薄适配器。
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
import type { ReviewPlanFacade } from '../domain/ReviewPlanFacade';

const api = () =>
  typeof window === 'undefined' ? undefined : window.App?.reviewPlan;

/** 读取 contextIsolation 暴露的计划 API，缺失时给出稳定错误。 */
const requireApi = () => {
  const value = api();
  if (!value) throw new Error('review_plan_api_unavailable');
  return value;
};

/** 将 Renderer 用例委托给受 contextIsolation 保护的 Preload。 */
export class PreloadReviewPlanFacade implements ReviewPlanFacade {
  saveStudyDirectionProposal(value: StudyDirectionProposal) {
    return requireApi().saveStudyDirectionProposal(value);
  }
  getStudyDirectionProposal(id: string) {
    return requireApi().getStudyDirectionProposal(id);
  }
  saveArtifact(value: ReviewPlanArtifact) {
    return requireApi().saveArtifact(value);
  }
  getArtifact(id: string) {
    return requireApi().getArtifact(id);
  }
  createPlan(value: ReviewPlan) {
    return requireApi().createPlan(value);
  }
  async listPlans(query?: ReviewPlanListQuery): Promise<ReviewPlan[]> {
    return (await api()?.listPlans(query)) ?? [];
  }
  async getCurrentPlanBundle(
    id: string
  ): Promise<ReviewPlanVersionBundle | null> {
    return (await api()?.getCurrentPlanBundle(id)) ?? null;
  }
  updatePlanStatus(
    id: string,
    status: ReviewPlan['status'],
    updatedAt: number
  ) {
    return requireApi().updatePlanStatus(id, status, updatedAt);
  }
  archivePlan(id: string, updatedAt: number) {
    return requireApi().archivePlan(id, updatedAt);
  }
  restorePlan(id: string, updatedAt: number) {
    return requireApi().restorePlan(id, updatedAt);
  }
  deletePlan(id: string) {
    return requireApi().deletePlan(id);
  }
  commitPlanVersion(value: CommitReviewPlanVersionInput) {
    return requireApi().commitPlanVersion(value);
  }
  savePracticeAttempt(value: PracticeAttempt) {
    return requireApi().savePracticeAttempt(value);
  }
  commitPracticeReview(value: CommitPracticeReviewInput) {
    return requireApi().commitPracticeReview(value);
  }
  saveCardMemoryState(value: CardMemoryState, expectedVersion?: number) {
    return requireApi().saveCardMemoryState(value, expectedVersion);
  }
  saveDailyQueueSnapshot(value: DailyQueueSnapshot) {
    return requireApi().saveDailyQueueSnapshot(value);
  }
  saveGraphCheckpoint(value: ReviewPlanGraphCheckpoint) {
    return requireApi().saveGraphCheckpoint(value);
  }
  async getGraphCheckpoint(
    threadId: string
  ): Promise<ReviewPlanGraphCheckpoint | null> {
    return (await api()?.getGraphCheckpoint(threadId)) ?? null;
  }
  saveGenerationJob(value: ReviewPlanGenerationJob) {
    return requireApi().saveGenerationJob(value);
  }
  async getGenerationJob(id: string): Promise<ReviewPlanGenerationJob | null> {
    return (await api()?.getGenerationJob(id)) ?? null;
  }
  async listGenerationJobs(): Promise<ReviewPlanGenerationJob[]> {
    return (await api()?.listGenerationJobs()) ?? [];
  }
  saveEvaluation(value: ReviewPlanEvaluation) {
    return requireApi().saveEvaluation(value);
  }
  async getLatestEvaluation(
    planId: string
  ): Promise<ReviewPlanEvaluation | null> {
    return (await api()?.getLatestEvaluation(planId)) ?? null;
  }
  savePendingPatch(value: ReviewPlanPendingPatchRecord) {
    return requireApi().savePendingPatch(value);
  }
  async getPendingPatch(
    id: string
  ): Promise<ReviewPlanPendingPatchRecord | null> {
    return (await api()?.getPendingPatch(id)) ?? null;
  }
  async getLatestPendingPatch(
    planId: string
  ): Promise<ReviewPlanPendingPatchRecord | null> {
    return (await api()?.getLatestPendingPatch(planId)) ?? null;
  }
  async getPendingPatchByInputFingerprint(
    planId: string,
    baseVersionId: string,
    inputFingerprint: string
  ): Promise<ReviewPlanPendingPatchRecord | null> {
    return (
      (await api()?.getPendingPatchByInputFingerprint(
        planId,
        baseVersionId,
        inputFingerprint
      )) ?? null
    );
  }
  async getPracticeCard(cardId: string): Promise<ReviewPracticeCard | null> {
    return (await api()?.getPracticeCard(cardId)) ?? null;
  }
  async listPracticeAttempts(cardId: string): Promise<PracticeAttempt[]> {
    return (await api()?.listPracticeAttempts(cardId)) ?? [];
  }
  async listCardMemoryStates(cardIds: string[]): Promise<CardMemoryState[]> {
    return (await api()?.listCardMemoryStates(cardIds)) ?? [];
  }
  async listCardReviewLogs(cardIds: string[]): Promise<CardReviewLog[]> {
    return (await api()?.listCardReviewLogs(cardIds)) ?? [];
  }
  async getDailyQueueSnapshot(
    queueDate: string
  ): Promise<DailyQueueSnapshot | null> {
    return (await api()?.getDailyQueueSnapshot(queueDate)) ?? null;
  }
  saveExamResult(
    planId: string,
    planVersionId: string,
    result: ReviewPlanExamResult
  ) {
    return requireApi().saveExamResult(planId, planVersionId, result);
  }
  async listExamResults(planId: string): Promise<ReviewPlanExamResult[]> {
    return (await api()?.listExamResults(planId)) ?? [];
  }
  savePracticeSession(value: ReviewPracticeSession) {
    return requireApi().savePracticeSession(value);
  }
  async getPracticeSession(id: string): Promise<ReviewPracticeSession | null> {
    return (await api()?.getPracticeSession(id)) ?? null;
  }
  async getActivePracticeSession(
    planId: string
  ): Promise<ReviewPracticeSession | null> {
    return (await api()?.getActivePracticeSession(planId)) ?? null;
  }
}

/** 创建生产环境复习计划 Facade。 */
export const createPreloadReviewPlanFacade = (): ReviewPlanFacade =>
  new PreloadReviewPlanFacade();
