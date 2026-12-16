// 读取复习计划当前版本及其阶段、卡片和新增卡意图。
import type Database from 'better-sqlite3';
import { parseReviewPlanPolicy } from 'shared/review-plan/reviewPlanPolicyParser';
import type {
  NewCardIntent,
  ReviewPlanStage,
  ReviewPlanVersion,
  ReviewPlanVersionBundle,
} from 'shared/review-plan/types';
import { mapReviewPlan, mapReviewPlanCard } from './reviewPlanStoreMappers';

/** 将数据库 JSON 文本恢复为共享契约。 */
const parseJson = <T>(value: unknown): T => JSON.parse(String(value)) as T;

/** 读取计划当前版本及其完整内容快照。 */
export const getCurrentPlanBundle = async (
  /** 已完成计划表初始化的数据库连接。 */
  db: Database.Database,
  /** 长期计划标识。 */
  planId: string
): Promise<ReviewPlanVersionBundle | null> => {
  const planRow = db
    .prepare('SELECT * FROM ReviewPlans WHERE id = ?')
    .get(planId) as Record<string, unknown> | undefined;
  if (!planRow) return null;
  const plan = mapReviewPlan(planRow);
  if (!plan.currentVersionId) return null;
  const versionRow = db
    .prepare('SELECT * FROM ReviewPlanVersions WHERE id = ?')
    .get(plan.currentVersionId) as Record<string, unknown> | undefined;
  if (!versionRow) return null;
  const version: ReviewPlanVersion = {
    id: String(versionRow.id),
    planId: String(versionRow.planId),
    versionNumber: Number(versionRow.versionNumber),
    baseVersionId:
      typeof versionRow.baseVersionId === 'string'
        ? versionRow.baseVersionId
        : undefined,
    directionProposalId:
      typeof versionRow.directionProposalId === 'string'
        ? versionRow.directionProposalId
        : undefined,
    proposalArtifactId:
      typeof versionRow.proposalArtifactId === 'string'
        ? versionRow.proposalArtifactId
        : undefined,
    title: String(versionRow.title),
    goal: String(versionRow.goal),
    rationale: String(versionRow.rationale),
    durationDays: Number(versionRow.durationDays),
    dailyMinutes: Number(versionRow.dailyMinutes),
    intensity: versionRow.intensity as ReviewPlanVersion['intensity'],
    successCriteria: parseJson(versionRow.successCriteria),
    createdBy: versionRow.createdBy as ReviewPlanVersion['createdBy'],
    createdAt: Number(versionRow.createdAt),
  };
  const stageRows = db
    .prepare(
      'SELECT * FROM ReviewPlanStages WHERE planVersionId = ? ORDER BY stageOrder'
    )
    .all(version.id) as Record<string, unknown>[];
  const stages: ReviewPlanStage[] = stageRows.map(row => ({
    id: String(row.id),
    planVersionId: String(row.planVersionId),
    order: Number(row.stageOrder),
    title: String(row.title),
    objective: String(row.objective),
    focusAreas: parseJson(row.focusAreas),
    successCriteria: parseJson(row.successCriteria),
    kind: row.kind as ReviewPlanStage['kind'],
    returnToStageId:
      typeof row.returnToStageId === 'string' ? row.returnToStageId : undefined,
    maximumDurationDays:
      typeof row.maximumDurationDays === 'number'
        ? row.maximumDurationDays
        : undefined,
    policy: parseReviewPlanPolicy(row.policyJson, {
      planId,
      versionId: version.id,
      stageId: String(row.id),
    }),
  }));
  const cards = (
    db
      .prepare('SELECT * FROM ReviewPlanCards WHERE planVersionId = ?')
      .all(version.id) as Record<string, unknown>[]
  ).map(mapReviewPlanCard);
  const intentRows = db
    .prepare('SELECT * FROM NewCardIntents WHERE planVersionId = ?')
    .all(version.id) as Record<string, unknown>[];
  const newCardIntents: NewCardIntent[] = intentRows.map(row => ({
    id: String(row.id),
    planVersionId: String(row.planVersionId),
    stageId: String(row.stageId),
    proposal: parseJson(row.proposalJson),
    status: row.status as NewCardIntent['status'],
    generatedCardId:
      typeof row.generatedCardId === 'string' ? row.generatedCardId : undefined,
    createdAt: Number(row.createdAt),
    errorCode: typeof row.errorCode === 'string' ? row.errorCode : undefined,
  }));
  return { plan, version, stages, cards, newCardIntents };
};
