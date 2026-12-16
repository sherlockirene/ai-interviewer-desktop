// Unit tests for the LangChain memory provider adapter.

import { describe, expect, it, vi } from 'vitest';

import { MemorySearchDegradedError } from '../../contracts/MemoryProvider';
import { LangChainMemoryProvider } from '../LangChainMemoryProvider';
import type { MemoryEntry, MemoryWriteRequest } from '../../types';

const MEMORY_ENTRY: MemoryEntry = {
  id: 'entry-1',
  kind: 'summary',
  content: 'Short summary of the answer.',
  metadata: {
    createdAt: '2024-01-01T00:00:00.000Z',
    source: 'manual',
    tags: ['demo'],
    knowledgeBaseId: 'interview',
  },
};

const MEMORY_REQUEST: MemoryWriteRequest = {
  entries: [MEMORY_ENTRY],
};

describe('LangChainMemoryProvider', () => {
  it('search maps retriever results to memory chunks', async () => {
    const retriever = {
      invoke: async () => [
        {
          pageContent: 'Memory A',
          metadata: {
            id: 'm-1',
            source: 'interview',
            tags: ['core'],
            createdAt: '2024-01-02T00:00:00.000Z',
          },
        },
      ],
    };

    const provider = new LangChainMemoryProvider({ retriever });

    await expect(
      provider.search({ question: 'What is DI?', topK: 3 })
    ).resolves.toEqual([
      {
        id: 'm-1',
        content: 'Memory A',
        metadata: {
          source: 'interview',
          tags: ['core'],
          createdAt: '2024-01-02T00:00:00.000Z',
        },
      },
    ]);
  });

  it('search preserves knowledge source locations and structure metadata', async () => {
    const retriever = {
      invoke: async () => [
        {
          pageContent: 'int add(int left, int right) { return left + right; }',
          metadata: {
            id: 'cpp-code-1',
            source: 'C++面试知识库-含上下文.md',
            createdAt: '2026-10-27T00:00:00.000Z',
            knowledgeBaseId: 'kb-cpp',
            documentVersion: 'sha256-cpp',
            pageNumber: 3,
            ordinal: 14,
            sourceBlockId: 'block-code',
            sourceStart: 120,
            sourceEnd: 188,
            method: 'text',
            sectionPath: ['C++ 面试', '对象生命周期'],
            contentKind: 'code',
            codeLanguage: 'cpp',
          },
        },
      ],
    };
    const provider = new LangChainMemoryProvider({ retriever });

    await expect(
      provider.search({ question: '资源释放', topK: 1 })
    ).resolves.toMatchObject([
      {
        id: 'cpp-code-1',
        metadata: {
          knowledgeBaseId: 'kb-cpp',
          documentVersion: 'sha256-cpp',
          pageNumber: 3,
          ordinal: 14,
          sourceBlockId: 'block-code',
          sourceStart: 120,
          sourceEnd: 188,
          method: 'text',
          sectionPath: ['C++ 面试', '对象生命周期'],
          contentKind: 'code',
          codeLanguage: 'cpp',
        },
      },
    ]);
  });

  it('search filters by knowledge base ids when provided', async () => {
    const retriever = {
      invoke: async () => [
        {
          pageContent: 'Interview memory',
          metadata: {
            id: 'm-1',
            knowledgeBaseId: 'interview',
          },
        },
        {
          pageContent: 'Custom memory',
          metadata: {
            id: 'm-2',
            knowledgeBaseId: 'ollama',
          },
        },
      ],
    };

    const provider = new LangChainMemoryProvider({ retriever });

    await expect(
      provider.search({
        question: 'Filter',
        topK: 5,
        knowledgeBaseIds: ['ollama'],
      })
    ).resolves.toEqual([
      {
        id: 'm-2',
        content: 'Custom memory',
        metadata: {
          knowledgeBaseId: 'ollama',
        },
      },
    ]);
  });

  it('search returns entries from multiple enabled knowledge bases', async () => {
    const retriever = {
      invoke: async () => [
        {
          pageContent: 'Interview memory',
          metadata: {
            id: 'm-1',
            knowledgeBaseId: 'interview',
          },
        },
        {
          pageContent: 'Custom memory',
          metadata: {
            id: 'm-2',
            knowledgeBaseId: 'ollama',
          },
        },
        {
          pageContent: 'Other memory',
          metadata: {
            id: 'm-3',
            knowledgeBaseId: 'other',
          },
        },
      ],
    };

    const provider = new LangChainMemoryProvider({ retriever });

    await expect(
      provider.search({
        question: 'Filter',
        topK: 5,
        knowledgeBaseIds: ['interview', 'ollama'],
      })
    ).resolves.toEqual([
      {
        id: 'm-1',
        content: 'Interview memory',
        metadata: {
          knowledgeBaseId: 'interview',
        },
      },
      {
        id: 'm-2',
        content: 'Custom memory',
        metadata: {
          knowledgeBaseId: 'ollama',
        },
      },
    ]);
  });

  it('search returns empty array when retriever throws', async () => {
    const retriever = {
      invoke: async () => {
        throw new Error('boom');
      },
    };

    const provider = new LangChainMemoryProvider({ retriever });

    await expect(
      provider.search({ question: 'Test', topK: 2 })
    ).resolves.toEqual([]);
  });

  it('search returns empty array when vector store returns nothing', async () => {
    const vectorStore = {
      similaritySearch: async () => [],
      addDocuments: async () => undefined,
    };

    const provider = new LangChainMemoryProvider({ vectorStore });

    await expect(
      provider.search({ question: 'Test', topK: 1 })
    ).resolves.toEqual([]);
  });

  it('search maps vector store results to memory chunks', async () => {
    const vectorStore = {
      similaritySearch: async () => [
        {
          pageContent: 'Vector Memory',
          metadata: { id: 'vec-1', source: 'vector' },
        },
      ],
      addDocuments: async () => undefined,
    };

    const provider = new LangChainMemoryProvider({ vectorStore });

    await expect(
      provider.search({ question: 'Vector query', topK: 2 })
    ).resolves.toEqual([
      {
        id: 'vec-1',
        content: 'Vector Memory',
        metadata: {
          source: 'vector',
        },
      },
    ]);
  });

  it('search returns empty array when vector store throws', async () => {
    const vectorStore = {
      similaritySearch: async () => {
        throw new Error('boom');
      },
      addDocuments: async () => undefined,
    };

    const provider = new LangChainMemoryProvider({ vectorStore });

    await expect(
      provider.search({ question: 'Test', topK: 1 })
    ).resolves.toEqual([]);
  });

  it('write propagates vector store failure', async () => {
    const vectorStore = {
      similaritySearch: async () => [],
      addDocuments: async () => {
        throw new Error('boom');
      },
    };

    const provider = new LangChainMemoryProvider({ vectorStore });

    await expect(provider.write(MEMORY_REQUEST)).rejects.toThrow('boom');
  });

  it('reuses a single embedding for vector search when supported', async () => {
    const embed = vi.fn(async () => [0.1, 0.2]);
    const similaritySearch = vi.fn(async () => []);
    const similaritySearchByVector = vi.fn(async () => [
      {
        pageContent: 'Vector by embedding',
        metadata: { id: 'vec-embed-1' },
      },
    ]);

    const provider = new LangChainMemoryProvider({
      vectorStore: {
        similaritySearch,
        similaritySearchByVector,
        addDocuments: async () => undefined,
      },
      embeddingProvider: {
        embed,
        embedMany: async () => [],
      },
    });

    await expect(
      provider.search({ question: 'Test', topK: 1 })
    ).resolves.toEqual([
      {
        id: 'vec-embed-1',
        content: 'Vector by embedding',
      },
    ]);

    expect(embed).toHaveBeenCalledTimes(1);
    expect(similaritySearchByVector).toHaveBeenCalledTimes(1);
    expect(similaritySearch).not.toHaveBeenCalled();
  });

  it('reports query embedding, vector request, and result mapping timings', async () => {
    const timingEvents: Array<{ stage: string; durationMs: number }> = [];
    const provider = new LangChainMemoryProvider({
      vectorStore: {
        similaritySearch: async () => [],
        similaritySearchByVector: async () => [
          { pageContent: '检索结果', metadata: { id: 'timed-result' } },
        ],
        similaritySearchByVectorWithTiming: async (
          _queryVector,
          _topK,
          _filter,
          onTiming
        ) => {
          onTiming({ stage: 'qdrant_search', durationMs: 4 });
          return [
            { pageContent: '检索结果', metadata: { id: 'timed-result' } },
          ];
        },
        addDocuments: async () => undefined,
      },
      embeddingProvider: {
        embed: async () => [0.1, 0.2],
        embedMany: async () => [],
      },
    });

    await expect(
      provider.search({
        question: '不应写入日志的查询正文',
        topK: 1,
        onTiming: event => timingEvents.push(event),
      })
    ).resolves.toMatchObject([{ id: 'timed-result', content: '检索结果' }]);

    expect(timingEvents.map(event => event.stage)).toEqual([
      'query_embedding',
      'qdrant_search',
      'vector_store_request',
      'result_mapping',
    ]);
    expect(timingEvents.every(event => event.durationMs >= 0)).toBe(true);
    expect(JSON.stringify(timingEvents)).not.toContain('不应写入日志的查询正文');
  });

  it('keeps search results when a timing reporter throws', async () => {
    const provider = new LangChainMemoryProvider({
      vectorStore: {
        similaritySearch: async () => [],
        similaritySearchByVector: async () => [
          { pageContent: '必须保留的检索结果', metadata: { id: 'safe-result' } },
        ],
        addDocuments: async () => undefined,
      },
      embeddingProvider: {
        embed: async () => [0.1, 0.2],
        embedMany: async () => [],
      },
    });

    await expect(
      provider.search({
        question: '面试问题',
        topK: 1,
        onTiming: () => {
          throw new Error('diagnostics unavailable');
        },
      })
    ).resolves.toMatchObject([{ id: 'safe-result', content: '必须保留的检索结果' }]);
  });

  it('pushes knowledge base filters into vector search before limiting results', async () => {
    const embed = vi.fn(async () => [0.1, 0.2]);
    const similaritySearchByVector = vi.fn(async () => [
      {
        pageContent: '面试评分标准：技术能力 40%',
        metadata: { id: 'current-1', knowledgeBaseId: 'kb-current' },
      },
    ]);

    const provider = new LangChainMemoryProvider({
      vectorStore: {
        similaritySearch: async () => [],
        similaritySearchByVector,
        addDocuments: async () => undefined,
      },
      embeddingProvider: {
        embed,
        embedMany: async () => [],
      },
    });

    await expect(
      provider.search({
        question: '请根据知识库内容评估候选人的面试表现。',
        topK: 3,
        knowledgeBaseIds: ['kb-current'],
      })
    ).resolves.toEqual([
      {
        id: 'current-1',
        content: '面试评分标准：技术能力 40%',
        metadata: { knowledgeBaseId: 'kb-current' },
      },
    ]);

    expect(similaritySearchByVector).toHaveBeenCalledWith(
      [0.1, 0.2],
      3,
      {
        must: [
          {
            key: 'metadata.knowledgeBaseId',
            match: { any: ['kb-current'] },
          },
        ],
      }
    );
  });

  it('throws degradable error when vector search embedding is empty', async () => {
    const provider = new LangChainMemoryProvider({
      vectorStore: {
        similaritySearch: async () => [],
        similaritySearchByVector: async () => [],
        addDocuments: async () => undefined,
      },
      embeddingProvider: {
        embed: async () => [],
        embedMany: async () => [],
      },
    });

    await expect(
      provider.search({ question: 'Failure', topK: 1 })
    ).rejects.toEqual(new MemorySearchDegradedError('embedding_empty'));
  });

  it('throws degradable error when vector search embedding throws', async () => {
    const provider = new LangChainMemoryProvider({
      vectorStore: {
        similaritySearch: async () => [],
        similaritySearchByVector: async () => [],
        addDocuments: async () => undefined,
      },
      embeddingProvider: {
        embed: async () => {
          throw new Error('boom');
        },
        embedMany: async () => [],
      },
    });

    await expect(
      provider.search({ question: 'Failure', topK: 1 })
    ).rejects.toEqual(new MemorySearchDegradedError('boom'));
  });
});
