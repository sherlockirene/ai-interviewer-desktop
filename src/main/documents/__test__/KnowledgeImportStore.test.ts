// 中文：真实 SQLite 验证正文/清单原子保存、CAS 与重启中断恢复。
import Database from 'better-sqlite3';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { KnowledgeImportJob } from 'shared/documents/knowledgeImportTypes';
import { knowledgePrepareFixture } from 'shared/documents/__test__/knowledgeImportFixtures';
import { editKnowledgeDocumentPage } from 'shared/documents/editKnowledgeDocument';
import { createKnowledgeImportStore } from '../KnowledgeImportStore';

vi.mock('electron', () => ({ app: { getPath: () => '/mock/userData' } }));

/** 中文：存储不负责分块计算，夹具直接提供已经确定的清单。 */
const jobFixture = (): KnowledgeImportJob => {
  const input = knowledgePrepareFixture();
  return {
    ...input, documentVersion: input.document.id,
    acceptedPartial: false, status: 'awaiting_confirmation',
    revision: 0, createdAt: 1, updatedAt: 1,
    chunks: [{ id: 'ae1c56f8-5d83-4601-88ae-0928d982e816', ordinal: 0,
      text: '第一段知识', pageNumber: 1, sourceBlockId: 'block-1',
      method: 'pdf', status: 'pending', attempts: 0 }],
  };
};
/** 中文：给状态补丁测试构造有序、稳定且不重复的分块。 */
const jobWithChunks = (count: number): KnowledgeImportJob => {
  const job = jobFixture();
  job.chunks = Array.from({ length: count }, (_, ordinal) => ({
    ...job.chunks[0]!,
    id: `00000000-0000-4000-8000-${ordinal.toString().padStart(12, '0')}`,
    ordinal,
    text: `第 ${ordinal} 块`,
  }));
  return job;
};
/** 中文：模拟导入服务交给 SQLite 的最小进度 IPC 载荷。 */
type ProgressUpdate = {
  /** 中文：稳定的本地任务身份。 */
  id: string;
  /** 中文：写入前读取的乐观锁版本。 */
  expectedRevision: number;
  /** 中文：更新后的任务生命周期。 */
  status: KnowledgeImportJob['status'];
  /** 中文：本次更新时间。 */
  updatedAt: number;
  /** 中文：null 表示清除已有失败原因。 */
  reason: KnowledgeImportJob['reason'] | null;
  /** 中文：当前任务是否正在等待向量删除。 */
  deletionPending: boolean;
  /** 中文：只包含实际变化分块的进度字段。 */
  chunkUpdates: Array<{
    /** 中文：稳定的分块身份。 */
    id: string;
    /** 中文：该分块的新执行状态。 */
    status: KnowledgeImportJob['chunks'][number]['status'];
    /** 中文：该分块的累计执行次数。 */
    attempts: number;
    /** 中文：底层确认时间；非确认状态不传值。 */
    acknowledgedAt?: number;
  }>;
};
const databases: Database.Database[] = [];
const directories: string[] = [];
afterEach(() => {
  for (const db of databases) if (db.open) db.close();
  for (const directory of directories) rmSync(directory, { recursive: true, force: true });
  databases.length = 0;
  directories.length = 0;
});
const openStore = (path = ':memory:') => {
  const db = new Database(path);
  databases.push(db);
  return { db, store: createKnowledgeImportStore({ db, now: () => 50 }) };
};

describe('KnowledgeImportStore', () => {
  it('删除未完成标记在 SQLite 重启后仍存在', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'knowledge-delete-'));
    directories.push(directory);
    const path = join(directory, 'knowledge.sqlite');
    const first = openStore(path);
    const initial = await first.store.create(jobFixture());
    await first.store.save({ ...initial, deletionPending: true }, initial.revision);
    first.db.close();
    expect((await openStore(path).store.get(initial.id))?.deletionPending).toBe(true);
  });
  it('重启后保留人工编辑页、新版本和未修改页的来源', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'knowledge-edited-'));
    directories.push(directory);
    const path = join(directory, 'knowledge.sqlite');
    const first = openStore(path);
    const draft = jobFixture();
    const originalFirstPage = structuredClone(draft.document.pages[0]);
    draft.document = await editKnowledgeDocumentPage(draft.document, 2, '# 答案\n\n```cpp\nint x = 1;\n```', 'markdown');
    draft.documentVersion = draft.document.contentRevision!;
    await first.store.create(draft);
    first.db.close();
    const restored = await openStore(path).store.get(draft.id);
    expect(restored?.documentVersion).toBe(draft.documentVersion);
    expect(restored?.document.pages[0]).toEqual(originalFirstPage);
    expect(restored?.document.pages[1]).toEqual(draft.document.pages[1]);
    expect(restored?.document.pages[1].blocks[0].method).toBe('manual');
    expect(restored?.document.pages[1].contentFormat).toBe('markdown');
  });
  it('roundtrips normalized pages and the complete manifest atomically', async () => {
    const { store } = openStore();
    const job = jobFixture();
    expect(await store.create(job)).toEqual(job);
    expect(await store.get(job.id)).toEqual(job);
    expect(await store.list()).toEqual([job]);
    expect(await store.create(job)).toEqual(job);
    expect(await store.list()).toHaveLength(1);
  });

  it('persists acknowledgements and rejects stale updates without losing them', async () => {
    const { store } = openStore();
    const initial = await store.create(jobFixture());
    const changed = await store.save({
      ...initial, status: 'ready',
      chunks: initial.chunks.map(chunk => ({ ...chunk, status: 'acknowledged', acknowledgedAt: 3 })),
    }, initial.revision);
    expect(changed.revision).toBe(initial.revision + 1);
    await expect(store.save({ ...initial, status: 'failed' }, initial.revision)).rejects.toThrow();
    expect(await store.get(initial.id)).toEqual(changed);
  });

  it('rejects ready when even one chunk lacks confirmation', async () => {
    const { store } = openStore();
    const initial = await store.create(jobFixture());
    await expect(store.save({ ...initial, status: 'ready' }, initial.revision)).rejects.toThrow();
    expect((await store.get(initial.id))?.status).toBe('awaiting_confirmation');
  });

  it('rolls back the entire create if a manifest contains duplicate UUIDs', async () => {
    const { store } = openStore();
    const job = jobFixture();
    job.chunks.push({ ...job.chunks[0]!, ordinal: 1 });
    await expect(store.create(job)).rejects.toThrow();
    expect(await store.get(job.id)).toBeNull();
  });

  it('recovers indexing as interrupted across SQLite reopen without touching acknowledgements', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'knowledge-import-'));
    directories.push(directory);
    const path = join(directory, 'interview-replay.sqlite');
    const first = openStore(path);
    const draft = jobFixture();
    draft.chunks.push({ ...draft.chunks[0]!,
      id: '74f0e90e-227c-4926-a275-62d022f91ca3', ordinal: 1,
    });
    const initial = await first.store.create(draft);
    await first.store.save({ ...initial, status: 'indexing', chunks: [
      { ...initial.chunks[0]!, status: 'acknowledged', acknowledgedAt: 5 },
      { ...initial.chunks[1]!, status: 'writing', attempts: 1 },
    ] }, initial.revision);
    first.db.close();

    const second = openStore(path);
    const restored = await second.store.get(initial.id);
    expect(restored?.status).toBe('interrupted');
    expect(restored?.reason).toBe('interrupted');
    expect(restored?.chunks[0]?.status).toBe('acknowledged');
    expect(restored?.chunks[1]?.status).toBe('pending');
    expect(restored?.embedding).toEqual(initial.embedding);
    expect(restored?.document).toEqual(initial.document);
  });

  it('does not recreate deleted tasks from a late save', async () => {
    const { store } = openStore();
    const initial = await store.create(jobFixture());
    await store.remove(initial.id);
    await expect(store.save({ ...initial, status: 'failed' }, initial.revision)).rejects.toThrow();
    expect(await store.get(initial.id)).toBeNull();
  });

  it('refuses to change frozen route, document or manifest while updating progress', async () => {
    const { store } = openStore();
    const initial = await store.create(jobFixture());
    await expect(store.save({
      ...initial, embedding: { ...initial.embedding, collectionName: 'another-collection' },
    }, initial.revision)).rejects.toThrow();
    await expect(store.save({
      ...initial, chunks: initial.chunks.map(chunk => ({ ...chunk, text: 'edited after confirmation' })),
    }, initial.revision)).rejects.toThrow();
    expect(await store.get(initial.id)).toEqual(initial);
  });

  it('只更新补丁指定的分块并保留其余存档', async () => {
    const { db, store } = openStore();
    const initial = await store.create(jobWithChunks(24));
    db.exec(`CREATE TABLE ChunkUpdateAudit (count INTEGER NOT NULL);
      INSERT INTO ChunkUpdateAudit VALUES (0);
      CREATE TRIGGER count_chunk_updates AFTER UPDATE ON KnowledgeImportChunks
      BEGIN UPDATE ChunkUpdateAudit SET count = count + 1; END;`);
    const update = (store as unknown as {
      updateProgress: (input: ProgressUpdate) => Promise<KnowledgeImportJob>;
    }).updateProgress;

    const saved = await update({
      id: initial.id,
      expectedRevision: initial.revision,
      status: 'indexing',
      updatedAt: 2,
      reason: null,
      deletionPending: false,
      chunkUpdates: [{
        id: initial.chunks[7]!.id,
        status: 'writing',
        attempts: 1,
      }],
    });

    expect(db.prepare('SELECT count FROM ChunkUpdateAudit').get()).toEqual({ count: 1 });
    expect(saved.revision).toBe(1);
    expect(saved.chunks[7]).toMatchObject({ status: 'writing', attempts: 1 });
    expect(saved.chunks[6]).toEqual(initial.chunks[6]);
    expect(saved.document).toEqual(initial.document);
  });

  it('进度补丁使用 CAS 且不允许已确认分块回退', async () => {
    const { store } = openStore();
    const initial = await store.create(jobWithChunks(2));
    const update = (store as unknown as {
      updateProgress: (input: ProgressUpdate) => Promise<KnowledgeImportJob>;
    }).updateProgress;
    const acknowledged = await update({
      id: initial.id,
      expectedRevision: initial.revision,
      status: 'ready',
      updatedAt: 2,
      reason: null,
      deletionPending: false,
      chunkUpdates: initial.chunks.map(chunk => ({
        id: chunk.id,
        status: 'acknowledged' as const,
        attempts: 1,
        acknowledgedAt: 2,
      })),
    });

    await expect(update({
      id: initial.id,
      expectedRevision: initial.revision,
      status: 'failed',
      updatedAt: 3,
      reason: 'interrupted',
      deletionPending: false,
      chunkUpdates: [],
    })).rejects.toThrow('knowledge_import_conflict');
    await expect(update({
      id: initial.id,
      expectedRevision: acknowledged.revision,
      status: 'indexing',
      updatedAt: 3,
      reason: null,
      deletionPending: false,
      chunkUpdates: [{
        id: initial.chunks[0]!.id,
        status: 'writing',
        attempts: 2,
      }],
    })).rejects.toThrow('knowledge_import_ack_regression');
    expect(await store.get(initial.id)).toEqual(acknowledged);
  });

  it('ready 补丁要求清单中的每个分块都已确认', async () => {
    const { store } = openStore();
    const initial = await store.create(jobWithChunks(2));
    const update = (store as unknown as {
      updateProgress: (input: ProgressUpdate) => Promise<KnowledgeImportJob>;
    }).updateProgress;

    await expect(update({
      id: initial.id,
      expectedRevision: initial.revision,
      status: 'ready',
      updatedAt: 2,
      reason: null,
      deletionPending: false,
      chunkUpdates: [{
        id: initial.chunks[0]!.id,
        status: 'acknowledged',
        attempts: 1,
        acknowledgedAt: 2,
      }],
    })).rejects.toThrow('knowledge_import_unconfirmed');
    expect(await store.get(initial.id)).toEqual(initial);
  });

  it('升级旧分块表时从 JSON 快照回填状态列', async () => {
    const db = new Database(':memory:');
    databases.push(db);
    const initial = jobWithChunks(2);
    const { chunks, ...snapshot } = initial;
    db.exec(`CREATE TABLE KnowledgeImportJobs (
      id TEXT PRIMARY KEY, revision INTEGER NOT NULL, status TEXT NOT NULL,
      createdAt INTEGER NOT NULL, snapshotJson TEXT NOT NULL
    );
    CREATE TABLE KnowledgeImportChunks (
      jobId TEXT NOT NULL, id TEXT NOT NULL, ordinal INTEGER NOT NULL,
      snapshotJson TEXT NOT NULL, PRIMARY KEY (jobId, id),
      UNIQUE (jobId, ordinal),
      FOREIGN KEY (jobId) REFERENCES KnowledgeImportJobs(id) ON DELETE CASCADE
    );`);
    db.prepare(`INSERT INTO KnowledgeImportJobs
      (id, revision, status, createdAt, snapshotJson) VALUES (?, ?, ?, ?, ?)`)
      .run(initial.id, initial.revision, initial.status, initial.createdAt, JSON.stringify(snapshot));
    const insert = db.prepare(`INSERT INTO KnowledgeImportChunks
      (jobId, id, ordinal, snapshotJson) VALUES (?, ?, ?, ?)`);
    for (const chunk of chunks) {
      insert.run(initial.id, chunk.id, chunk.ordinal, JSON.stringify(chunk));
    }

    const store = createKnowledgeImportStore({ db });
    const statuses = db.prepare(`SELECT status FROM KnowledgeImportChunks
      WHERE jobId = ? ORDER BY ordinal`).all(initial.id);

    expect(statuses).toEqual([{ status: 'pending' }, { status: 'pending' }]);
    expect(await store.get(initial.id)).toEqual(initial);
  });
});

it('只从已就绪的同一知识库和文档版本恢复命中块上下文', async () => {
  const { db, store } = openStore();
  const pageText = '指针转换和改写 vptr 不同。后者不属于本例。';
  const start = pageText.indexOf('后者');
  const job = jobFixture();
  job.status = 'ready';
  job.document.pages[0].text = pageText;
  const chunk = { ...job.chunks[0], text: '章节：专题\n后者不属于本例。', sourceStart: start, sourceEnd: pageText.length, contentKind: 'prose', status: 'acknowledged' };
  const {chunks: _chunks, ...snapshot} = job;
  db.prepare('INSERT INTO KnowledgeImportJobs (id,revision,status,createdAt,snapshotJson) VALUES (?,?,?,?,?)').run(job.id, 0, 'ready', 1, JSON.stringify(snapshot));
  db.prepare('INSERT INTO KnowledgeImportChunks (jobId,id,ordinal,snapshotJson,status) VALUES (?,?,?,?,?)').run(job.id, chunk.id, 0, JSON.stringify(chunk), 'acknowledged');
  const lookup = { knowledgeBaseId: job.knowledgeBaseId, documentVersion: job.documentVersion, chunkId: chunk.id, matchedContent: chunk.text };
  expect(await store.restoreContext?.(lookup)).toBe('章节：专题\n指针转换和改写 vptr 不同。后者不属于本例。');
  expect(await store.restoreContext?.({...lookup,documentVersion:'wrong'})).toBeNull();
  expect(await store.restoreContext?.({...lookup,knowledgeBaseId:'wrong'})).toBeNull();
  expect(await store.restoreContext?.({...lookup,matchedContent:'不匹配的正文'})).toBeNull();
  db.prepare('UPDATE KnowledgeImportJobs SET status = ? WHERE id = ?').run('interrupted',job.id);
  expect(await store.restoreContext?.(lookup)).toBeNull();
});
