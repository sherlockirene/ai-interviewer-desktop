import { validate as isUuid } from '@langchain/core/utils/uuid';
// 中文：知识导入 SQLite 表结构与不可变清单校验，和回放共用同一数据库文件。
import type Database from 'better-sqlite3';
import type { KnowledgeImportJob } from 'shared/documents/knowledgeImportTypes';

/** 中文：仅增加本业务表，不迁移或重新索引旧知识库。 */
export const initializeKnowledgeImportDatabase = (
  db: Database.Database
): void => {
  db.pragma('foreign_keys = ON');
  db.exec(`
    CREATE TABLE IF NOT EXISTS KnowledgeImportJobs (
      id TEXT PRIMARY KEY,
      revision INTEGER NOT NULL,
      status TEXT NOT NULL,
      createdAt INTEGER NOT NULL,
      snapshotJson TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS KnowledgeImportChunks (
      jobId TEXT NOT NULL,
      id TEXT NOT NULL,
      ordinal INTEGER NOT NULL,
      snapshotJson TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      PRIMARY KEY (jobId, id),
      UNIQUE (jobId, ordinal),
      FOREIGN KEY (jobId) REFERENCES KnowledgeImportJobs(id) ON DELETE CASCADE
    );
  `);

  const columns = db.pragma('table_info(KnowledgeImportChunks)') as Array<{
    /** 中文：现有分块表中的列名。 */
    name: string;
  }>;
  if (!columns.some(column => column.name === 'status')) {
    db.transaction(() => {
      db.exec(
        "ALTER TABLE KnowledgeImportChunks ADD COLUMN status TEXT NOT NULL DEFAULT 'pending'"
      );
      const rows = db
        .prepare('SELECT jobId, id, snapshotJson FROM KnowledgeImportChunks')
        .all() as Array<{
        /** 中文：所属导入任务身份。 */
        jobId: string;
        /** 中文：分块稳定身份。 */
        id: string;
        /** 中文：升级前保存的完整分块快照。 */
        snapshotJson: string;
      }>;
      const update = db.prepare(
        'UPDATE KnowledgeImportChunks SET status = ? WHERE jobId = ? AND id = ?'
      );
      for (const row of rows) {
        const chunk = JSON.parse(
          row.snapshotJson
        ) as KnowledgeImportJob['chunks'][number];
        const status = [
          'pending',
          'writing',
          'acknowledged',
          'failed',
        ].includes(chunk.status)
          ? chunk.status
          : 'pending';
        update.run(status, row.jobId, row.id);
      }
    }).immediate();
  }
};

/** 中文：冻结版本包含正文、目标、路由和块身份；进度保存只能修改确认状态。 */
export const knowledgeImportFrozenSignature = (
  job: KnowledgeImportJob
): string =>
  JSON.stringify([
    job.knowledgeBaseId,
    job.targetRevision,
    job.documentVersion,
    job.document,
    job.embedding,
    job.acceptedPartial,
    job.chunks.map(chunk => [
      chunk.id,
      chunk.ordinal,
      chunk.text,
      chunk.pageNumber,
      chunk.sourceBlockId,
      chunk.method,
    ]),
  ]);

/** 中文：阻止空清单、重复块和未确认 ready 在跨进程边界伪装成成功。 */
export const validateKnowledgeImportJob = (job: KnowledgeImportJob): void => {
  if (
    !job.id ||
    !job.knowledgeBaseId ||
    !job.document.text.trim() ||
    !job.chunks.length
  ) {
    throw new Error('knowledge_import_invalid');
  }
  const ids = new Set<string>();
  const ordinals = new Set<number>();
  for (const chunk of job.chunks) {
    if (
      !isUuid(chunk.id) ||
      !chunk.text.trim() ||
      ids.has(chunk.id) ||
      ordinals.has(chunk.ordinal)
    ) {
      throw new Error('knowledge_manifest_invalid');
    }
    ids.add(chunk.id);
    ordinals.add(chunk.ordinal);
  }
  if (
    job.status === 'ready' &&
    job.chunks.some(chunk => chunk.status !== 'acknowledged')
  ) {
    throw new Error('knowledge_import_unconfirmed');
  }
};
