// 卡片永久删除的数据库级联、墓碑和物理音频清理编排。
import type Database from 'better-sqlite3';
import type { Logger } from 'lib/logger/Logger';

/** 卡片永久删除所需的可替换依赖。 */
export interface ReplayCardDeletionDependencies {
  /** 与计划、练习共用的 SQLite 连接。 */
  db: Database.Database;
  /** 删除经过路径校验的物理音频文件。 */
  deleteAudioFile: (path: string) => Promise<void>;
  /** 提供可测试的删除时间。 */
  now: () => number;
  /** 记录低频文件清理失败，不记录回答或音频内容。 */
  logger: Logger;
}

const tableExists = (
  /** SQLite 连接。 */ db: Database.Database,
  /** 要检查的表名。 */ tableName: string
): boolean =>
  Boolean(
    db
      .prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?")
      .get(tableName)
  );

const parseJson = (/** 可能为空或损坏的 JSON。 */ value: unknown): unknown => {
  if (typeof value !== 'string' || !value.trim()) return undefined;
  try {
    return JSON.parse(value);
  } catch {
    return undefined;
  }
};

const collectStorageRefs = (
  /** 可能包含音频绑定的未知结构。 */ value: unknown,
  /** 去重后的物理路径集合。 */ output: Set<string>
): void => {
  if (Array.isArray(value)) {
    for (const item of value) collectStorageRefs(item, output);
    return;
  }
  if (!value || typeof value !== 'object') return;
  const record = value as Record<string, unknown>;
  if (typeof record.storageRef === 'string' && record.storageRef.trim()) {
    output.add(record.storageRef.trim());
  }
  for (const nested of Object.values(record)) {
    if (nested !== record.storageRef) collectStorageRefs(nested, output);
  }
};

const removeCardFromQueueSnapshots = (
  /** SQLite 连接。 */ db: Database.Database,
  /** 已删除的卡片标识。 */ cardId: string
): void => {
  if (!tableExists(db, 'DailyQueueSnapshots')) return;
  const rows = db
    .prepare('SELECT id, snapshotJson FROM DailyQueueSnapshots')
    .all() as Array<{ id: string; snapshotJson: string }>;
  const update = db.prepare(
    'UPDATE DailyQueueSnapshots SET snapshotJson = ? WHERE id = ?'
  );
  for (const row of rows) {
    const snapshot = parseJson(row.snapshotJson);
    if (!snapshot || typeof snapshot !== 'object') continue;
    const record = snapshot as Record<string, unknown>;
    if (!Array.isArray(record.items)) continue;
    const items = record.items.filter(item => {
      if (!item || typeof item !== 'object') return true;
      return (item as { cardId?: unknown }).cardId !== cardId;
    });
    if (items.length === record.items.length) continue;
    update.run(JSON.stringify({ ...record, items }), row.id);
  }
};

const markSessionReportsStale = (
  /** SQLite 连接。 */ db: Database.Database,
  /** 卡片原所属会话。 */ interviewId: string,
  /** 报告失效时间。 */ deletedAt: number
): void => {
  const row = db
    .prepare('SELECT metadata FROM InterviewSessions WHERE id = ?')
    .get(interviewId) as { metadata: string } | undefined;
  const metadata = parseJson(row?.metadata);
  if (!metadata || typeof metadata !== 'object') return;
  const next = { ...(metadata as Record<string, unknown>) };
  let changed = false;
  for (const key of ['review', 'interviewerReview']) {
    const report = next[key];
    if (!report || typeof report !== 'object') continue;
    next[key] = {
      ...(report as Record<string, unknown>),
      status: 'stale',
      updatedAt: deletedAt,
    };
    changed = true;
  }
  if (changed) {
    db.prepare('UPDATE InterviewSessions SET metadata = ? WHERE id = ?').run(
      JSON.stringify(next),
      interviewId
    );
  }
};

const retryPendingAudioCleanup = async (
  /** 删除编排依赖。 */ deps: ReplayCardDeletionDependencies
): Promise<void> => {
  const rows = deps.db
    .prepare('SELECT path, cardId FROM PendingAudioFileDeletions')
    .all() as Array<{ path: string; cardId: string }>;
  const remove = deps.db.prepare(
    'DELETE FROM PendingAudioFileDeletions WHERE path = ?'
  );
  const markFailed = deps.db.prepare(
    'UPDATE PendingAudioFileDeletions SET lastFailedAt = ? WHERE path = ?'
  );
  for (const row of rows) {
    try {
      await deps.deleteAudioFile(row.path);
      remove.run(row.path);
    } catch {
      markFailed.run(deps.now(), row.path);
      deps.logger.warn('replay.card.audio_cleanup.failed', {
        module: 'replay',
        operation: 'delete-card-audio',
        cardId: row.cardId,
      });
    }
  }
};

/** 永久清除卡片用户内容，并保留无内容墓碑维持不可变计划历史。 */
export const deleteReplayCardPermanently = async (
  /** 删除编排依赖。 */ deps: ReplayCardDeletionDependencies,
  /** 卡片当前所属会话。 */ interviewId: string,
  /** 要永久删除的卡片。 */ cardId: string
): Promise<boolean> => {
  const existing = deps.db
    .prepare(
      `SELECT metadata FROM Cards
       WHERE interviewId = ? AND cardId = ?
         AND archivedAt IS NULL AND deletedAt IS NULL`
    )
    .get(interviewId, cardId) as { metadata: string | null } | undefined;
  if (!existing) return false;

  const audioPaths = new Set<string>();
  collectStorageRefs(parseJson(existing.metadata), audioPaths);
  const deletedAt = deps.now();
  deps.db.transaction(() => {
    const artifactIds: string[] = [];
    if (tableExists(deps.db, 'PracticeAttempts')) {
      const attempts = deps.db
        .prepare(
          `SELECT audioBindings, aiReviewArtifactId
           FROM PracticeAttempts WHERE cardId = ?`
        )
        .all(cardId) as Array<{
        audioBindings: string;
        aiReviewArtifactId: string | null;
      }>;
      for (const attempt of attempts) {
        collectStorageRefs(parseJson(attempt.audioBindings), audioPaths);
        if (attempt.aiReviewArtifactId) {
          artifactIds.push(attempt.aiReviewArtifactId);
        }
      }
    }
    if (tableExists(deps.db, 'CardReviewLogs')) {
      deps.db
        .prepare('DELETE FROM CardReviewLogs WHERE cardId = ?')
        .run(cardId);
    }
    if (tableExists(deps.db, 'PracticeAttempts')) {
      deps.db
        .prepare('DELETE FROM PracticeAttempts WHERE cardId = ?')
        .run(cardId);
    }
    if (tableExists(deps.db, 'CardMemoryStates')) {
      deps.db
        .prepare('DELETE FROM CardMemoryStates WHERE cardId = ?')
        .run(cardId);
    }
    if (tableExists(deps.db, 'ReviewPlanArtifacts')) {
      const removeArtifact = deps.db.prepare(
        `DELETE FROM ReviewPlanArtifacts
         WHERE id = ? AND kind = 'attempt_review'`
      );
      for (const artifactId of artifactIds) removeArtifact.run(artifactId);
    }
    removeCardFromQueueSnapshots(deps.db, cardId);
    markSessionReportsStale(deps.db, interviewId, deletedAt);
    const enqueueAudioDeletion = deps.db.prepare(
      `INSERT INTO PendingAudioFileDeletions (
        path, cardId, createdAt, lastFailedAt
      ) VALUES (?, ?, ?, NULL)
      ON CONFLICT(path) DO NOTHING`
    );
    for (const audioPath of audioPaths) {
      enqueueAudioDeletion.run(audioPath, cardId, deletedAt);
    }
    deps.db
      .prepare(
        `UPDATE Cards SET
          interviewId = NULL,
          questionText = '',
          answerText = NULL,
          summary = NULL,
          tags = '[]',
          metadata = NULL,
          inputImages = NULL,
          finalTokenUsage = NULL,
          provider = NULL,
          model = NULL,
          performance = NULL,
          archivedAt = ?,
          deletedAt = ?
         WHERE interviewId = ? AND cardId = ?`
      )
      .run(deletedAt, deletedAt, interviewId, cardId);
  })();
  await retryPendingAudioCleanup(deps);
  return true;
};
