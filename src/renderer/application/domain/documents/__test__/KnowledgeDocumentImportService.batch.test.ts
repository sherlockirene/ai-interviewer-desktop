// 中文：知识导入批量执行验收，确认写入边界、稳定分块与批次级确认。
import { describe, expect, it, vi } from 'vitest';
import type { MemoryEntry } from 'lib/memory/types';
import type {
  KnowledgeImportJob,
  KnowledgeImportProgressUpdate,
  KnowledgeImportStorage,
} from 'shared/documents/knowledgeImportTypes';
import { knowledgePrepareFixture } from 'shared/documents/__test__/knowledgeImportFixtures';
import { KnowledgeDocumentImportService } from '../KnowledgeDocumentImportService';

/** 中文：测试存储返回独立快照，模拟跨主进程存档读取。 */
const createMemoryStorage = (): KnowledgeImportStorage => {
  const jobs = new Map<string, KnowledgeImportJob>();
  return {
    create: async job => {
      if (!jobs.has(job.id)) jobs.set(job.id, structuredClone(job));
      return structuredClone(jobs.get(job.id)!);
    },
    get: async id => structuredClone(jobs.get(id) ?? null),
    list: async () => structuredClone([...jobs.values()]),
    save: async (job, expectedRevision) => {
      const current = jobs.get(job.id);
      if (!current || current.revision !== expectedRevision)
        throw new Error('knowledge_import_conflict');
      const next = { ...job, revision: expectedRevision + 1 };
      jobs.set(job.id, structuredClone(next));
      return structuredClone(next);
    },
    updateProgress: async (input: KnowledgeImportProgressUpdate) => {
      const current = jobs.get(input.id);
      if (!current || current.revision !== input.expectedRevision)
        throw new Error('knowledge_import_conflict');
      const updates = new Map(
        input.chunkUpdates.map(chunk => [chunk.id, chunk])
      );
      const next = {
        ...current,
        revision: input.expectedRevision + 1,
        status: input.status,
        updatedAt: input.updatedAt,
        ...(input.reason === null
          ? { reason: undefined }
          : { reason: input.reason }),
        ...(input.metrics === undefined ? {} : { metrics: input.metrics }),
        ...(input.deletionPending
          ? { deletionPending: true }
          : { deletionPending: undefined }),
        chunks: current.chunks.map(chunk => {
          const update = updates.get(chunk.id);
          return update ? { ...chunk, ...update } : chunk;
        }),
      };
      jobs.set(input.id, structuredClone(next));
      return structuredClone(next);
    },
    remove: async id => {
      jobs.delete(id);
    },
  };
};

describe('KnowledgeDocumentImportService 批量入库', () => {
  it('每批最多 32 块，整批确认后再开始下一批，最终保留每块稳定身份', async () => {
    const storage = createMemoryStorage();
    const input = knowledgePrepareFixture();
    const text = Array.from(
      { length: 2400 },
      () => '并发执行需要隔离状态。'
    ).join('\n\n');
    input.document.text = text;
    input.document.pages = [
      {
        pageNumber: 1,
        text,
        status: 'text',
        method: 'pdf',
        blocks: [{ id: 'block-batch', pageNumber: 1, text, method: 'pdf' }],
      },
    ];
    input.embedding.maxChunkCharacters = 128;

    const writeChunk = vi.fn(async () => undefined);
    const batches: MemoryEntry[][] = [];
    const writeChunks = vi.fn(async (entries: MemoryEntry[]) => {
      const persisted = await storage.get(input.id);
      expect(
        persisted?.chunks
          .filter(chunk => chunk.status === 'writing')
          .map(chunk => chunk.id)
      ).toEqual(entries.map(entry => entry.id));
      batches.push(entries);
      return {
        embeddingGenerationMs: 12,
        qdrantUpsertMs: 3,
        embeddingUsage: { inputTokens: entries.length * 4, requests: 1 },
      };
    });
    const service = new KnowledgeDocumentImportService({
      storage,
      writerFactory: () => ({ writeChunk, writeChunks }) as never,
      now: () => 10,
    });
    const job = await service.prepare(input);

    expect(job.chunks.length).toBeGreaterThan(32);
    const result = await service.start(job.id);

    expect(result?.status).toBe('ready');
    expect(writeChunk).not.toHaveBeenCalled();
    expect(writeChunks).toHaveBeenCalledTimes(
      Math.ceil(job.chunks.length / 32)
    );
    expect(batches.every(batch => batch.length > 0 && batch.length <= 32)).toBe(
      true
    );
    expect(batches.flat().map(entry => entry.id)).toEqual(
      job.chunks.map(chunk => chunk.id)
    );
    expect(result?.chunks.every(chunk => chunk.status === 'acknowledged')).toBe(
      true
    );
    expect(result?.metrics?.embeddingUsage?.requests).toBe(batches.length);
    expect(result?.metrics?.embeddingUsage?.inputTokens).toBe(
      job.chunks.length * 4
    );
  });
});
