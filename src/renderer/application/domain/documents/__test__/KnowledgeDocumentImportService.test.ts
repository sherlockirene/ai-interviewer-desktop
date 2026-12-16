// 中文：知识导入确认、稳定清单、冻结路由和显式重试的确定性业务测试。
import { describe, expect, it, vi } from 'vitest';
import { validate as isUuid } from '@langchain/core/utils/uuid';
import type { MemoryEntry } from 'lib/memory/types';
import type { KnowledgeImportJob, KnowledgeImportProgressUpdate, KnowledgeImportStorage, PrepareKnowledgeImportInput } from 'shared/documents/knowledgeImportTypes';
import { knowledgePrepareFixture } from 'shared/documents/__test__/knowledgeImportFixtures';
import { KnowledgeDocumentImportService, type KnowledgeDocumentImportDependencies, type KnowledgeDocumentWriteMetrics } from '../KnowledgeDocumentImportService';

/** 中文：替代 IPC 的本机存档，返回独立快照，模拟 SQLite 乐观锁。 */
const memoryStorage = (): KnowledgeImportStorage => {
  const jobs = new Map<string, KnowledgeImportJob>();
  return {
    create: async job => {
      if (!jobs.has(job.id)) jobs.set(job.id, structuredClone(job));
      return structuredClone(jobs.get(job.id)!);
    },
    get: async id => structuredClone(jobs.get(id) ?? null),
    list: async () => structuredClone([...jobs.values()]),
    save: async (job, expectedRevision) => {
      if (jobs.get(job.id)?.revision !== expectedRevision) {
        throw new Error('knowledge_import_conflict');
      }
      const next = { ...job, revision: expectedRevision + 1 };
      jobs.set(job.id, structuredClone(next));
      return structuredClone(next);
    },
    updateProgress: async (input: KnowledgeImportProgressUpdate) => {
      const current = jobs.get(input.id);
      if (!current || current.revision !== input.expectedRevision) throw new Error('knowledge_import_conflict');
      const chunkUpdates = new Map(input.chunkUpdates.map(chunk => [chunk.id, chunk]));
      const next: KnowledgeImportJob = {
        ...current,
        revision: input.expectedRevision + 1,
        status: input.status,
        updatedAt: input.updatedAt,
        ...(input.reason === null ? { reason: undefined } : { reason: input.reason }),
        ...(input.metrics === undefined ? {} : { metrics: input.metrics }),
        ...(input.deletionPending ? { deletionPending: true } : { deletionPending: undefined }),
        chunks: current.chunks.map(chunk => {
          const update = chunkUpdates.get(chunk.id);
          return update ? { ...chunk, ...update } : chunk;
        }),
      };
      if (next.status === 'ready' && next.chunks.some(chunk => chunk.status !== 'acknowledged')) throw new Error('knowledge_import_unconfirmed');
      jobs.set(input.id, structuredClone(next));
      return structuredClone(next);
    },
    remove: async id => { jobs.delete(id); },
  };
};

const setup = () => {
  const storage = memoryStorage();
  const writeChunks = vi.fn<
    (entries: MemoryEntry[], signal?: AbortSignal) =>
      Promise<KnowledgeDocumentWriteMetrics | undefined>
  >(async () => undefined);
  const writerFactory = vi.fn<KnowledgeDocumentImportDependencies['writerFactory']>(() => ({ writeChunks }));
  const service = new KnowledgeDocumentImportService({ storage, writerFactory, now: () => 10 });
  return { storage, writeChunks, writerFactory, service };
};

/** 中文：制造超过一个批次的确定性长文，覆盖断点和批次重试。 */
const manyChunkInput = (): PrepareKnowledgeImportInput => {
  const input = knowledgePrepareFixture();
  const text = Array.from({ length: 2400 }, () => '并发执行需要隔离状态。').join('\n\n');
  input.document.text = text;
  input.document.pages = [{
    pageNumber: 1,
    text,
    status: 'text',
    method: 'pdf',
    blocks: [{ id: 'block-many', pageNumber: 1, text, method: 'pdf' }],
  }];
  input.embedding.maxChunkCharacters = 128;
  return input;
};

describe('KnowledgeDocumentImportService', () => {
  it('批次未返回用量时标记为不完整，不能误认为已知总用量', async () => {
    const { service, writeChunks } = setup();
    const job = await service.prepare(knowledgePrepareFixture());
    writeChunks.mockResolvedValueOnce(undefined);
    const result = await service.start(job.id);
    expect(result?.metrics).toMatchObject({ embeddingUsageIncomplete: true });
    expect(result?.metrics?.embeddingUsage).toBeUndefined();
  });
  it('累计提供方实际返回的批次用量，不对请求数做猜测', async () => {
    const { service, writeChunks } = setup();
    const job = await service.prepare(knowledgePrepareFixture());
    writeChunks.mockResolvedValueOnce({ embeddingUsage: { inputTokens: 8, requests: 1 } });
    const result = await service.start(job.id);
    expect(result?.metrics?.embeddingUsage).toEqual({ inputTokens: 8, requests: 1 });
  });
  it('仅持久化可信的失败阶段，供界面解释并支持重试', async () => {
    const { service, writeChunks } = setup();
    const job = await service.prepare(knowledgePrepareFixture());
    writeChunks.mockRejectedValueOnce(Object.assign(new Error('private data'), { knowledgeStage: 'embedding' }));
    const failed = await service.start(job.id);
    expect(failed).toMatchObject({ status: 'failed', reason: 'embedding_failed' });
    expect(JSON.stringify(failed)).not.toContain('private data');
  });
  it('删除标记持久化后禁止恢复或重试索引', async () => {
    const { service, storage, writeChunks } = setup();
    const job = await service.prepare(knowledgePrepareFixture());
    await service.cancel(job.id);
    await service.markForDeletion(job.id);
    expect((await storage.get(job.id))?.deletionPending).toBe(true);
    await service.retry(job.id);
    await service.resume(job.id);
    await service.start(job.id);
    expect(writeChunks).not.toHaveBeenCalled();
  });
  it('整批确认后暂停，恢复时跳过已确认分块', async () => {
    const { service, storage, writeChunks } = setup();
    const job = await service.prepare(manyChunkInput());
    expect(job.chunks.length).toBeGreaterThan(32);
    let finishCurrentBatch: (() => void) | undefined;
    writeChunks.mockImplementationOnce(() => new Promise<undefined>(resolve => {
      finishCurrentBatch = () => resolve(undefined);
    }));
    const controls = service as unknown as {
      pause?: (id: string) => Promise<KnowledgeImportJob | null>;
      resume?: (id: string) => Promise<KnowledgeImportJob | null>;
    };

    const indexing = service.start(job.id);
    await vi.waitFor(() => expect(writeChunks).toHaveBeenCalledOnce());
    expect(controls.pause).toBeTypeOf('function');
    const pausing = controls.pause?.(job.id);
    expect(writeChunks.mock.calls[0]?.[1]?.aborted).toBe(false);
    finishCurrentBatch?.();
    const paused = await pausing;
    await indexing;

    expect(paused?.status).toBe('paused');
    expect(paused?.chunks.slice(0, 32).every(chunk => chunk.status === 'acknowledged')).toBe(true);
    expect(paused?.chunks.slice(32).every(chunk => chunk.status === 'pending')).toBe(true);
    expect((await storage.get(job.id))?.status).toBe('paused');
    expect(controls.resume).toBeTypeOf('function');
    const resumed = await controls.resume?.(job.id);

    expect(resumed?.status).toBe('ready');
    expect(writeChunks).toHaveBeenCalledTimes(Math.ceil(job.chunks.length / 32));
    expect(writeChunks.mock.calls.flatMap(([entries]) => entries.map(entry => entry.id)))
      .toEqual(job.chunks.map(chunk => chunk.id));
  });

  it('persists a bounded preview and source pages without creating a writer', async () => {
    const { service, storage, writerFactory } = setup();
    const input = knowledgePrepareFixture();
    input.embedding.maxChunkCharacters = 3;
    const job = await service.prepare(input);

    expect(job.status).toBe('awaiting_confirmation');
    expect(job.document).toEqual(input.document);
    expect(job.chunks.every(chunk => chunk.text.length <= 3 && isUuid(chunk.id))).toBe(true);
    expect(job.chunks.map(chunk => chunk.text).join('')).toBe('第一段知识第二段知识');
    expect(new Set(job.chunks.map(chunk => chunk.pageNumber))).toEqual(new Set([1, 2]));
    expect(job.chunks.every(chunk => chunk.sourceBlockId.startsWith('block-'))).toBe(true);
    expect(await storage.get(job.id)).toEqual(job);
    expect(writerFactory).not.toHaveBeenCalled();
  });

  it('persists source, page, OCR, character, and chunk metrics without inventing provider usage', async () => {
    const { service } = setup();
    const input = knowledgePrepareFixture();
    input.document.pages[1]!.method = 'ocr';
    input.document.pages[1]!.blocks[0]!.method = 'ocr';
    input.metrics = { parseDurationMs: 12, ocrDurationMs: 34 };

    const job = await service.prepare(input);

    expect(job.metrics).toMatchObject({
      fileByteLength: 200,
      pageCount: 2,
      ocrPageCount: 1,
      characterCount: input.document.text.length,
      parseDurationMs: 12,
      ocrDurationMs: 34,
      chunkCount: job.chunks.length,
      chunkingDurationMs: expect.any(Number),
    });
    expect(job.metrics?.embeddingUsage).toBeUndefined();
  });

  it('accumulates actual embedding and Qdrant timings returned by the writer', async () => {
    const { service, writeChunks } = setup();
    const job = await service.prepare(knowledgePrepareFixture());
    writeChunks.mockResolvedValue({
      embeddingGenerationMs: 5,
      collectionInitializationMs: 7,
      qdrantUpsertMs: 11,
    });

    const result = await service.start(job.id);

    expect(result?.status).toBe('ready');
    expect(result?.metrics).toMatchObject({
      embeddingDurationMs: 5,
      collectionInitializationDurationMs: 7,
      qdrantWriteDurationMs: 11,
      indexingDurationMs: expect.any(Number),
    });
  });

  it('refuses an unaccepted partial document and empty normalized text', async () => {
    const { service, storage } = setup();
    const input = knowledgePrepareFixture();
    input.document.completeness = 'partial';
    await expect(service.prepare(input)).rejects.toThrow();
    input.document.completeness = 'complete';
    input.document.text = '';
    input.document.pages = [];
    await expect(service.prepare(input)).rejects.toThrow();
    expect(await storage.list()).toEqual([]);
  });

  it('requires explicit acceptance to prepare partial results', async () => {
    const { service } = setup();
    const input = knowledgePrepareFixture();
    input.document.completeness = 'partial';
    input.acceptedPartial = true;
    expect((await service.prepare(input)).acceptedPartial).toBe(true);
  });

  it('整批提交前持久化 writing 状态，整批确认后才变为 ready', async () => {
    const { service, storage, writeChunks } = setup();
    const job = await service.prepare(knowledgePrepareFixture());
    writeChunks.mockImplementation(async entries => {
      const persisted = await storage.get(job.id);
      expect(persisted?.status).toBe('indexing');
      expect(persisted?.chunks.filter(chunk => chunk.status === 'writing').map(chunk => chunk.id))
        .toEqual(entries.map(entry => entry.id));
      return undefined;
    });

    const result = await service.start(job.id);
    expect(result?.status).toBe('ready');
    expect(result?.chunks.every(chunk => chunk.status === 'acknowledged')).toBe(true);
    expect(writeChunks).toHaveBeenCalledOnce();
    expect(writeChunks.mock.calls[0]?.[0][0]?.metadata).toMatchObject({
      knowledgeBaseId: job.knowledgeBaseId, pageNumber: 1,
      documentVersion: job.documentVersion, sourceBlockId: 'block-1',
      sourceStart: 0, sourceEnd: '第一段知识'.length,
      sectionPath: [], contentKind: 'prose',
    });
  });

  it('失败后只重试未确认批次，保留分块 ID 和原始路由', async () => {
    const { service, storage, writerFactory, writeChunks } = setup();
    const input = manyChunkInput();
    const job = await service.prepare(input);
    expect(job.chunks.length).toBeGreaterThan(32);
    input.embedding.route = { ...input.embedding.route, model: 'changed-after-preview' };
    writeChunks.mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('provider offline'));
    expect((await service.start(job.id))?.status).toBe('failed');
    expect((await storage.get(job.id))?.chunks[0]?.status).toBe('acknowledged');

    const retried = await service.retry(job.id);
    expect(retried?.status).toBe('ready');
    expect(writeChunks.mock.calls[0]?.[0].map(entry => entry.id)).toEqual(job.chunks.slice(0, 32).map(chunk => chunk.id));
    expect(writeChunks.mock.calls[1]?.[0].map(entry => entry.id)).toEqual(job.chunks.slice(32, 64).map(chunk => chunk.id));
    expect(writeChunks.mock.calls.slice(2).flatMap(([entries]) => entries.map(entry => entry.id)))
      .toEqual(job.chunks.slice(32).map(chunk => chunk.id));
    expect(writerFactory.mock.calls.every(([snapshot]) =>
      snapshot.route.model === 'frozen-model' && snapshot.collectionName === 'frozen-model-collection'
    )).toBe(true);
    expect(retried?.chunks.slice(0, 32).every(chunk => chunk.attempts === 1)).toBe(true);
    expect(retried?.chunks.slice(32, 64).every(chunk => chunk.attempts === 2)).toBe(true);
    expect(retried?.chunks.slice(64).every(chunk => chunk.attempts === 1)).toBe(true);
  });

  it('deduplicates concurrent starts and ready jobs never reissue paid writes', async () => {
    const { service, writeChunks } = setup();
    const job = await service.prepare(knowledgePrepareFixture());
    const [first, second] = await Promise.all([service.start(job.id), service.start(job.id)]);
    expect(first?.status).toBe('ready');
    expect(second?.status).toBe('ready');
    await service.start(job.id);
    await service.retry(job.id);
    expect(writeChunks).toHaveBeenCalledOnce();
  });

  it('restores interrupted tasks without creating a writer or charging', async () => {
    const { service, storage, writerFactory } = setup();
    const job = await service.prepare(knowledgePrepareFixture());
    await storage.save({ ...job, status: 'interrupted', reason: 'interrupted' }, job.revision);
    expect((await service.restore())[0]?.status).toBe('interrupted');
    expect(writerFactory).not.toHaveBeenCalled();
  });

  it('aborts the actual writer and prevents a cancelled job from becoming ready', async () => {
    const { service, writeChunks } = setup();
    const job = await service.prepare(knowledgePrepareFixture());
    let entered: (() => void) | undefined;
    const started = new Promise<void>(resolve => { entered = resolve; });
    writeChunks.mockImplementationOnce(async (_entries, signal) => {
      entered?.();
      await new Promise<void>((_resolve, reject) => {
        signal?.addEventListener('abort', () => reject(new Error('aborted')), { once: true });
      });
      return undefined;
    });
    const active = service.start(job.id);
    await started;
    expect((await service.cancel(job.id))?.status).toBe('cancelled');
    expect((await active)?.status).toBe('cancelled');
    expect(writeChunks.mock.calls[0]?.[1]?.aborted).toBe(true);
    expect(writeChunks).toHaveBeenCalledOnce();
  });

  it('does not resurrect a deleted task after an in-flight confirmation', async () => {
    const { service, storage, writeChunks } = setup();
    const job = await service.prepare(knowledgePrepareFixture());
    writeChunks.mockImplementationOnce(async () => {
      await storage.remove(job.id);
      return undefined;
    });
    expect(await service.start(job.id)).toBeNull();
    expect(await storage.get(job.id)).toBeNull();
    expect(writeChunks).toHaveBeenCalledOnce();
  });

  it('blocks late confirmation when the target revision has changed', async () => {
    const storage = memoryStorage();
    let current = true;
    const writeChunks = vi.fn(async () => {
      current = false;
      return undefined;
    });
    const service = new KnowledgeDocumentImportService({
      storage, writerFactory: () => ({ writeChunks }),
      isTargetCurrent: () => current,
    });
    const job = await service.prepare(knowledgePrepareFixture());
    expect((await service.start(job.id))?.status).toBe('cancelled');
    expect(writeChunks).toHaveBeenCalledOnce();
  });
});
