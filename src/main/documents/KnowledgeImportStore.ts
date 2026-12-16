// 中文：知识导入正文及分块清单的 SQLite 真相源，进度保存采用事务与乐观锁。
import { join } from 'node:path';
import { restoreKnowledgeContext } from 'shared/documents/restoreKnowledgeContext';
import Database from 'better-sqlite3';
import { app } from 'electron';
import type {
  KnowledgeImportChunk,
  KnowledgeImportJob,
  KnowledgeImportProgressUpdate,
  KnowledgeImportStorage,
} from 'shared/documents/knowledgeImportTypes';
import {
  initializeKnowledgeImportDatabase,
  knowledgeImportFrozenSignature,
  validateKnowledgeImportJob,
} from './knowledgeImportDb';

/** 中文：显式连接支持组合层复用 interview-replay.sqlite 和确定性测试。 */
export interface KnowledgeImportStoreDependencies {
  /** 中文：测试或组合层提供的连接，连接生命周期由提供方管理。 */
  db?: Database.Database;
  /** 中文：可替换正式数据库路径；默认使用既有回放数据库文件。 */
  resolveDbPath?: () => string;
  /** 中文：重启恢复中断状态时使用的确定性时钟。 */
  now?: () => number;
}

/** 中文：同一事务写入正文与分块，禁止创建后静默覆盖更新版本。 */
export const createKnowledgeImportStore = (
  dependencies: KnowledgeImportStoreDependencies = {}
): KnowledgeImportStorage => {
  const db =
    dependencies.db ??
    new Database(
      dependencies.resolveDbPath?.() ??
        join(app.getPath('userData'), 'interview-replay.sqlite')
    );
  const now = dependencies.now ?? Date.now;
  initializeKnowledgeImportDatabase(db);

  const get = (id: string): KnowledgeImportJob | null => {
    const row = db
      .prepare(
        'SELECT revision, snapshotJson FROM KnowledgeImportJobs WHERE id = ?'
      )
      .get(id) as { revision: number; snapshotJson: string } | undefined;
    if (!row) return null;
    const rows = db
      .prepare(
        'SELECT snapshotJson FROM KnowledgeImportChunks WHERE jobId = ? ORDER BY ordinal'
      )
      .all(id) as Array<{ snapshotJson: string }>;
    return {
      ...JSON.parse(row.snapshotJson),
      revision: row.revision,
      chunks: rows.map(
        chunk => JSON.parse(chunk.snapshotJson) as KnowledgeImportChunk
      ),
    };
  };
  // 中文：事务内的存档必须存在，异常时显式失败而非依赖非空断言。
  const requireJob = (id: string): KnowledgeImportJob => {
    const job = get(id);
    if (!job) throw new Error('knowledge_import_missing');
    return job;
  };
  const writeSnapshot = (job: KnowledgeImportJob): void => {
    const { chunks, ...snapshot } = job;
    db.prepare(`INSERT INTO KnowledgeImportJobs (id, revision, status, createdAt, snapshotJson)
      VALUES (?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET
      revision = excluded.revision, status = excluded.status, snapshotJson = excluded.snapshotJson`).run(
      job.id,
      job.revision,
      job.status,
      job.createdAt,
      JSON.stringify(snapshot)
    );
    const insert =
      db.prepare(`INSERT INTO KnowledgeImportChunks (jobId, id, ordinal, snapshotJson, status)
      VALUES (?, ?, ?, ?, ?)`);
    db.prepare('DELETE FROM KnowledgeImportChunks WHERE jobId = ?').run(job.id);
    for (const chunk of chunks)
      insert.run(
        job.id,
        chunk.id,
        chunk.ordinal,
        JSON.stringify(chunk),
        chunk.status
      );
  };
  const save = db.transaction(
    (job: KnowledgeImportJob, expectedRevision: number) => {
      const existing = get(job.id);
      if (
        !existing ||
        existing.revision !== expectedRevision ||
        knowledgeImportFrozenSignature(existing) !==
          knowledgeImportFrozenSignature(job)
      ) {
        throw new Error('knowledge_import_conflict');
      }
      validateKnowledgeImportJob(job);
      for (let index = 0; index < existing.chunks.length; index += 1) {
        if (
          existing.chunks[index]?.status === 'acknowledged' &&
          job.chunks[index]?.status !== 'acknowledged'
        ) {
          throw new Error('knowledge_import_ack_regression');
        }
      }
      const next = {
        ...job,
        createdAt: existing.createdAt,
        revision: expectedRevision + 1,
      };
      writeSnapshot(next);
      return requireJob(next.id);
    }
  );

  /** 中文：高频进度只修改任务快照中的小字段和指定分块，冻结正文不参与重写。 */
  const updateProgress = db.transaction(
    (
      /** 中文：经 Preload 传入的轻量进度补丁，不能携带正文或更改冻结路由。 */
      input: KnowledgeImportProgressUpdate
    ) => {
      const row = db
        .prepare(
          'SELECT revision, snapshotJson FROM KnowledgeImportJobs WHERE id = ?'
        )
        .get(input.id) as
        | { revision: number; snapshotJson: string }
        | undefined;
      if (!row || row.revision !== input.expectedRevision) {
        throw new Error('knowledge_import_conflict');
      }
      if (!Number.isSafeInteger(input.updatedAt) || input.updatedAt < 0) {
        throw new Error('knowledge_import_progress_invalid');
      }
      if (
        ![
          'awaiting_confirmation',
          'indexing',
          'paused',
          'ready',
          'failed',
          'cancelled',
          'interrupted',
        ].includes(input.status)
      ) {
        throw new Error('knowledge_import_progress_invalid');
      }
      const validReasons = new Set([
        'indexing_failed',
        'embedding_failed',
        'vector_store_failed',
        'cancelled',
        'interrupted',
      ]);
      if (input.reason !== null && !validReasons.has(input.reason as string)) {
        throw new Error('knowledge_import_progress_invalid');
      }
      if (typeof input.deletionPending !== 'boolean') {
        throw new Error('knowledge_import_progress_invalid');
      }
      const chunkIds = new Set<string>();
      const readChunk = db.prepare(
        'SELECT snapshotJson, status FROM KnowledgeImportChunks WHERE jobId = ? AND id = ?'
      );
      const writeChunk = db.prepare(
        'UPDATE KnowledgeImportChunks SET snapshotJson = ?, status = ? WHERE jobId = ? AND id = ?'
      );
      for (const patch of input.chunkUpdates) {
        if (chunkIds.has(patch.id))
          throw new Error('knowledge_manifest_invalid');
        chunkIds.add(patch.id);
        if (
          !['pending', 'writing', 'acknowledged', 'failed'].includes(
            patch.status
          ) ||
          !Number.isSafeInteger(patch.attempts) ||
          patch.attempts < 0
        ) {
          throw new Error('knowledge_import_progress_invalid');
        }
        const current = readChunk.get(input.id, patch.id) as
          | {
              snapshotJson: string;
              status: KnowledgeImportChunk['status'];
            }
          | undefined;
        if (!current) throw new Error('knowledge_manifest_invalid');
        if (
          current.status === 'acknowledged' &&
          patch.status !== 'acknowledged'
        ) {
          throw new Error('knowledge_import_ack_regression');
        }
        const currentChunk = JSON.parse(
          current.snapshotJson
        ) as KnowledgeImportChunk;
        if (patch.attempts < currentChunk.attempts)
          throw new Error('knowledge_import_attempt_regression');
        if (
          patch.status === 'acknowledged' &&
          (!Number.isSafeInteger(patch.acknowledgedAt) ||
            (patch.acknowledgedAt ?? -1) < 0)
        ) {
          throw new Error('knowledge_import_progress_invalid');
        }
        const {
          acknowledgedAt: _oldAcknowledgement,
          ...withoutAcknowledgement
        } = currentChunk;
        const nextChunk: KnowledgeImportChunk = {
          ...withoutAcknowledgement,
          status: patch.status,
          attempts: patch.attempts,
          ...(patch.status === 'acknowledged'
            ? { acknowledgedAt: patch.acknowledgedAt }
            : {}),
        };
        writeChunk.run(
          JSON.stringify(nextChunk),
          nextChunk.status,
          input.id,
          patch.id
        );
      }

      if (input.status === 'ready') {
        const unconfirmed = db
          .prepare(
            `SELECT COUNT(*) AS count FROM KnowledgeImportChunks WHERE jobId = ? AND status != 'acknowledged'`
          )
          .get(input.id) as { count: number };
        if (unconfirmed.count > 0)
          throw new Error('knowledge_import_unconfirmed');
      }

      const snapshot = JSON.parse(row.snapshotJson) as Omit<
        KnowledgeImportJob,
        'chunks'
      >;
      snapshot.status = input.status;
      snapshot.updatedAt = input.updatedAt;
      snapshot.revision = input.expectedRevision + 1;
      if (input.reason === null) snapshot.reason = undefined;
      else if (input.reason !== undefined) snapshot.reason = input.reason;
      if (input.metrics !== undefined) snapshot.metrics = input.metrics;
      if (input.deletionPending) snapshot.deletionPending = true;
      else snapshot.deletionPending = undefined;
      const result = db
        .prepare(
          'UPDATE KnowledgeImportJobs SET revision = ?, status = ?, snapshotJson = ? WHERE id = ? AND revision = ?'
        )
        .run(
          input.expectedRevision + 1,
          input.status,
          JSON.stringify(snapshot),
          input.id,
          input.expectedRevision
        );
      if (result.changes !== 1) throw new Error('knowledge_import_conflict');
      return requireJob(input.id);
    }
  );

  // 中文：只在主进程首次打开存储时恢复中断标记，绝不重发 OCR/Embedding。
  const interrupted = db
    .prepare("SELECT id FROM KnowledgeImportJobs WHERE status = 'indexing'")
    .all() as Array<{ id: string }>;
  for (const { id } of interrupted) {
    const job = requireJob(id);
    save(
      {
        ...job,
        status: 'interrupted',
        reason: 'interrupted',
        updatedAt: now(),
        chunks: job.chunks.map(chunk =>
          chunk.status === 'writing' ? { ...chunk, status: 'pending' } : chunk
        ),
      },
      job.revision
    );
  }

  return {
    restoreContext: async input => {
      if (!input || typeof input.knowledgeBaseId !== 'string' || typeof input.documentVersion !== 'string' || typeof input.chunkId !== 'string' || typeof input.matchedContent !== 'string' || input.matchedContent.length > 10000 || !input.knowledgeBaseId || !input.documentVersion || !input.chunkId || input.chunkId.length > 128 || input.documentVersion.length > 256 || input.knowledgeBaseId.length > 256) return null;
      const rows = db.prepare(`SELECT j.snapshotJson AS job, c.snapshotJson AS chunk
        FROM KnowledgeImportChunks c JOIN KnowledgeImportJobs j ON j.id = c.jobId
        WHERE c.id = ? AND c.status = 'acknowledged' AND j.status = 'ready'
        AND json_extract(j.snapshotJson, '$.knowledgeBaseId') = ?
        AND json_extract(j.snapshotJson, '$.documentVersion') = ? LIMIT 2`)
        .all(input.chunkId, input.knowledgeBaseId, input.documentVersion) as Array<{job:string; chunk:string}>;
      if (rows.length !== 1) return null;
      const job = JSON.parse(rows[0].job) as KnowledgeImportJob;
      if (job.deletionPending) return null;
      const chunk = JSON.parse(rows[0].chunk) as KnowledgeImportChunk;
      if (chunk.text.trim() !== input.matchedContent.trim()) return null;
      const page = job.document.pages.find(item => item.pageNumber === chunk.pageNumber);
      if (!page || chunk.sourceStart === undefined || chunk.sourceEnd === undefined) return null;
      return restoreKnowledgeContext({ pageText: page.text || page.blocks.map(block => block.text).join('\n'), sourceStart: chunk.sourceStart, sourceEnd: chunk.sourceEnd, content: chunk.text, contentKind: chunk.contentKind });
    },
    create: async job =>
      db.transaction(() => {
        validateKnowledgeImportJob(job);
        const existing = get(job.id);
        if (existing) {
          if (
            knowledgeImportFrozenSignature(existing) !==
            knowledgeImportFrozenSignature(job)
          ) {
            throw new Error('knowledge_import_conflict');
          }
          return existing;
        }
        writeSnapshot({ ...job, revision: 0 });
        return requireJob(job.id);
      })(),
    get: async id => get(id),
    list: async () =>
      (
        db
          .prepare('SELECT id FROM KnowledgeImportJobs ORDER BY createdAt, id')
          .all() as Array<{ id: string }>
      ).map(row => requireJob(row.id)),
    save: async (job, expectedRevision) => save(job, expectedRevision),
    updateProgress: async input => updateProgress.immediate(input),
    remove: async id => {
      db.prepare('DELETE FROM KnowledgeImportJobs WHERE id = ?').run(id);
    },
  };
};
