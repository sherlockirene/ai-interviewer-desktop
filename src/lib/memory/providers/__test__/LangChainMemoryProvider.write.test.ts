// 知识写入确认与空检索集合的回归测试，不访问外部服务。
import { describe, expect, it, vi } from 'vitest';
import type { Document } from '@langchain/core/documents';
import { validate as isUuid } from '@langchain/core/utils/uuid';
import type { MemoryEntry } from '../../types';
import { LangChainMemoryProvider } from '../LangChainMemoryProvider';

/** 中文：上游持久化清单分配的合法且稳定的向量点 UUID。 */
const ENTRY: MemoryEntry = {
  id: 'ae1c56f8-5d83-4601-88ae-0928d982e816',
  kind: 'note',
  content: '第一页的规范化正文。',
  metadata: {
    createdAt: '2026-10-26T00:00:00.000Z',
    source: 'resume.pdf',
    knowledgeBaseId: 'kb-1',
  },
};

describe('LangChainMemoryProvider write confirmation', () => {
  it('rejects a write without a vector store', async () => {
    const provider = new LangChainMemoryProvider();
    await expect(provider.write({ entries: [ENTRY] })).rejects.toThrow();
  });

  it('rejects an empty batch without invoking the vector store', async () => {
    const addDocuments = vi.fn<(documents: Document[]) => Promise<void>>(
      async () => undefined
    );
    const provider = new LangChainMemoryProvider({
      vectorStore: { similaritySearch: async () => [], addDocuments },
    });

    await expect(provider.write({ entries: [] })).rejects.toThrow();
    expect(addDocuments).not.toHaveBeenCalled();
  });

  it('preserves the same point UUID across repeated writes', async () => {
    const addDocuments = vi.fn<(documents: Document[]) => Promise<void>>(
      async () => undefined
    );
    const provider = new LangChainMemoryProvider({
      vectorStore: { similaritySearch: async () => [], addDocuments },
    });

    await provider.write({ entries: [ENTRY] });
    await provider.write({ entries: [ENTRY] });

    for (const [documents] of addDocuments.mock.calls) {
      expect(documents[0]).toMatchObject({
        id: ENTRY.id,
        pageContent: ENTRY.content,
      });
    }
    expect(addDocuments).toHaveBeenCalledTimes(2);
  });

  it('maps legacy IDs deterministically across provider restarts and KBs', async () => {
    const addDocuments = vi.fn<(documents: Document[]) => Promise<void>>(
      async () => undefined
    );
    const vectorStore = { similaritySearch: async () => [], addDocuments };
    const entry = { ...ENTRY, id: 'legacy-session-card-1' };

    await new LangChainMemoryProvider({ vectorStore }).write({
      entries: [entry],
    });
    await new LangChainMemoryProvider({ vectorStore }).write({
      entries: [entry],
    });
    await new LangChainMemoryProvider({ vectorStore }).write({
      entries: [{
        ...entry,
        metadata: { ...entry.metadata, knowledgeBaseId: 'another-kb' },
      }],
    });

    const ids = addDocuments.mock.calls.map(([documents]) => documents[0]?.id);
    expect(ids.every(id => typeof id === 'string' && isUuid(id))).toBe(true);
    expect(ids[1]).toBe(ids[0]);
    expect(ids[2]).not.toBe(ids[0]);
    expect(addDocuments.mock.calls[0]?.[0][0]?.metadata.id).toBe(entry.id);
  });
});

describe('LangChainMemoryProvider empty knowledge selection', () => {
  it.each([{ ids: [] }, { ids: [' ', ''] }])(
    'does not embed or search a selection with no usable IDs: $ids',
    async ({ ids: knowledgeBaseIds }) => {
      const embed = vi.fn(async () => [0.1, 0.2]);
      const similaritySearch = vi.fn(async () => []);
      const similaritySearchByVector = vi.fn(async () => []);
      const provider = new LangChainMemoryProvider({
        embeddingProvider: { embed, embedMany: async () => [] },
        vectorStore: {
          similaritySearch,
          similaritySearchByVector,
          addDocuments: async () => undefined,
        },
      });

      await expect(provider.search({
        question: '应该仅查询可用知识库', topK: 3, knowledgeBaseIds,
      })).resolves.toEqual([]);
      expect(embed).not.toHaveBeenCalled();
      expect(similaritySearch).not.toHaveBeenCalled();
      expect(similaritySearchByVector).not.toHaveBeenCalled();
    }
  );

  it('does not invoke a retriever for an explicitly empty selection', async () => {
    const invoke = vi.fn(async () => []);
    const provider = new LangChainMemoryProvider({ retriever: { invoke } });

    await expect(provider.search({
      question: '无可用库', topK: 3, knowledgeBaseIds: [],
    })).resolves.toEqual([]);
    expect(invoke).not.toHaveBeenCalled();
  });
});
