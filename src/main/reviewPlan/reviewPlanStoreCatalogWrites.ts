// 复习计划目录的写入操作；只负责幂等保存，不承载目录查询。
import type Database from 'better-sqlite3';
import type {
  ReviewPlanArtifact,
  ReviewPlanEvaluation,
  ReviewPlanExamResult,
  ReviewPlanPendingPatchRecord,
  StudyDirectionProposal,
} from 'shared/review-plan/types';
import { mapReviewPlanExamResult } from './reviewPlanStoreMappers';

type ParseJson = <T>(value: unknown) => T;

/** 创建方向、产物、调整补丁、评估与考试结果的写入操作。 */
export const createReviewPlanStoreCatalogWrites = (
  /** 已完成计划表初始化的数据库连接。 */ db: Database.Database,
  /** 将数据库 JSON 恢复为共享契约。 */ parseJson: ParseJson
) => {
  const saveStudyDirectionProposal = async (
    /** 要幂等保存的方向提案。 */ proposal: StudyDirectionProposal
  ): Promise<StudyDirectionProposal> => {
    db.prepare(
      `INSERT INTO StudyDirectionProposals (
        id, sourceKind, sourceJson, suggestionJson, relatedCardIds,
        inputFingerprint, status, createdAt, selectedAt
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        sourceKind = excluded.sourceKind,
        sourceJson = excluded.sourceJson,
        suggestionJson = excluded.suggestionJson,
        relatedCardIds = excluded.relatedCardIds,
        inputFingerprint = excluded.inputFingerprint,
        status = excluded.status,
        selectedAt = excluded.selectedAt`
    ).run(
      proposal.id,
      proposal.source.kind,
      JSON.stringify(proposal.source),
      JSON.stringify(proposal.suggestion),
      JSON.stringify(proposal.relatedCardIds),
      proposal.inputFingerprint,
      proposal.status,
      proposal.createdAt,
      proposal.selectedAt ?? null
    );
    return proposal;
  };

  const saveArtifact = async (
    /** 已解析的结构化 AI 产物。 */ artifact: ReviewPlanArtifact
  ): Promise<ReviewPlanArtifact> => {
    db.prepare(
      `INSERT INTO ReviewPlanArtifacts (
        id, kind, payloadJson, inputFingerprint, createdAt
      ) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        kind = excluded.kind,
        payloadJson = excluded.payloadJson,
        inputFingerprint = excluded.inputFingerprint,
        createdAt = excluded.createdAt`
    ).run(
      artifact.id,
      artifact.kind,
      JSON.stringify(artifact.payload),
      artifact.inputFingerprint,
      artifact.createdAt
    );
    return artifact;
  };

  const savePendingPatch = async (
    /** 要幂等保存或单向推进的计划调整补丁。 */
    record: ReviewPlanPendingPatchRecord
  ): Promise<ReviewPlanPendingPatchRecord> => {
    const existing = db
      .prepare(
        'SELECT patchJson, status FROM PendingReviewPlanPatches WHERE id = ?'
      )
      .get(record.patch.id) as
      | { patchJson: string; status: string }
      | undefined;
    if (existing && existing.status !== 'pending') {
      return parseJson<ReviewPlanPendingPatchRecord>(existing.patchJson);
    }
    db.prepare(
      `INSERT INTO PendingReviewPlanPatches (
        id, planId, baseVersionId, patchJson, status, createdAt, resolvedAt
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        patchJson = excluded.patchJson,
        status = excluded.status,
        resolvedAt = excluded.resolvedAt`
    ).run(
      record.patch.id,
      record.patch.planId,
      record.patch.baseVersionId,
      JSON.stringify(record),
      record.patch.status,
      record.patch.createdAt,
      record.patch.resolvedAt ?? null
    );
    return record;
  };

  const saveEvaluation = async (
    /** 按计划版本和输入指纹幂等保存的评估。 */
    evaluation: ReviewPlanEvaluation
  ): Promise<ReviewPlanEvaluation> => {
    const existingRow = db
      .prepare(
        `SELECT evaluationJson FROM ReviewPlanEvaluations
         WHERE planId = ? AND inputFingerprint = ?`
      )
      .get(evaluation.planId, evaluation.inputFingerprint) as
      | { evaluationJson: string }
      | undefined;
    const existing = existingRow
      ? parseJson<ReviewPlanEvaluation>(existingRow.evaluationJson)
      : undefined;
    if (existing && existing.id !== evaluation.id) return existing;
    if (
      existing?.aiStatus === 'ready' &&
      (evaluation.aiStatus === 'not_requested' ||
        evaluation.aiStatus === 'pending')
    ) {
      return existing;
    }
    if (
      existing &&
      existing?.aiStatus !== 'not_requested' &&
      evaluation.aiStatus === 'not_requested'
    ) {
      return existing;
    }
    db.prepare(
      `INSERT INTO ReviewPlanEvaluations (
        id, planId, planVersionId, evaluationJson, inputFingerprint, createdAt
      ) VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(planId, inputFingerprint) DO UPDATE SET
        evaluationJson = excluded.evaluationJson`
    ).run(
      evaluation.id,
      evaluation.planId,
      evaluation.planVersionId,
      JSON.stringify(evaluation),
      evaluation.inputFingerprint,
      evaluation.createdAt
    );
    const row = db
      .prepare(
        `SELECT evaluationJson FROM ReviewPlanEvaluations
         WHERE planId = ? AND inputFingerprint = ?`
      )
      .get(evaluation.planId, evaluation.inputFingerprint) as
      | { evaluationJson: string }
      | undefined;
    if (!row) throw new Error('review_plan_evaluation_save_failed');
    return parseJson<ReviewPlanEvaluation>(row.evaluationJson);
  };

  const saveExamResult = async (
    /** 所属长期计划。 */ planId: string,
    /** 结算时锁定的版本。 */ planVersionId: string,
    /** 统一结算结果。 */ result: ReviewPlanExamResult
  ): Promise<ReviewPlanExamResult> => {
    const existing = db
      .prepare(
        `SELECT planId, planVersionId FROM ReviewPlanExamResults
         WHERE id = ?`
      )
      .get(result.id) as { planId: string; planVersionId: string } | undefined;
    if (
      existing &&
      (existing.planId !== planId || existing.planVersionId !== planVersionId)
    ) {
      throw new Error('review_plan_exam_result_conflict');
    }
    db.prepare(
      `INSERT INTO ReviewPlanExamResults (
        id, planId, planVersionId, resultJson, completedAt
      ) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(id) DO NOTHING`
    ).run(
      result.id,
      planId,
      planVersionId,
      JSON.stringify(result),
      result.completedAt
    );
    const row = db
      .prepare('SELECT * FROM ReviewPlanExamResults WHERE id = ?')
      .get(result.id) as Record<string, unknown> | undefined;
    if (!row) throw new Error('review_plan_exam_result_save_failed');
    if (row.planId !== planId || row.planVersionId !== planVersionId) {
      throw new Error('review_plan_exam_result_conflict');
    }
    return mapReviewPlanExamResult(row);
  };

  return {
    saveStudyDirectionProposal,
    saveArtifact,
    savePendingPatch,
    saveEvaluation,
    saveExamResult,
  };
};
