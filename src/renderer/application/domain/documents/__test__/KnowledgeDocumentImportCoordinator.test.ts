// 中文：从真实共享文件任务走到知识分块写入，外部边界使用确定性存储和writer。
import { describe, expect, it, vi } from 'vitest';
import { createKnowledgeDocumentImportCoordinator } from '../KnowledgeDocumentImportCoordinator';
import { createDocumentImportFileTask } from '../DocumentImportFileTask';
import type { KnowledgeImportJob } from 'shared/documents/knowledgeImportTypes';
const route = { domain: 'embedding', providerId: 'aliyun', source: 'server', model: 'embedding', baseUrl: 'https://example.test', selectionKey: 'selected', fallbackReason: null };
const document = { id: 'version', text: '文档正文', source: { name: 'resume.txt', format: 'txt', byteLength: 1, mimeType: '' }, pages: [{ pageNumber: 1, text: '文档正文', method: 'text', status: 'text', blocks: [{ id: 'block', pageNumber: 1, text: '文档正文', method: 'text' }] }], warnings: [], completeness: 'complete' };
const setup = (sourceDocument = document) => {
  const parse = vi.fn().mockResolvedValue(sourceDocument);
  const jobs = new Map<string, KnowledgeImportJob>();
  const storage = {
    create: vi.fn(async (job: KnowledgeImportJob) => { jobs.set(job.id, structuredClone(job)); return structuredClone(job); }),
    get: vi.fn(async (id: string) => structuredClone(jobs.get(id) ?? null)),
    list: vi.fn(async () => structuredClone([...jobs.values()])),
    save: vi.fn(async (job: KnowledgeImportJob, expectedRevision: number) => { if (!jobs.has(job.id) || jobs.get(job.id)?.revision !== expectedRevision) throw new Error('conflict'); const next = { ...job, revision: expectedRevision + 1 }; jobs.set(job.id, structuredClone(next)); return structuredClone(next); }),
    updateProgress: vi.fn(async (input: import('shared/documents/knowledgeImportTypes').KnowledgeImportProgressUpdate) => {
      const current = jobs.get(input.id);
      if (!current || current.revision !== input.expectedRevision) throw new Error('conflict');
      const updates = new Map(input.chunkUpdates.map(chunk => [chunk.id, chunk]));
      const next = { ...current, revision: input.expectedRevision + 1, status: input.status, updatedAt: input.updatedAt,
        ...(input.reason === null ? { reason: undefined } : { reason: input.reason }),
        ...(input.metrics === undefined ? {} : { metrics: input.metrics }),
        ...(input.deletionPending ? { deletionPending: true } : { deletionPending: undefined }),
        chunks: current.chunks.map(chunk => { const update = updates.get(chunk.id); return update ? { ...chunk, ...update } : chunk; }) };
      jobs.set(input.id, structuredClone(next)); return structuredClone(next);
    }),
    remove: vi.fn(async (id: string) => { jobs.delete(id); }),
  };
  const writeChunk = vi.fn().mockResolvedValue(undefined);
  const writeChunks = vi.fn(async (entries: import('lib/memory/types').MemoryEntry[], signal?: AbortSignal) => {
    for (const entry of entries) await writeChunk(entry, signal);
    return undefined;
  });
  const writerFactory = vi.fn(() => ({ writeChunks }));
  const addBase = vi.fn(); const updateBase = vi.fn(); const removeBase = vi.fn(); const notify = vi.fn();
  const deleteVectors = vi.fn(async (_job: KnowledgeImportJob) => undefined);
  const getSourceScope = vi.fn((_id: string): import('lib/memory/knowledgeSourceScope').KnowledgeSourceScope | undefined => undefined);
  const syncSources = vi.fn((_jobs: KnowledgeImportJob[]) => undefined);
  const deleteResidualVectors = vi.fn(async (_scope: { knowledgeBaseId: string; excludedDocumentVersions: string[] }) => undefined);
  const markSourceDeleted = vi.fn((_scope: { knowledgeBaseId: string; documentVersion: string }) => undefined);
  const canAppendToBase = vi.fn((id: string) => id === 'kb-ready');
  const embedding = vi.fn().mockReturnValue({ route, collectionName: 'frozen', maxChunkCharacters: 500 });
  const create = createKnowledgeDocumentImportCoordinator as unknown as (deps: unknown) => {
    requestOcrPages: (range: string) => Promise<void>; continueOcr: () => Promise<void>; openPreview: (id: string) => Promise<void>; begin: (input: { name: string; file: File; targetKnowledgeBaseId?: string }) => Promise<void>; beginBatch: (input: { name: string; files: File[]; targetKnowledgeBaseId?: string }) => Promise<void>; confirm: (itemId?: string) => Promise<void>; editPage: (page: number, text: string, itemId?: string) => Promise<void>; retryJob: (id: string) => Promise<void>; removeFile: (id: string) => Promise<void>; removeKnowledgeBase: (id: string) => Promise<void>; restore: () => Promise<void>;
    getState: () => { preview?: { text: string }; jobs: KnowledgeImportJob[]; items: Array<{ id: string; fileName: string; knowledgeBaseId: string; fileImport: { phase: string } }> }; };
  const runtime = create({ storage, writerFactory, getEmbedding: embedding, addBase, updateBase, removeBase, notify, canAppendToBase, deleteVectors, getSourceScope, syncSources, deleteResidualVectors, markSourceDeleted,
    createFileTask: (onReady: unknown) => createDocumentImportFileTask({ createParser: () => ({ parse, renderPage: vi.fn().mockResolvedValue({ image: new Uint8Array([1]), width: 100, height: 100, format: 'image/png', source: 'document' }), dispose: vi.fn() }), recognize: vi.fn().mockResolvedValue({ text: '重识别后的文档正文', blocks: [], createdAt: 1, source: 'document' }), getOcrRoute: () => ({ domain: 'ocr', source: 'local', providerId: 'local-ppocr', model: 'small', selectionKey: 'local', fallbackReason: null }), notify, onReady: onReady as never, readFile: async file => ({ name: file.name, bytes: new Uint8Array([1]) }) }) });
  return { runtime, parse, jobs, storage, writeChunk, writeChunks, writerFactory, addBase, updateBase, removeBase, embedding, notify, canAppendToBase, deleteVectors, getSourceScope, syncSources, deleteResidualVectors, markSourceDeleted };
};
const file = { name: 'resume.txt', type: 'text/plain', size: 1, arrayBuffer: async () => new Uint8Array([1]).buffer } as File;
describe('知识文件完整导入编排', () => {
  it('重新进入设置页时解析中的文件继续显示，不被空存档覆盖', async () => {
    const { runtime, parse } = setup();
    let finish!: () => void;
    parse.mockImplementationOnce(() => new Promise(resolve => { finish = () => resolve(document); }));
    const parsing = runtime.begin({ name: '资料', file });
    await vi.waitFor(() => expect(parse).toHaveBeenCalledOnce());
    const id = runtime.getState().items[0].id;
    await runtime.restore();
    expect(runtime.getState().items).toEqual(expect.arrayContaining([expect.objectContaining({ id })]));
    finish();
    await parsing;
    expect(runtime.getState().items).toEqual(expect.arrayContaining([expect.objectContaining({ id })]));
  });
  it('重新进入设置页恢复存档时保留正在索引的任务与上下文', async () => {
    const { runtime, writeChunk } = setup();
    await runtime.begin({ name: '资料', file });
    const id = runtime.getState().items[0].id;
    let finish!: () => void;
    writeChunk.mockImplementationOnce(() => new Promise(resolve => { finish = () => resolve(undefined); }));
    const indexing = runtime.confirm(id);
    await vi.waitFor(() => expect(writeChunk).toHaveBeenCalledOnce());
    await runtime.restore();
    expect(runtime.getState().items).toEqual(expect.arrayContaining([expect.objectContaining({ id })]));
    finish();
    await indexing;
    expect(runtime.getState().jobs[0].status).toBe('ready');
    expect(runtime.getState().items).toHaveLength(0);
  });
  it('重启恢复后逐文件队列展示待确认任务，不自动启动索引', async () => {
    const original = setup();
    await original.runtime.begin({ name: '资料', file });
    const job = original.runtime.getState().jobs[0];
    const fresh = setup();
    fresh.jobs.set(job.id, structuredClone(job));
    await fresh.runtime.restore();
    expect(fresh.runtime.getState().items).toEqual(expect.arrayContaining([expect.objectContaining({ id: job.id, fileName: job.document.source.name })]));
    expect(fresh.writeChunk).not.toHaveBeenCalled();
  });
  it('删除使用取消后的最新分块清单，避免遗漏并发写入', async () => {
    const { runtime, storage, deleteVectors } = setup();
    await runtime.begin({ name: '资料', file });
    await runtime.confirm();
    const job = runtime.getState().jobs[0];
    storage.list.mockResolvedValueOnce([{ ...job, chunks: job.chunks.map(chunk => ({ ...chunk, attempts: 0 })) }]);
    await runtime.removeKnowledgeBase(job.knowledgeBaseId);
    expect(deleteVectors).toHaveBeenCalledWith(expect.objectContaining({ chunks: expect.arrayContaining([expect.objectContaining({ attempts: 1 })]) }));
  });
  it('移除待处理文件时存档失败会提示并允许重试', async () => {
    const { runtime, storage, notify } = setup();
    await runtime.begin({ name: '资料', file });
    const item = runtime.getState().items[0];
    storage.remove.mockRejectedValueOnce(new Error('disk failure'));
    await expect(runtime.removeFile(item.id)).resolves.toBeUndefined();
    expect(notify).toHaveBeenCalledWith('document_delete_failed');
    expect(runtime.getState().items).toHaveLength(1);
    await runtime.removeFile(item.id);
    expect(runtime.getState().items).toHaveLength(0);
  });
  it('删除存档失败时保留资料并允许再次删除', async () => {
    const { runtime, storage, notify, removeBase } = setup();
    await runtime.begin({ name: '资料', file });
    await runtime.confirm();
    const job = runtime.getState().jobs[0];
    storage.remove.mockRejectedValueOnce(new Error('disk failure'));
    await expect(runtime.removeKnowledgeBase(job.knowledgeBaseId)).resolves.toBeUndefined();
    expect(notify).toHaveBeenCalledWith('document_delete_failed');
    expect(removeBase).not.toHaveBeenCalled();
    expect((await storage.get(job.id))?.deletionPending).toBe(true);
    await runtime.removeKnowledgeBase(job.knowledgeBaseId);
    expect(removeBase).toHaveBeenCalledWith(job.knowledgeBaseId);
  });
  it('旧预览清理失败时回滚新任务，保留可确认的旧版本', async () => {
    const { runtime, storage, writeChunk } = setup();
    await runtime.begin({ name: '资料', file });
    const previous = runtime.getState().jobs[0];
    storage.remove.mockRejectedValueOnce(new Error('old version removal failed'));
    expect(await runtime.editPage(1, '修改正文')).toBe(false);
    expect(runtime.getState().jobs.map(job => job.id)).toEqual([previous.id]);
    expect(runtime.getState().preview?.text).toBe('文档正文');
    await runtime.confirm();
    expect(writeChunk).toHaveBeenCalledOnce();
  });
  it('编辑版本保存失败时保留旧正文和清单，向界面报告失败', async () => {
    const { runtime, storage, notify } = setup();
    await runtime.begin({ name: '资料', file });
    const previous = runtime.getState().jobs[0];
    storage.create.mockRejectedValueOnce(new Error('storage failed'));
    const result = await runtime.editPage(1, '保存失败的正文');
    expect(result).toBe(false);
    expect(runtime.getState().preview?.text).toBe('文档正文');
    expect(runtime.getState().jobs[0].id).toBe(previous.id);
    expect(storage.remove).not.toHaveBeenCalledWith(previous.id);
    expect(notify).toHaveBeenCalledWith('document_edit_failed');
  });
  it('未配置 Embedding 时仍可编辑解析正文，之后配置并确认时使用编辑内容', async () => {
    const { runtime, embedding, writeChunk } = setup();
    embedding.mockReturnValue(null);
    await runtime.begin({ name: '资料', file });
    await runtime.editPage(1, '配置前编辑的正文');
    expect(runtime.getState().preview?.text).toBe('配置前编辑的正文');
    embedding.mockReturnValue({ route, collectionName: 'frozen', maxChunkCharacters: 500 });
    await runtime.confirm();
    expect(runtime.getState().jobs[0].document.text).toBe('配置前编辑的正文');
    expect(writeChunk).not.toHaveBeenCalled();
  });
  it('保存编辑正文后重新分块并持久化新版本，不发起向量化', async () => {
    const { runtime, writeChunk, storage } = setup();
    await runtime.begin({ name: '资料', file });
    const previous = runtime.getState().jobs[0];
    await runtime.editPage(1, '用户修订后的正文');
    const next = runtime.getState().jobs[0];
    expect(next.document.text).toBe('用户修订后的正文');
    expect(next.documentVersion).not.toBe(previous.documentVersion);
    expect(next.chunks.map(chunk => chunk.text).join('')).toContain('用户修订后的正文');
    expect(storage.remove).toHaveBeenCalledWith(previous.id);
    expect(writeChunk).not.toHaveBeenCalled();
  });
  it('相同内容的不同文件应分别保留任务，完成一份不影响另一份', async () => {
    const { runtime } = setup();
    await runtime.beginBatch({ name: '资料', files: [file, { ...file, name: 'copy.txt' } as File] });
    const items = runtime.getState().items;
    expect(items).toHaveLength(2);
    expect(items.map(item => (item as typeof item & { job?: KnowledgeImportJob }).job?.id)).toEqual(items.map(item => item.id));
    await runtime.confirm(items[0].id);
    expect(runtime.getState().items.map(item => item.id)).toEqual([items[1].id]);
    expect(runtime.getState().jobs.filter(job => job.status === 'ready')).toHaveLength(1);
  });
  it('即使页面尚未恢复任务，删除资料也从存档定位并清理向量', async () => {
    const original = setup();
    await original.runtime.begin({ name: '资料', file });
    await original.runtime.confirm();
    const job = original.runtime.getState().jobs[0];
    const fresh = setup();
    fresh.jobs.set(job.id, structuredClone(job));
    fresh.getSourceScope.mockReturnValueOnce({ knowledgeBaseId: job.knowledgeBaseId, documentVersion: job.documentVersion });
    await fresh.runtime.removeKnowledgeBase('source-virtual');
    expect(fresh.deleteVectors).toHaveBeenCalledWith(expect.objectContaining({ id: job.id }));
    expect(fresh.storage.remove).toHaveBeenCalledWith(job.id);
  });
  it('删除旧资料剩余内容不删除已拆分文件的任务', async () => {
    const { runtime, getSourceScope, deleteResidualVectors, deleteVectors, storage, updateBase } = setup();
    await runtime.begin({ name: '资料', file });
    await runtime.confirm();
    const job = runtime.getState().jobs[0];
    getSourceScope.mockReturnValueOnce({ knowledgeBaseId: job.knowledgeBaseId, excludedDocumentVersions: [job.documentVersion] });
    await runtime.removeKnowledgeBase(job.knowledgeBaseId);
    expect(deleteResidualVectors).toHaveBeenCalledOnce();
    expect(deleteVectors).not.toHaveBeenCalled();
    expect(storage.remove).not.toHaveBeenCalled();
    expect(updateBase).toHaveBeenCalledWith(job.knowledgeBaseId, expect.objectContaining({ hidden: true, searchEnabled: false }));
  });
  it('文件完成和恢复后同步已发布资料范围', async () => {
    const { runtime, syncSources } = setup();
    await runtime.begin({ name: '资料', file });
    await runtime.confirm();
    expect(syncSources).toHaveBeenCalledWith(expect.arrayContaining([expect.objectContaining({ status: 'ready' })]));
    syncSources.mockClear();
    await runtime.restore();
    expect(syncSources).toHaveBeenCalledWith(expect.arrayContaining([expect.objectContaining({ status: 'ready' })]));
  });
  it('删除迁移后的文件资料只删除其原始文档任务', async () => {
    const { runtime, getSourceScope, deleteVectors, storage, removeBase, markSourceDeleted } = setup();
    await runtime.begin({ name: '资料', file });
    await runtime.confirm();
    const job = runtime.getState().jobs[0];
    getSourceScope.mockReturnValueOnce({ knowledgeBaseId: job.knowledgeBaseId, documentVersion: job.documentVersion });
    await runtime.removeKnowledgeBase('source-virtual');
    expect(deleteVectors).toHaveBeenCalledWith(expect.objectContaining({ id: job.id }));
    expect(markSourceDeleted).toHaveBeenCalledWith({ knowledgeBaseId: job.knowledgeBaseId, documentVersion: job.documentVersion });
    expect(storage.remove).toHaveBeenCalledWith(job.id);
    expect(removeBase).toHaveBeenCalledWith('source-virtual');
  });
  it('移除失败的导入任务时也清理已经写入的分块', async () => {
    const { runtime, deleteVectors, writeChunk } = setup();
    await runtime.begin({ name: '资料', file });
    writeChunk.mockRejectedValueOnce(new Error('failure'));
    const item = runtime.getState().items[0];
    await runtime.confirm(item.id);
    await runtime.removeFile(item.id);
    expect(deleteVectors).toHaveBeenCalledWith(expect.objectContaining({ id: item.id }));
  });
  it('删除已完成资料时先删除对应向量，失败时保留资料记录', async () => {
    const { runtime, deleteVectors, removeBase, storage } = setup();
    await runtime.begin({ name: '资料', file });
    await runtime.confirm();
    const job = runtime.getState().jobs[0];
    deleteVectors.mockRejectedValueOnce(new Error('qdrant unavailable'));
    await runtime.removeKnowledgeBase(job.knowledgeBaseId);
    expect(deleteVectors).toHaveBeenCalledWith(expect.objectContaining({ id: job.id }));
    expect(storage.remove).not.toHaveBeenCalled();
    expect(removeBase).not.toHaveBeenCalled();
    expect(runtime.getState().jobs).toHaveLength(1);
  });
  it('多个新文件各自拥有独立身份，完成第一份即可安全启用', async () => {
    const { runtime, addBase, updateBase } = setup();
    await runtime.beginBatch({ name: '资料', files: [file, { ...file, name: 'second.txt' } as File] });
    const items = runtime.getState().items;
    expect(addBase).toHaveBeenCalledTimes(2);
    expect(new Set(items.map(item => item.knowledgeBaseId)).size).toBe(2);
    await runtime.confirm(items[0]?.id);
    expect(updateBase).toHaveBeenCalledWith(items[0]?.knowledgeBaseId, expect.objectContaining({ indexingStatus: 'ready', searchEnabled: true }));
    expect(updateBase).not.toHaveBeenCalledWith(items[1]?.knowledgeBaseId, expect.objectContaining({ indexingStatus: 'ready' }));
  });
  it('先解析和持久化预览，明确确认后才收费写入，全ack才开启搜索', async () => {
    const { runtime, writeChunk, addBase, updateBase } = setup();
    await runtime.begin({ name: '资料', file });
    expect(runtime.getState().preview?.text).toBe('文档正文');
    expect(addBase).toHaveBeenCalledWith(expect.objectContaining({ indexingStatus: 'awaiting_confirmation', searchEnabled: false }));
    expect(runtime.getState().jobs[0].status).toBe('awaiting_confirmation');
    expect(writeChunk).not.toHaveBeenCalled();
    await runtime.confirm();
    expect(writeChunk).toHaveBeenCalledOnce();
    expect(runtime.getState().jobs[0].status).toBe('ready');
    expect(updateBase).toHaveBeenLastCalledWith(expect.any(String), expect.objectContaining({ indexingStatus: 'ready', searchEnabled: true }));
  });
  it('重启只恢复存档，不自动重发收费请求；失败后可显式重试', async () => {
    const { runtime, writeChunk, updateBase } = setup();
    await runtime.begin({ name: '资料', file });
    writeChunk.mockRejectedValueOnce(new Error('failure'));
    await runtime.confirm();
    expect(runtime.getState().jobs[0].status).toBe('failed');
    await runtime.restore();
    expect(writeChunk).toHaveBeenCalledOnce();
    expect(updateBase).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ indexingStatus: 'failed', searchEnabled: false }));
    await runtime.retryJob(runtime.getState().jobs[0].id);
    expect(writeChunk).toHaveBeenCalledTimes(2);
    expect(runtime.getState().jobs[0].status).toBe('ready');
  });
  it('删除知识库同时移除本机存档，迟到进度不能重建库', async () => {
    const { runtime, storage, removeBase } = setup();
    await runtime.begin({ name: '资料', file });
    const job = runtime.getState().jobs[0];
    await runtime.removeKnowledgeBase(job.knowledgeBaseId);
    expect(storage.remove).toHaveBeenCalledWith(job.id);
    expect(removeBase).toHaveBeenCalledWith(job.knowledgeBaseId);
    expect(runtime.getState().jobs).toEqual([]);
    expect(runtime.getState().preview).toBeUndefined();
  });
  it('用户在预览后更换Embedding设置，不改变已冻结的来源和集合', async () => {
    const { runtime, embedding, writerFactory } = setup();
    await runtime.begin({ name: '资料', file });
    embedding.mockReturnValue({ route: { ...route, source: 'byok' }, collectionName: 'another', maxChunkCharacters: 100 });
    await runtime.confirm();
    expect(writerFactory).toHaveBeenCalledWith(expect.objectContaining({ collectionName: 'frozen', route: expect.objectContaining({ source: 'server' }) }));
  });
  it('可将单个文件加入已有知识库，并保持该库原有的检索状态', async () => {
    const { runtime, addBase, updateBase } = setup();
    await runtime.begin({ name: '原有知识库', file, targetKnowledgeBaseId: 'kb-ready' });

    expect(addBase).not.toHaveBeenCalled();
    expect(runtime.getState().jobs[0]?.knowledgeBaseId).toBe('kb-ready');
    expect(updateBase).not.toHaveBeenCalledWith(
      'kb-ready',
      expect.objectContaining({ searchEnabled: false })
    );
  });
  it('批量文件默认使用各自文件名作为资料名', async () => {
    const { runtime, addBase, updateBase } = setup();
    const secondFile = { ...file, name: 'second.txt' } as File;

    await runtime.beginBatch({ name: '资料集合', files: [file, secondFile] });

    expect(addBase.mock.calls.map(call => call[0].name)).toEqual(['resume', 'second']);
    const items = runtime.getState().items;
    expect(items).toHaveLength(2);
    expect(new Set(items.map(item => item.knowledgeBaseId)).size).toBe(2);
    expect(runtime.getState().jobs).toHaveLength(2);

    await runtime.confirm(items[0]?.id);
    expect(updateBase).toHaveBeenCalledWith(
      items[0]?.knowledgeBaseId,
      expect.objectContaining({ indexingStatus: 'ready', searchEnabled: true })
    );

    await runtime.confirm(items[1]?.id);
    expect(updateBase).toHaveBeenLastCalledWith(
      items[1]?.knowledgeBaseId,
      expect.objectContaining({ indexingStatus: 'ready', searchEnabled: true })
    );
  });

  it('批量追加到已有库时所有文件共享原库身份且不重置其检索状态', async () => {
    const { runtime, addBase, updateBase } = setup();
    const secondFile = { ...file, name: 'second.txt' } as File;

    await runtime.beginBatch({
      name: '',
      files: [file, secondFile],
      targetKnowledgeBaseId: 'kb-ready',
    });

    expect(addBase).not.toHaveBeenCalled();
    expect(runtime.getState().items).toHaveLength(2);
    expect(runtime.getState().items.map(item => item.knowledgeBaseId)).toEqual([
      'kb-ready',
      'kb-ready',
    ]);
    expect(updateBase).not.toHaveBeenCalledWith(
      'kb-ready',
      expect.objectContaining({ searchEnabled: false })
    );
  });
  it('Embedding 初始未配置时，之后补齐配置会冻结并复用同批路由', async () => {
    const { runtime, embedding } = setup();
    const secondFile = { ...file, name: 'second.txt' } as File;
    embedding.mockReturnValue(null as never);

    await runtime.beginBatch({ name: '资料集合', files: [file, secondFile] });
    expect(runtime.getState().jobs).toHaveLength(0);

    const laterRoute = { ...route, model: 'embedding-after-setup' };
    embedding.mockReturnValue({
      route: laterRoute,
      collectionName: 'configured-later',
      maxChunkCharacters: 500,
    });
    const items = runtime.getState().items;
    await runtime.confirm(items[0]?.id);
    await runtime.confirm(items[1]?.id);

    expect(runtime.getState().jobs).toHaveLength(2);
    expect(
      runtime.getState().jobs.map(job => job.embedding.route.model)
    ).toEqual(['embedding-after-setup', 'embedding-after-setup']);
  });
  it('拒绝追加到与当前 Embedding 模型不兼容的知识库', async () => {
    const { runtime, addBase, notify } = setup();
    await runtime.begin({ name: '', file, targetKnowledgeBaseId: 'kb-other-model' });

    expect(runtime.getState().items).toEqual([]);
    expect(addBase).not.toHaveBeenCalled();
    expect(notify).toHaveBeenCalledWith('document_embedding_incompatible');
  });
  it('连续导入多个文件时分别保留目标、状态和待处理卡片', async () => {
    const { runtime } = setup();
    await runtime.begin({ name: '第一份资料', file });
    await runtime.begin({
      name: '第二份资料',
      file: { ...file, name: 'second.txt' } as File,
    });

    expect(runtime.getState().items).toHaveLength(2);
    expect(runtime.getState().items.map(item => item.fileName)).toEqual([
      'resume.txt',
      'second.txt',
    ]);
    expect(new Set(runtime.getState().items.map(item => item.knowledgeBaseId)).size).toBe(2);
    expect(runtime.getState().jobs).toHaveLength(2);
  });
  it('新进程恢复待确认文档后仍可预览并显式确认，不自动入库', async () => {
    const source = setup();
    await source.runtime.begin({ name: '资料', file });
    const job = source.runtime.getState().jobs[0];
    const fresh = setup();
    fresh.jobs.set(job.id, structuredClone(job));
    await fresh.runtime.restore();
    expect(fresh.writeChunk).not.toHaveBeenCalled();
    expect(fresh.runtime.getState().preview?.text).toBe('文档正文');
    await fresh.runtime.confirm();
    expect(fresh.writeChunk).toHaveBeenCalledOnce();
    expect(fresh.runtime.getState().jobs[0].status).toBe('ready');
  });

  it('恢复待确认文档时保留混合页面需核对的提示', async () => {
    const source = setup();
    source.parse.mockResolvedValueOnce({ ...document, warnings: [{ reason: 'document_layout_approximate', pageNumber: 1 }] });
    await source.runtime.begin({ name: '资料', file });
    const job = source.runtime.getState().jobs[0];
    const fresh = setup();
    fresh.jobs.set(job.id, structuredClone(job));
    await fresh.runtime.restore();
    expect(fresh.runtime.getState().preview).toMatchObject({ layoutWarningPages: [1] });
  });

  it('多笔待确认文档可分别重新打开预览并确认，不被最新文件永久遮蔽', async () => {
    const { runtime, writeChunk } = setup();
    await runtime.begin({ name: '第一份资料', file });
    const first = runtime.getState().jobs[0];
    await runtime.begin({ name: '第二份资料', file });
    expect(writeChunk).not.toHaveBeenCalled();
    await runtime.openPreview(first.id);
    await runtime.confirm();
    expect(runtime.getState().jobs.find(job => job.id === first.id)?.status).toBe('ready');
    expect(runtime.getState().jobs.filter(job => job.status === 'awaiting_confirmation')).toHaveLength(1);
    expect(writeChunk).toHaveBeenCalledOnce();
  });
  it('准备存档尚未完成时删除目标，迟到创建的正文和分块也被清除', async () => {
    const { runtime, storage, jobs, addBase, writeChunk } = setup();
    let finish!: () => void;
    storage.create.mockImplementationOnce(job => new Promise(resolve => {
      finish = () => { jobs.set(job.id, structuredClone(job)); resolve(structuredClone(job)); };
    }));
    const pending = runtime.begin({ name: '待删除资料', file });
    await vi.waitFor(() => expect(storage.create).toHaveBeenCalledOnce());
    await runtime.removeKnowledgeBase(addBase.mock.calls[0][0].id);
    finish();
    await pending;
    expect(jobs.size).toBe(0);
    expect(runtime.getState().jobs).toEqual([]);
    expect(writeChunk).not.toHaveBeenCalled();
  });

  it('未入库 PDF 按页重识别后保留文字层并更新待确认清单，不自动计费', async () => {
    const pdf = { ...document, source: { ...document.source, name: 'resume.pdf', format: 'pdf' } };
    const { runtime, writeChunk, storage } = setup(pdf);
    await runtime.begin({ name: '资料', file: { ...file, name: 'resume.pdf', type: 'application/pdf' } as File });
    const original = runtime.getState().jobs[0];
    await runtime.requestOcrPages('1');
    expect(runtime.getState().preview?.text).toBe('文档正文\n重识别后的文档正文');
    expect(writeChunk).not.toHaveBeenCalled();
    const next = runtime.getState().jobs[0];
    expect(runtime.getState().jobs).toHaveLength(1);
    expect(next.id).not.toBe(original.id);
    expect(next.knowledgeBaseId).toBe(original.knowledgeBaseId);
    expect(next.status).toBe('awaiting_confirmation');
    expect(next.document.text).toBe('文档正文\n重识别后的文档正文');
    expect(runtime.getState().preview?.text).toBe('文档正文\n重识别后的文档正文');
    expect(storage.remove).toHaveBeenCalledWith(original.id);
    expect(writeChunk).not.toHaveBeenCalled();
  });
  it('新页正文存档未完成时确认旧预览不触发写入', async () => {
    const pdf = { ...document, source: { ...document.source, name: 'resume.pdf', format: 'pdf' } };
    const { runtime, storage, writeChunk, jobs } = setup(pdf);
    await runtime.begin({ name: '资料', file: { ...file, name: 'resume.pdf', type: 'application/pdf' } as File });
    let finish!: () => void;
    storage.create.mockImplementationOnce(job => new Promise(resolve => {
      finish = () => { jobs.set(job.id, structuredClone(job)); resolve(structuredClone(job)); };
    }));
    const pending = runtime.requestOcrPages('1');
    await vi.waitFor(() => expect(storage.create).toHaveBeenCalledTimes(2));
    await runtime.confirm();
    expect(writeChunk).not.toHaveBeenCalled();
    finish();
    await pending;
    await runtime.confirm();
    expect(writeChunk).toHaveBeenCalledTimes(2);
  });
  it('已入库版本不提供按页重识别，避免失败时破坏既有可用库', async () => {
    const pdf = { ...document, source: { ...document.source, name: 'resume.pdf', format: 'pdf' } };
    const { runtime, parse, writeChunk } = setup(pdf);
    await runtime.begin({ name: '资料', file: { ...file, name: 'resume.pdf', type: 'application/pdf' } as File });
    await runtime.confirm();
    await runtime.requestOcrPages('1');
    expect(parse).toHaveBeenCalledOnce();
    expect(writeChunk).toHaveBeenCalledOnce();
    expect(runtime.getState().jobs[0].status).toBe('ready');
  });

});
