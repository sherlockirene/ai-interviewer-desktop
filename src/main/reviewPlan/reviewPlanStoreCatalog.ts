// 复习方向、AI 产物与计划只读快照的 SQLite 操作。
import type Database from 'better-sqlite3';
import type {
  ReviewPlan,
  ReviewPlanArtifact,
  ReviewPlanEvaluation,
  ReviewPlanGenerationJob,
  ReviewPlanGraphCheckpoint,
  ReviewPlanListQuery,
  ReviewPlanPendingPatchRecord,
  StudyDirectionProposal,
} from 'shared/review-plan/types';
import { getCurrentPlanBundle as loadCurrentPlanBundle } from './reviewPlanStoreBundle';
import { createReviewPlanStoreCatalogWrites } from './reviewPlanStoreCatalogWrites';
import { createReviewPlanStoreLifecycle } from './reviewPlanStoreLifecycle';
import { mapReviewPlan } from './reviewPlanStoreMappers';
import { createReviewPlanStorePracticeReads } from './reviewPlanStorePracticeReads';

/** 将 JSON 文本恢复为指定共享契约。 */
const parseJson = <T>(/** 数据库中的 JSON 文本。 */ value: unknown): T =>
  JSON.parse(String(value)) as T;

/** 创建方向、产物和计划目录操作。 */
export const createReviewPlanStoreCatalog = (
  /** 已完成计划表初始化的数据库连接。 */ db: Database.Database
) => {
  const {
    listExamResults,
    getPracticeCard,
    listPracticeAttempts,
    listCardMemoryStates,
    listCardReviewLogs,
    getDailyQueueSnapshot,
  } = createReviewPlanStorePracticeReads(db, parseJson);
  const getCurrentPlanBundle = (planId: string) =>
    loadCurrentPlanBundle(db, planId);
  const { updatePlanStatus, archivePlan, restorePlan, deletePlan } =
    createReviewPlanStoreLifecycle(db);
  const writes = createReviewPlanStoreCatalogWrites(db, parseJson);

  const getStudyDirectionProposal = async (
    /** 方向提案标识。 */ proposalId: string
  ): Promise<StudyDirectionProposal | null> => {
    const row = db
      .prepare('SELECT * FROM StudyDirectionProposals WHERE id = ?')
      .get(proposalId) as Record<string, unknown> | undefined;
    if (!row) return null;
    return {
      id: String(row.id),
      source: parseJson(row.sourceJson),
      suggestion: parseJson(row.suggestionJson),
      relatedCardIds: parseJson(row.relatedCardIds),
      inputFingerprint: String(row.inputFingerprint),
      status: row.status as StudyDirectionProposal['status'],
      createdAt: Number(row.createdAt),
      selectedAt:
        typeof row.selectedAt === 'number' ? row.selectedAt : undefined,
    };
  };

  const getArtifact = async (
    /** AI 产物标识。 */ artifactId: string
  ): Promise<ReviewPlanArtifact | null> => {
    const row = db
      .prepare('SELECT * FROM ReviewPlanArtifacts WHERE id = ?')
      .get(artifactId) as Record<string, unknown> | undefined;
    return row
      ? {
          id: String(row.id),
          kind: row.kind as ReviewPlanArtifact['kind'],
          payload: parseJson(row.payloadJson),
          inputFingerprint: String(row.inputFingerprint),
          createdAt: Number(row.createdAt),
        }
      : null;
  };

  const getPendingPatch = async (
    /** 调整补丁标识。 */ patchId: string
  ): Promise<ReviewPlanPendingPatchRecord | null> => {
    const row = db
      .prepare('SELECT patchJson FROM PendingReviewPlanPatches WHERE id = ?')
      .get(patchId) as { patchJson: string } | undefined;
    return row ? parseJson<ReviewPlanPendingPatchRecord>(row.patchJson) : null;
  };

  const getLatestPendingPatch = async (
    /** 长期计划标识。 */ planId: string
  ): Promise<ReviewPlanPendingPatchRecord | null> => {
    const row = db
      .prepare(
        `SELECT patchJson FROM PendingReviewPlanPatches
         WHERE planId = ? ORDER BY createdAt DESC, id DESC LIMIT 1`
      )
      .get(planId) as { patchJson: string } | undefined;
    return row ? parseJson<ReviewPlanPendingPatchRecord>(row.patchJson) : null;
  };

  const getPendingPatchByInputFingerprint = async (
    /** 长期计划标识。 */
    planId: string,
    /** 生成补丁时读取的基础版本。 */
    baseVersionId: string,
    /** 调整输入稳定指纹。 */
    inputFingerprint: string
  ): Promise<ReviewPlanPendingPatchRecord | null> => {
    const rows = db
      .prepare(
        `SELECT patchJson FROM PendingReviewPlanPatches
         WHERE planId = ? AND baseVersionId = ?
         ORDER BY createdAt DESC, id DESC`
      )
      .all(planId, baseVersionId) as { patchJson: string }[];
    for (const row of rows) {
      const record = parseJson<ReviewPlanPendingPatchRecord>(row.patchJson);
      const artifact = db
        .prepare(
          'SELECT inputFingerprint FROM ReviewPlanArtifacts WHERE id = ?'
        )
        .get(record.patch.proposalArtifactId) as
        | { inputFingerprint: string }
        | undefined;
      if (artifact?.inputFingerprint === inputFingerprint) return record;
    }
    return null;
  };

  const listPlans = async (
    /** 是否包含或只读取归档计划。 */ query: ReviewPlanListQuery = {}
  ): Promise<ReviewPlan[]> =>
    (
      db
        .prepare(
          `SELECT * FROM ReviewPlans
           ${
             query.archivedOnly
               ? "WHERE status = 'archived'"
               : query.includeArchived
                 ? ''
                 : "WHERE status <> 'archived'"
           }
           ORDER BY updatedAt DESC, id ASC`
        )
        .all() as Record<string, unknown>[]
    ).map(mapReviewPlan);

  const getGenerationJob = async (
    /** 生成任务标识。 */ jobId: string
  ): Promise<ReviewPlanGenerationJob | null> => {
    const row = db
      .prepare('SELECT jobJson FROM ReviewPlanGenerationJobs WHERE id = ?')
      .get(jobId) as { jobJson: string } | undefined;
    return row ? parseJson<ReviewPlanGenerationJob>(row.jobJson) : null;
  };

  const listGenerationJobs = async (): Promise<ReviewPlanGenerationJob[]> =>
    (
      db
        .prepare(
          'SELECT jobJson FROM ReviewPlanGenerationJobs ORDER BY updatedAt DESC, id ASC'
        )
        .all() as Array<{ jobJson: string }>
    ).map(row => parseJson<ReviewPlanGenerationJob>(row.jobJson));

  const getGraphCheckpoint = async (
    /** 要恢复的 Graph 线程标识。 */ threadId: string
  ): Promise<ReviewPlanGraphCheckpoint | null> => {
    const row = db
      .prepare(
        `SELECT graphSchemaVersion, stateJson, updatedAt
         FROM ReviewPlanGraphCheckpoints WHERE threadId = ?`
      )
      .get(threadId) as
      | { graphSchemaVersion: number; stateJson: string; updatedAt: number }
      | undefined;
    return row
      ? {
          threadId,
          graphSchemaVersion: Number(row.graphSchemaVersion),
          state: parseJson<ReviewPlanGraphCheckpoint['state']>(row.stateJson),
          updatedAt: Number(row.updatedAt),
        }
      : null;
  };

  const getLatestEvaluation = async (
    /** 要读取最新评估的长期计划标识。 */ planId: string
  ): Promise<ReviewPlanEvaluation | null> => {
    const row = db
      .prepare(
        `SELECT evaluationJson FROM ReviewPlanEvaluations
         WHERE planId = ? ORDER BY createdAt DESC, id DESC LIMIT 1`
      )
      .get(planId) as { evaluationJson: string } | undefined;
    return row ? parseJson<ReviewPlanEvaluation>(row.evaluationJson) : null;
  };

  return {
    ...writes,
    getStudyDirectionProposal,
    getArtifact,
    getPendingPatch,
    getLatestPendingPatch,
    getPendingPatchByInputFingerprint,
    listPlans,
    getGenerationJob,
    listGenerationJobs,
    getLatestEvaluation,
    listExamResults,
    getGraphCheckpoint,
    getPracticeCard,
    listPracticeAttempts,
    listCardMemoryStates,
    listCardReviewLogs,
    getDailyQueueSnapshot,
    getCurrentPlanBundle,
    updatePlanStatus,
    archivePlan,
    restorePlan,
    deletePlan,
  };
};
