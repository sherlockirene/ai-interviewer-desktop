// 复习计划 SQLite 行到共享业务契约的纯映射。
import type {
  PracticeAttempt,
  ReviewPlan,
  ReviewPlanCard,
  ReviewPlanExamResult,
  ReviewPracticeCard,
} from 'shared/review-plan/types';
import {
  readMetadataExplanation,
  readMetadataKeyPoints,
} from '../interviewReplay/replayMetadata';
import { parseJsonObject } from '../interviewReplay/replayNormalize';

/** 将数据库计划行恢复为共享业务契约。 */
export const mapReviewPlan = (
  /** ReviewPlans 查询结果。 */ row: Record<string, unknown>
): ReviewPlan => ({
  id: String(row.id),
  status: row.status as ReviewPlan['status'],
  archivedFromStatus:
    typeof row.archivedFromStatus === 'string'
      ? (row.archivedFromStatus as ReviewPlan['archivedFromStatus'])
      : undefined,
  currentVersionId:
    typeof row.currentVersionId === 'string' ? row.currentVersionId : undefined,
  graphSchemaVersion: Number(row.graphSchemaVersion),
  createdAt: Number(row.createdAt),
  updatedAt: Number(row.updatedAt),
});

/** 将计划版本与原子卡片的关系行恢复为共享业务契约。 */
export const mapReviewPlanCard = (
  /** ReviewPlanCards 查询结果。 */ row: Record<string, unknown>
): ReviewPlanCard => ({
  planVersionId: String(row.planVersionId),
  stageId: String(row.stageId),
  cardId: String(row.cardId),
  priority: row.priority as ReviewPlanCard['priority'],
  reason: String(row.reason),
  source: row.source as ReviewPlanCard['source'],
  baselineScore:
    typeof row.baselineScore === 'number' ? row.baselineScore : undefined,
});

/** 将数据库练习行恢复为共享业务契约。 */
export const mapPracticeAttempt = (
  /** PracticeAttempts 查询结果。 */ row: Record<string, unknown>
): PracticeAttempt => ({
  id: String(row.id),
  cardId: String(row.cardId),
  planId: typeof row.planId === 'string' ? row.planId : undefined,
  planVersionId:
    typeof row.planVersionId === 'string' ? row.planVersionId : undefined,
  practiceMode:
    row.practiceMode === 'reinforcement'
      ? 'reinforcement'
      : row.practiceMode === 'consolidation'
        ? 'consolidation'
      : row.practiceMode === 'exam'
        ? 'exam'
        : 'scheduled',
  answerText: typeof row.answerText === 'string' ? row.answerText : undefined,
  audioBindings: JSON.parse(String(row.audioBindings)),
  selfRating:
    typeof row.selfRating === 'string'
      ? (row.selfRating as PracticeAttempt['selfRating'])
      : undefined,
  aiReviewArtifactId:
    typeof row.aiReviewArtifactId === 'string'
      ? row.aiReviewArtifactId
      : undefined,
  cardSnapshot: JSON.parse(String(row.cardSnapshot)),
  status: row.status as PracticeAttempt['status'],
  startedAt: Number(row.startedAt),
  completedAt:
    typeof row.completedAt === 'number' ? row.completedAt : undefined,
});

/** 将考试 JSON 行恢复为兼容旧版本字段的共享结果。 */
export const mapReviewPlanExamResult = (
  /** ReviewPlanExamResults 查询结果。 */ row: Record<string, unknown>
): ReviewPlanExamResult => {
  const raw = JSON.parse(
    String(row.resultJson)
  ) as Partial<ReviewPlanExamResult>;
  const attemptedCardIds = Array.isArray(raw.attemptedCardIds)
    ? raw.attemptedCardIds.filter(
        (cardId): cardId is string => typeof cardId === 'string'
      )
    : [];
  const passedCardIds = Array.isArray(raw.passedCardIds)
    ? raw.passedCardIds.filter(
        (cardId): cardId is string => typeof cardId === 'string'
      )
    : [];
  const failedCardIds = Array.isArray(raw.failedCardIds)
    ? raw.failedCardIds.filter(
        (cardId): cardId is string => typeof cardId === 'string'
      )
    : attemptedCardIds.filter(cardId => !passedCardIds.includes(cardId));
  const passRate =
    typeof raw.passRate === 'number'
      ? raw.passRate
      : attemptedCardIds.length > 0
        ? passedCardIds.length / attemptedCardIds.length
        : 0;
  const minimumPassRate =
    typeof raw.minimumPassRate === 'number' ? raw.minimumPassRate : 0.8;
  // 新记录的 passed 由 settleReviewPlanExam 生成；只有旧 JSON 缺失该字段时才做兼容推断，
  // 不重新替换完整结算记录的门槛结论。
  const passed =
    typeof raw.passed === 'boolean'
      ? raw.passed
      : passRate >= minimumPassRate && failedCardIds.length === 0;
  return {
    id: String(raw.id ?? row.id),
    ...(typeof row.planVersionId === 'string'
      ? { planVersionId: row.planVersionId }
      : {}),
    attemptedCardIds,
    passedCardIds,
    failedCardIds,
    passRate,
    minimumPassRate,
    passed,
    completedAt:
      typeof raw.completedAt === 'number'
        ? raw.completedAt
        : Number(row.completedAt),
  };
};

/** 将 Cards 行恢复为复习业务使用的原子卡片内容。 */
export const mapReviewPracticeCard = (
  /** 按全局 cardId 查询得到的 Cards 行。 */ row: Record<string, unknown>
): ReviewPracticeCard => ({
  cardId: String(row.cardId),
  sourceSessionId:
    typeof row.interviewId === 'string' ? row.interviewId : undefined,
  questionText: String(row.questionText ?? ''),
  summary: typeof row.summary === 'string' ? row.summary : undefined,
  keyPoints: readMetadataKeyPoints(row.metadata),
  explanation: readMetadataExplanation(row.metadata),
  metadata: row.metadata ? parseJsonObject(row.metadata, {}) : {},
  contentVersion: Math.max(1, Number(row.contentVersion) || 1),
});
