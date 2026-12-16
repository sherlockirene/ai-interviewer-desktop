// 复习计划永久删除的边界清理：只删除计划定义与工作流，不删除卡片成长事实。
import type Database from 'better-sqlite3';
import type {
  DailyQueueSnapshot,
  ReviewPlanGenerationJob,
  ReviewPlanGraphCheckpoint,
} from 'shared/review-plan/types';

const ACTIVE_JOB_STATUSES = new Set<ReviewPlanGenerationJob['status']>([
  'queued',
  'generating',
  'validating',
  'repairing',
]);

/** 尝试解析 SQLite 中的 JSON；坏数据不应把清理范围扩展到未知实体。 */
const parseJson = <T>(
  /** 数据库存储的 JSON 文本。 */ value: string
): T | null => {
  try {
    return JSON.parse(value) as T;
  } catch {
    return null;
  }
};

/** 判断某个可恢复 Graph checkpoint 是否仍处于执行中。 */
const checkpointIsActive = (
  /** 已恢复的轻量 Graph 游标。 */ checkpoint: ReviewPlanGraphCheckpoint
): boolean => checkpoint.state.validationStatus === 'pending';

/** 永久删除一个复习计划及其专属定义，保留卡片、练习、音频、复盘与记忆。 */
export const deleteReviewPlan = (
  /** 已开启外键约束的复习计划数据库。 */ db: Database.Database,
  /** 要永久删除的计划标识。 */ planId: string
): boolean => {
  const exists = db
    .prepare('SELECT 1 FROM ReviewPlans WHERE id = ?')
    .get(planId);
  if (!exists) return false;

  const jobs = (
    db
      .prepare('SELECT id, jobJson FROM ReviewPlanGenerationJobs')
      .all() as Array<{ id: string; jobJson: string }>
  ).flatMap(row => {
    const job = parseJson<ReviewPlanGenerationJob>(row.jobJson);
    return job?.planId === planId ? [{ id: row.id, job }] : [];
  });
  const checkpoints = (
    db
      .prepare(
        'SELECT threadId, graphSchemaVersion, stateJson, updatedAt FROM ReviewPlanGraphCheckpoints'
      )
      .all() as Array<{
      threadId: string;
      graphSchemaVersion: number;
      stateJson: string;
      updatedAt: number;
    }>
  ).flatMap(row => {
    const state = parseJson<ReviewPlanGraphCheckpoint['state']>(row.stateJson);
    return state?.planId === planId
      ? [
          {
            threadId: row.threadId,
            graphSchemaVersion: row.graphSchemaVersion,
            state,
            updatedAt: row.updatedAt,
          },
        ]
      : [];
  });
  const hasPendingPatch = Boolean(
    db
      .prepare(
        "SELECT 1 FROM PendingReviewPlanPatches WHERE planId = ? AND status = 'pending' LIMIT 1"
      )
      .get(planId)
  );
  if (
    jobs.some(({ job }) => ACTIVE_JOB_STATUSES.has(job.status)) ||
    checkpoints.some(checkpointIsActive) ||
    hasPendingPatch
  ) {
    throw new Error('review_plan_delete_in_progress');
  }

  const versionArtifactIds = (
    db
      .prepare(
        `SELECT proposalArtifactId FROM ReviewPlanVersions
         WHERE planId = ? AND proposalArtifactId IS NOT NULL`
      )
      .all(planId) as Array<{ proposalArtifactId: string }>
  ).map(row => row.proposalArtifactId);
  const workflowArtifactIds = [
    ...jobs.flatMap(({ job }) =>
      job.proposalArtifactId ? [job.proposalArtifactId] : []
    ),
    ...checkpoints.flatMap(checkpoint => [
      ...(checkpoint.state.proposalArtifactId
        ? [checkpoint.state.proposalArtifactId]
        : []),
      ...(checkpoint.state.previousProposalArtifactId
        ? [checkpoint.state.previousProposalArtifactId]
        : []),
    ]),
  ];
  const artifactIds = [
    ...new Set([...versionArtifactIds, ...workflowArtifactIds]),
  ];

  return db.transaction(() => {
    // 完成和放弃的会话属于审计历史；只清理无法再继续的未完成会话。
    db.prepare(
      "DELETE FROM ReviewPracticeSessions WHERE planId = ? AND status = 'active'"
    ).run(planId);
    const queueRows = db
      .prepare('SELECT id, snapshotJson FROM DailyQueueSnapshots')
      .all() as Array<{ id: string; snapshotJson: string }>;
    for (const row of queueRows) {
      const snapshot = parseJson<DailyQueueSnapshot>(row.snapshotJson);
      if (snapshot?.items.some(item => item.planIds.includes(planId))) {
        // 队列是可再生缓存；删除受影响快照比猜测共享卡片的候选计数更安全。
        db.prepare('DELETE FROM DailyQueueSnapshots WHERE id = ?').run(row.id);
      }
    }

    db.prepare('DELETE FROM ReviewPlanEvaluations WHERE planId = ?').run(
      planId
    );
    db.prepare('DELETE FROM PendingReviewPlanPatches WHERE planId = ?').run(
      planId
    );
    db.prepare(
      `UPDATE ReviewPlanVersions SET baseVersionId = NULL
       WHERE planId = ?`
    ).run(planId);
    db.prepare('DELETE FROM ReviewPlanVersions WHERE planId = ?').run(planId);
    db.prepare('DELETE FROM ReviewPlans WHERE id = ?').run(planId);

    for (const { id } of jobs) {
      db.prepare('DELETE FROM ReviewPlanGenerationJobs WHERE id = ?').run(id);
    }
    for (const checkpoint of checkpoints) {
      db.prepare(
        'DELETE FROM ReviewPlanGraphCheckpoints WHERE threadId = ?'
      ).run(checkpoint.threadId);
    }
    for (const artifactId of artifactIds) {
      db.prepare(
        `DELETE FROM ReviewPlanArtifacts
         WHERE id = ? AND kind IN ('plan_proposal', 'plan_adjustment')`
      ).run(artifactId);
    }
    return true;
  })();
};
