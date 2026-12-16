// 中文：真实Embedding/文档映射适配器组合，外部模型与Qdrant IO替换为确定边界。
import { describe, expect, it, vi } from 'vitest';
import { createKnowledgeDocumentWriter } from '../createKnowledgeDocumentWriter';
import type { EmbeddingProvider } from 'lib/memory/contracts/EmbeddingProvider';
import type { KnowledgeDocumentWriter } from 'renderer/application/domain/documents/KnowledgeDocumentImportService';
const snapshot = { route: { domain: 'embedding', providerId: 'aliyun', source: 'server', model: 'v4', baseUrl: 'https://example.test', selectionKey: 'selected', fallbackReason: null }, collectionName: 'frozen-collection', maxChunkCharacters: 384 };
const entry = { id: '4427dd0f-78a7-4029-bbfa-c271e31c6c67', kind: 'note', content: '真实分块正文', metadata: { knowledgeBaseId: 'kb-one', source: 'resume.pdf' } };
const setup = () => {
  const ai = { generateEmbedding: vi.fn(), generateEmbeddings: vi.fn().mockResolvedValue({ embeddings: [[1, 2, 3]] }), cancelEmbedding: vi.fn().mockResolvedValue(true) };
  const saved = vi.fn();
  const createStore = vi.fn((embedding: EmbeddingProvider, _collection: string, options?: { onTiming?: (event: { stage: 'embedding_generation' | 'collection_initialization' | 'qdrant_upsert'; durationMs: number }) => void }) => ({ addDocuments: async (documents: { pageContent: string }[]) => {
    options?.onTiming?.({ stage: 'embedding_generation', durationMs: 3 });
    options?.onTiming?.({ stage: 'collection_initialization', durationMs: 5 });
    options?.onTiming?.({ stage: 'qdrant_upsert', durationMs: 7 });
    const vectors = await embedding.embedMany(documents.map(document => document.pageContent));
    saved(documents, vectors);
  } }));
  const factory = createKnowledgeDocumentWriter as unknown as (snapshot: unknown, deps: unknown) => KnowledgeDocumentWriter;
  const writer = factory(snapshot, { ai, createStore });
  return { writer, ai, saved, createStore };
};
describe('冻结知识写入装配', () => {
  it('可区分模型生成与向量存储失败，不暴露底层原始错误', async () => {
    const embeddingFailure = setup();
    embeddingFailure.ai.generateEmbeddings.mockRejectedValueOnce(new Error('private token'));
    await expect(embeddingFailure.writer.writeChunks([entry] as never)).rejects.toMatchObject({ knowledgeStage: 'embedding', message: 'knowledge_write_failed' });
    const factory = createKnowledgeDocumentWriter as unknown as (snapshot: unknown, deps: unknown) => KnowledgeDocumentWriter;
    const storageFailure = factory(snapshot, { createStore: () => ({ addDocuments: async () => { throw new Error('private endpoint'); } }) });
    await expect(storageFailure.writeChunks([entry] as never)).rejects.toMatchObject({ knowledgeStage: 'storage', message: 'knowledge_write_failed' });
  });
  it('复用统一批量Embedding，保留UUID和知识来源，不回读当前设置', async () => {
    const { writer, ai, saved, createStore } = setup();
    const metrics = await writer.writeChunks([entry] as never, new AbortController().signal);
    expect(ai.generateEmbeddings).toHaveBeenCalledWith(expect.objectContaining({ route: snapshot.route, text: ['真实分块正文'], requestKey: expect.any(String) }));
    expect(ai.generateEmbedding).not.toHaveBeenCalled();
    expect(createStore).toHaveBeenCalledWith(expect.anything(), 'frozen-collection', { onTiming: expect.any(Function) });
    expect(metrics).toEqual({
      embeddingGenerationMs: 3,
      collectionInitializationMs: 5,
      qdrantUpsertMs: 7,
    });
    expect(saved.mock.calls[0][0][0]).toMatchObject({ id: entry.id, metadata: expect.objectContaining({ knowledgeBaseId: 'kb-one', source: 'resume.pdf' }) });
  });
  it('一次批量写入按原顺序向量化并确认整批文档', async () => {
    const { writer, ai, saved } = setup();
    const entries = [entry, { ...entry, id: 'b01256d1-4d0e-4c73-a025-8ce64b3372c2', content: '第二块正文' }, { ...entry, id: '9a4b2f86-1b82-46a8-8bc3-7b7c8d9bcb45', content: '第三块正文' }];
    const batchWriter = writer as unknown as {
      writeChunks: (documents: typeof entries, signal?: AbortSignal) => Promise<unknown>;
    };

    const metrics = await batchWriter.writeChunks(entries as never, new AbortController().signal);

    expect(ai.generateEmbeddings).toHaveBeenCalledWith(expect.objectContaining({
      route: snapshot.route,
      text: entries.map(item => item.content),
      requestKey: expect.any(String),
    }));
    expect(saved).toHaveBeenCalledOnce();
    expect(saved.mock.calls[0]?.[0].map((document: { id: string }) => document.id)).toEqual(entries.map(item => item.id));
    expect(metrics).toEqual({ embeddingGenerationMs: 3, collectionInitializationMs: 5, qdrantUpsertMs: 7 });
  });
  it('取消按同一key中止公共Embedding，并且未返回结果不能写向量', async () => {
    const { writer, ai, saved } = setup();
    const controller = new AbortController();
    ai.generateEmbeddings.mockImplementationOnce(() => new Promise(() => {}));
    const pending = writer.writeChunks([entry] as never, controller.signal);
    const rejection = expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    await vi.waitFor(() => expect(ai.generateEmbeddings).toHaveBeenCalledOnce());
    controller.abort();
    await rejection;
    expect(ai.cancelEmbedding).toHaveBeenCalledWith(ai.generateEmbeddings.mock.calls[0][0].requestKey);
    expect(saved).not.toHaveBeenCalled();
  });
});
