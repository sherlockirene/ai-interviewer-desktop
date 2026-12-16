// 复习计划 SQLite 的原子写入与乐观锁事务。
import type Database from 'better-sqlite3';
import type {
  CommitReviewPlanVersionInput,
  ReviewPlan,
  ReviewPlanVersionBundle,
} from 'shared/review-plan/types';
import { mapReviewPlan } from './reviewPlanStoreMappers';
import { createReviewPlanStorePracticeWrites } from './reviewPlanStorePracticeWrites';

/** 创建存储写操作；所有方法共享同一个 SQLite 连接。 */
export const createReviewPlanStoreWrites = (
  /** 已完成计划表初始化的数据库连接。 */ db: Database.Database
) => {
  const getPlan = (/** 长期计划标识。 */ planId: string) => {
    const row = db
      .prepare('SELECT * FROM ReviewPlans WHERE id = ?')
      .get(planId) as Record<string, unknown> | undefined;
    return row ? mapReviewPlan(row) : null;
  };
  const practiceWrites = createReviewPlanStorePracticeWrites(db);

  const createPlan = async (
    /** 要幂等创建的生成态计划。 */ plan: ReviewPlan
  ): Promise<ReviewPlan> => {
    db.prepare(
      `INSERT INTO ReviewPlans (
        id, status, currentVersionId, graphSchemaVersion, createdAt, updatedAt
      ) VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO NOTHING`
    ).run(
      plan.id,
      plan.status,
      plan.currentVersionId ?? null,
      plan.graphSchemaVersion,
      plan.createdAt,
      plan.updatedAt
    );
    const persisted = getPlan(plan.id);
    if (!persisted) throw new Error('review_plan_create_failed');
    return persisted;
  };

  const commitPlanVersion = async (
    /** 待原子提交的不可变版本及其从属结构。 */ input: CommitReviewPlanVersionInput
  ): Promise<ReviewPlanVersionBundle> =>
    db.transaction(() => {
      const currentPlan = getPlan(input.planId);
      if (!currentPlan) throw new Error('review_plan_not_found');
      if (currentPlan.currentVersionId !== input.expectedBaseVersionId) {
        throw new Error('review_plan_version_conflict');
      }
      if (
        input.version.planId !== input.planId ||
        input.version.baseVersionId !== input.expectedBaseVersionId
      ) {
        throw new Error('review_plan_version_input_mismatch');
      }
      db.prepare(
        `INSERT INTO ReviewPlanVersions (
          id, planId, versionNumber, baseVersionId, directionProposalId,
          proposalArtifactId,
          title, goal, rationale, durationDays, dailyMinutes, intensity,
          successCriteria, createdBy, createdAt
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        input.version.id,
        input.version.planId,
        input.version.versionNumber,
        input.version.baseVersionId ?? null,
        input.version.directionProposalId ?? null,
        input.version.proposalArtifactId ?? null,
        input.version.title,
        input.version.goal,
        input.version.rationale,
        input.version.durationDays,
        input.version.dailyMinutes,
        input.version.intensity,
        JSON.stringify(input.version.successCriteria),
        input.version.createdBy,
        input.version.createdAt
      );
      const insertStage = db.prepare(
        `INSERT INTO ReviewPlanStages (
          id, planVersionId, stageOrder, title, objective, focusAreas,
          successCriteria, kind, returnToStageId, maximumDurationDays, policyJson
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const stage of input.stages) {
        insertStage.run(
          stage.id,
          stage.planVersionId,
          stage.order,
          stage.title,
          stage.objective,
          JSON.stringify(stage.focusAreas),
          JSON.stringify(stage.successCriteria),
          stage.kind,
          stage.returnToStageId ?? null,
          stage.maximumDurationDays ?? null,
          stage.policy ? JSON.stringify(stage.policy) : null
        );
      }
      const insertCard = db.prepare(
        `INSERT INTO ReviewPlanCards (
          planVersionId, stageId, cardId, priority, reason, source,
          baselineScore
        ) VALUES (?, ?, ?, ?, ?, ?, ?)`
      );
      for (const card of input.cards) {
        insertCard.run(
          card.planVersionId,
          card.stageId,
          card.cardId,
          card.priority,
          card.reason,
          card.source,
          card.baselineScore ?? null
        );
      }
      const insertIntent = db.prepare(
        `INSERT INTO NewCardIntents (
          id, planVersionId, stageId, proposalJson, status,
          generatedCardId, createdAt, errorCode
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const intent of input.newCardIntents) {
        insertIntent.run(
          intent.id,
          intent.planVersionId,
          intent.stageId,
          JSON.stringify(intent.proposal),
          intent.status,
          intent.generatedCardId ?? null,
          intent.createdAt,
          intent.errorCode ?? null
        );
      }
      db.prepare(
        `UPDATE ReviewPlans
         SET currentVersionId = ?, status = ?, updatedAt = ?
         WHERE id = ?`
      ).run(
        input.version.id,
        input.nextPlanStatus,
        input.committedAt,
        input.planId
      );
      const plan = getPlan(input.planId);
      if (!plan) throw new Error('review_plan_commit_failed');
      return {
        plan,
        version: input.version,
        stages: input.stages,
        cards: input.cards,
        newCardIntents: input.newCardIntents,
      };
    })();

  return {
    ...practiceWrites,
    createPlan,
    commitPlanVersion,
  };
};
