import { describe, expect, it } from 'vitest';
import { buildKnowledgeBaseVectorFilter } from '../langchain/memoryDocumentMapping';
import { LangChainMemoryProvider } from '../LangChainMemoryProvider';

describe('文件级知识资料过滤', () => {
  it('历史剩余资料排除所有已知文件及未完成版本，保留旧版无版本数据', async () => {
    const scope = 'legacy-scope:["shared",["ready","pending"]]';
    const documents = [
      { pageContent: '旧资料', metadata: { knowledgeBaseId: 'shared' } },
      { pageContent: '完整文件', metadata: { knowledgeBaseId: 'shared', documentVersion: 'ready' } },
      { pageContent: '半成品', metadata: { knowledgeBaseId: 'shared', documentVersion: 'pending' } },
    ];
    let received: unknown;
    const provider = new LangChainMemoryProvider({ vectorStore: {
      similaritySearch: async (_query, _k, filter) => { received = filter; return documents; },
      addDocuments: async () => undefined,
    } });
    const results = await provider.search({ question: '问题', topK: 5, knowledgeBaseIds: [scope] });
    expect(results.map(item => item.content)).toEqual(['旧资料']);
    expect(received).toEqual({ should: [{
      must: [{ key: 'metadata.knowledgeBaseId', match: { any: ['shared'] } }],
      must_not: [{ key: 'metadata.documentVersion', match: { any: ['ready', 'pending'] } }],
    }] });
  });
  it('真实 Provider 同时传递文件范围并阻止候选结果泄漏其他文档', async () => {
    const scope = 'file-scope:["shared","ready"]';
    const documents = [
      { pageContent: '完成', metadata: { knowledgeBaseId: 'shared', documentVersion: 'ready' } },
      { pageContent: '未完成', metadata: { knowledgeBaseId: 'shared', documentVersion: 'pending' } },
    ];
    let received: unknown;
    const provider = new LangChainMemoryProvider({ vectorStore: {
      similaritySearch: async (_query, _k, filter) => { received = filter; return documents; },
      addDocuments: async () => undefined,
    } });
    const results = await provider.search({ question: '问题', topK: 5, knowledgeBaseIds: [scope] });
    expect(results.map(item => item.content)).toEqual(['完成']);
    expect(received).toEqual({ should: [{ must: [
      { key: 'metadata.knowledgeBaseId', match: { any: ['shared'] } },
      { key: 'metadata.documentVersion', match: { any: ['ready'] } },
    ] }] });
  });
  it('同一旧库只允许选中的文档版本，避免其他文件或半成品进入检索', () => {
    const build = buildKnowledgeBaseVectorFilter as unknown as (
      legacyIds: string[],
      documents: Array<{ knowledgeBaseId: string; documentVersion: string }>
    ) => unknown;
    expect(build(['interview'], [
      { knowledgeBaseId: 'shared', documentVersion: 'cpp' },
      { knowledgeBaseId: 'shared', documentVersion: 'react' },
    ])).toEqual({
      should: [
        { key: 'metadata.knowledgeBaseId', match: { any: ['interview'] } },
        { must: [
          { key: 'metadata.knowledgeBaseId', match: { any: ['shared'] } },
          { key: 'metadata.documentVersion', match: { any: ['cpp', 'react'] } },
        ] },
      ],
    });
  });

  it('不同库的文档版本必须成对匹配，空选择不能变成无过滤搜索', () => {
    const build = buildKnowledgeBaseVectorFilter as unknown as (
      legacyIds: string[],
      documents: Array<{ knowledgeBaseId: string; documentVersion: string }>
    ) => unknown;
    expect(build([], [
      { knowledgeBaseId: 'cpp', documentVersion: 'v1' },
      { knowledgeBaseId: 'web', documentVersion: 'v2' },
    ])).toEqual({ should: [
      { must: [
        { key: 'metadata.knowledgeBaseId', match: { any: ['cpp'] } },
        { key: 'metadata.documentVersion', match: { any: ['v1'] } },
      ] },
      { must: [
        { key: 'metadata.knowledgeBaseId', match: { any: ['web'] } },
        { key: 'metadata.documentVersion', match: { any: ['v2'] } },
      ] },
    ] });
    expect(build([], [])).toEqual({ must: [
      { key: 'metadata.knowledgeBaseId', match: { any: [] } },
    ] });
  });
});
