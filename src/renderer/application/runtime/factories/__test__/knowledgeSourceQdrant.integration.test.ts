import { afterAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { LangChainMemoryProvider } from 'lib/memory/providers/LangChainMemoryProvider';
import { createVectorStore } from '../createVectorStore';
import { deleteKnowledgeDocumentVectors } from '../deleteKnowledgeDocumentVectors';
import { deleteLegacyKnowledgeVectors } from '../deleteLegacyKnowledgeVectors';
import { createInterviewKnowledgeBase, selectSearchableKnowledgeBaseIds } from 'lib/memory/knowledgeBase';
import { migrateKnowledgeSources } from 'lib/memory/knowledgeSourceMigration';
import { knowledgePrepareFixture } from 'shared/documents/__test__/knowledgeImportFixtures';

const url = process.env.QDRANT_URL;
const collection = `ai-interviewer-memory-codex-${randomUUID()}`;
const integration = url ? describe : describe.skip;
const embedding = { embed: async () => [1, 0], embedMany: async (texts: string[]) => texts.map(() => [1, 0]) };

integration('文件资料与真实 Qdrant', () => {
  afterAll(async () => {
    const response = await fetch(`${url}/collections/${collection}`, { method: 'DELETE' });
    if (!response.ok && response.status !== 404) throw new Error('temporary_collection_cleanup_failed');
  });

  it('同一模型下可跨来源组合选择文件，排除未勾选的文件', async () => {
    const store = createVectorStore(embedding, collection, undefined, { qdrantUrl: url });
    const provider = new LangChainMemoryProvider({ vectorStore: store, embeddingProvider: embedding });
    const oldBase = `old-${randomUUID()}`;
    const newBase = `new-${randomUUID()}`;
    const unselected = `other-${randomUUID()}`;
    const entries = [
      { content: 'C++ 设计模式', metadata: { knowledgeBaseId: oldBase, documentVersion: 'design' } },
      { content: '游戏 C++', metadata: { knowledgeBaseId: oldBase, documentVersion: 'games' } },
      { content: 'React 基础', metadata: { knowledgeBaseId: newBase } },
      { content: 'Redux 问答', metadata: { knowledgeBaseId: unselected } },
    ];
    await provider.write({ entries: entries.map(entry => ({ id: randomUUID(), kind: 'note' as const, ...entry, metadata: { ...entry.metadata, createdAt: '2026-10-27T00:00:00.000Z' } })) });
    const collectionInfoResponse = await fetch(`${url}/collections/${collection}`);
    const collectionInfo = await collectionInfoResponse.json() as {
      result: { payload_schema: Record<string, unknown> };
    };
    expect(Object.keys(collectionInfo.result.payload_schema).sort()).toEqual([
      'metadata.documentVersion',
      'metadata.knowledgeBaseId',
    ]);
    const found = await provider.search({ question: '面试', topK: 10, knowledgeBaseIds: [`file-scope:${JSON.stringify([oldBase, 'design'])}`, newBase] });
    expect(new Set(found.map(item => item.content))).toEqual(new Set(['C++ 设计模式', 'React 基础']));
  });

  it('只检索勾选的文件版本，删除后不影响同库其他文件', async () => {
    const store = createVectorStore(embedding, collection, undefined, { qdrantUrl: url });
    const provider = new LangChainMemoryProvider({ vectorStore: store, embeddingProvider: embedding });
    const ids = [randomUUID(), randomUUID()];
    await provider.write({ entries: ids.map((id, index) => ({
      id, kind: 'note' as const, content: index ? '另一文件' : '目标文件',
      metadata: { knowledgeBaseId: 'same', documentVersion: index ? 'other' : 'selected', createdAt: '2026-10-27T00:00:00.000Z' },
    })) });
    const search = () => provider.search({ question: '问题', topK: 5, knowledgeBaseIds: ['file-scope:["same","selected"]'] });
    expect((await search()).map(item => item.content)).toEqual(['目标文件']);
    const residual = await provider.search({ question: '问题', topK: 5, knowledgeBaseIds: ['legacy-scope:["same",["selected"]]'] });
    expect(residual.map(item => item.content)).toEqual(['另一文件']);
    const request: typeof fetch = async (input, init) => {
      if (String(input).endsWith('/collections') && !init) {
        return new Response(JSON.stringify({ result: { collections: [{ name: collection }] } }), { status: 200 });
      }
      return fetch(input, init);
    };
    await deleteLegacyKnowledgeVectors({ knowledgeBaseId: 'same', excludedDocumentVersions: ['selected'] }, { url, request });
    expect((await search()).map(item => item.content)).toEqual(['目标文件']);
    await deleteKnowledgeDocumentVectors({ embedding: { collectionName: collection }, chunks: [{ id: ids[0], attempts: 1 }] } as never, { url });
    expect(await search()).toEqual([]);
    const other = await provider.search({ question: '问题', topK: 5, knowledgeBaseIds: ['file-scope:["same","other"]'] });
    expect(other).toEqual([]);
  });
  it('历史迁移后已完成文件和旧内容可检索，未完成文件被排除', async () => {
    const store = createVectorStore(embedding, collection, undefined, { qdrantUrl: url });
    const provider = new LangChainMemoryProvider({ vectorStore: store, embeddingProvider: embedding });
    const baseId = `legacy-${randomUUID()}`;
    const ids = [randomUUID(), randomUUID(), randomUUID()];
    await provider.write({ entries: ids.map((id, index) => ({ id, kind: 'note' as const, content: ['旧内容', '完整文件', '未完成文件'][index], metadata: { knowledgeBaseId: baseId, ...(index ? { documentVersion: index === 1 ? 'done' : 'pending' } : {}), createdAt: '2026-10-27T00:00:00.000Z' } })) });
    const base = { ...createInterviewKnowledgeBase(), id: baseId, source: 'file' as const };
    const fixture = knowledgePrepareFixture();
    const jobs = [
      { ...fixture, id: randomUUID(), knowledgeBaseId: baseId, documentVersion: 'done', status: 'ready', createdAt: 1, updatedAt: 1 },
      { ...fixture, id: randomUUID(), knowledgeBaseId: baseId, documentVersion: 'pending', status: 'indexing', createdAt: 1, updatedAt: 1 },
    ];
    const bases = migrateKnowledgeSources([base], jobs as never);
    const results = await provider.search({ question: '问题', topK: 10, knowledgeBaseIds: selectSearchableKnowledgeBaseIds(bases) });
    expect(new Set(results.map(item => item.content))).toEqual(new Set(['旧内容', '完整文件']));
  });
  it('新文件各自发布，尚未完成的文件即使已有向量也不会加入检索', async () => {
    const store = createVectorStore(embedding, collection, undefined, { qdrantUrl: url });
    const provider = new LangChainMemoryProvider({ vectorStore: store, embeddingProvider: embedding });
    const done = `done-${randomUUID()}`;
    const pending = `pending-${randomUUID()}`;
    await provider.write({ entries: [done, pending].map((id, index) => ({ id: randomUUID(), kind: 'note' as const, content: index ? '未完成资料' : '已完成资料', metadata: { knowledgeBaseId: id, createdAt: '2026-10-27T00:00:00.000Z' } })) });
    const base = createInterviewKnowledgeBase();
    const sources = [
      { ...base, id: done, source: 'file' as const, fileSource: true, indexingStatus: 'ready' as const },
      { ...base, id: pending, source: 'file' as const, fileSource: true, indexingStatus: 'indexing' as const },
    ];
    const result = await provider.search({ question: '问题', topK: 10, knowledgeBaseIds: selectSearchableKnowledgeBaseIds(sources) });
    expect(result.map(item => item.content)).toEqual(['已完成资料']);
  });
});
