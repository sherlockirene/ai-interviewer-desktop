// Integration test: write → search roundtrip with real Qdrant.
// Uses a deterministic fake embedding so search results are predictable.
import { describe, expect, it, afterAll } from 'vitest';

import { QdrantVectorStore } from '@langchain/qdrant';

import type { EmbeddingProvider } from '../../contracts/EmbeddingProvider';
import { LangChainMemoryProvider } from '../LangChainMemoryProvider';
import { EmbeddingProviderEmbeddings } from '../langchain/EmbeddingProviderEmbeddings';
import type { MemoryEntry } from '../../types';

const QDRANT_URL = process.env.QDRANT_URL;
const COLLECTION = `test-write-search-${Date.now()}`;
const describeWithQdrant = QDRANT_URL ? describe : describe.skip;

/**
 * Deterministic embedding: maps text → fixed-dimension vector.
 * Same text always produces the same vector, so similarity search works.
 */
const fakeEmbedding = (dim: number): EmbeddingProvider => ({
  embed: async (text: string) => {
    const vec = new Array(dim).fill(0);
    for (let i = 0; i < text.length; i++) {
      vec[i % dim] += text.charCodeAt(i) / 1000;
    }
    // Normalize
    const norm = Math.sqrt(vec.reduce((s, v) => s + v * v, 0)) || 1;
    return vec.map(v => v / norm);
  },
  embedMany: async (texts: string[]) =>
    Promise.all(texts.map(t => fakeEmbedding(dim).embed(t))),
});

describeWithQdrant('LangChainMemoryProvider write→search roundtrip', () => {
  const embeddingProvider = fakeEmbedding(32);
  let vectorStore: QdrantVectorStore;

  it('writes entries and searches them back', async () => {
    const embeddings = new EmbeddingProviderEmbeddings(embeddingProvider);
    vectorStore = await QdrantVectorStore.fromExistingCollection(embeddings, {
      url: QDRANT_URL,
      collectionName: COLLECTION,
    });

    const provider = new LangChainMemoryProvider({
      vectorStore,
      embeddingProvider,
    });

    const entry: MemoryEntry = {
      id: `rt-${Date.now()}`,
      kind: 'note',
      content: '面试评分标准：技术能力 40%，沟通能力 30%，项目经验 30%',
      metadata: {
        createdAt: new Date().toISOString(),
        source: 'test-kb.txt',
        knowledgeBaseId: 'kb-rt-test',
      },
    };

    // Write
    await expect(provider.write({ entries: [entry] })).resolves.toBeUndefined();

    // Search — same question should find the entry via similarity
    const results = await provider.search({
      question: '面试评分标准',
      topK: 3,
    });

    expect(results.length).toBeGreaterThan(0);
    const first = results[0] as NonNullable<(typeof results)[0]>;
    expect(first.content).toContain('面试评分标准');
    expect(first.metadata?.knowledgeBaseId).toBe('kb-rt-test');
  });

  afterAll(async () => {
    // Cleanup: delete test collection
    try {
      await fetch(`${QDRANT_URL}/collections/${COLLECTION}`, {
        method: 'DELETE',
      });
    } catch {
      // ignore cleanup errors
    }
  });
});
