// 计划生命周期的 SQLite 操作：状态切换、归档、恢复与删除。
import type Database from 'better-sqlite3';
import type { ReviewPlan } from 'shared/review-plan/types';
import { deleteReviewPlan } from './reviewPlanDeletion';
import { mapReviewPlan } from './reviewPlanStoreMappers';

/** 创建计划生命周期操作。 */
export const createReviewPlanStoreLifecycle = (
  /** 已完成计划表初始化的数据库连接。 */ db: Database.Database
) => {
  const updatePlanStatus = async (
    /** 长期计划标识。 */ planId: string,
    /** 要切换到的生命周期状态。 */ status: ReviewPlan['status'],
    /** 状态更新时间。 */ updatedAt: number
  ): Promise<ReviewPlan | null> => {
    db.prepare(
      'UPDATE ReviewPlans SET status = ?, updatedAt = ? WHERE id = ?'
    ).run(status, updatedAt, planId);
    const row = db
      .prepare('SELECT * FROM ReviewPlans WHERE id = ?')
      .get(planId) as Record<string, unknown> | undefined;
    return row ? mapReviewPlan(row) : null;
  };

  const archivePlan = async (
    /** 要退出排期但保留全部数据的计划。 */ planId: string,
    /** 归档发生时间。 */ updatedAt: number
  ): Promise<ReviewPlan | null> => {
    const current = db
      .prepare('SELECT * FROM ReviewPlans WHERE id = ?')
      .get(planId) as Record<string, unknown> | undefined;
    if (!current) return null;
    if (current.status === 'archived') return mapReviewPlan(current);
    if (current.status === 'generating') {
      throw new Error('review_plan_archive_in_progress');
    }
    db.prepare(
      `UPDATE ReviewPlans
       SET status = 'archived', archivedFromStatus = ?, updatedAt = ?
       WHERE id = ?`
    ).run(current.status, updatedAt, planId);
    const archived = db
      .prepare('SELECT * FROM ReviewPlans WHERE id = ?')
      .get(planId) as Record<string, unknown>;
    return mapReviewPlan(archived);
  };

  const restorePlan = async (
    /** 要恢复可见性和归档前状态的计划。 */ planId: string,
    /** 恢复发生时间。 */ updatedAt: number
  ): Promise<ReviewPlan | null> => {
    const current = db
      .prepare('SELECT * FROM ReviewPlans WHERE id = ?')
      .get(planId) as Record<string, unknown> | undefined;
    if (!current) return null;
    if (current.status !== 'archived') return mapReviewPlan(current);
    const restoreStatus =
      current.archivedFromStatus === 'active' ||
      current.archivedFromStatus === 'paused' ||
      current.archivedFromStatus === 'completed' ||
      current.archivedFromStatus === 'generation_failed' ||
      current.archivedFromStatus === 'generation_cancelled'
        ? current.archivedFromStatus
        : 'paused';
    db.prepare(
      `UPDATE ReviewPlans
       SET status = ?, archivedFromStatus = NULL, updatedAt = ?
       WHERE id = ?`
    ).run(restoreStatus, updatedAt, planId);
    const restored = db
      .prepare('SELECT * FROM ReviewPlans WHERE id = ?')
      .get(planId) as Record<string, unknown>;
    return mapReviewPlan(restored);
  };

  const deletePlan = async (
    /** 只删除计划定义和专属工作流、保留卡片成长事实的计划标识。 */
    planId: string
  ): Promise<boolean> => deleteReviewPlan(db, planId);

  return { updatePlanStatus, archivePlan, restorePlan, deletePlan };
};
