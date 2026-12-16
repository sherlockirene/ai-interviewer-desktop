// Integration test for LangChainMemoryProvider with real Qdrant.
import { describe, expect, it } from 'vitest';

import { QdrantVectorStore } from '@langchain/qdrant';

import type { EmbeddingProvider } from '../../contracts/EmbeddingProvider';
import { LangChainMemoryProvider } from '../LangChainMemoryProvider';
import { EmbeddingProviderEmbeddings } from '../langchain/EmbeddingProviderEmbeddings';
import type { MemoryEntry } from '../../types';

const QDRANT_URL = process.env.QDRANT_URL;
const QDRANT_COLLECTION = process.env.QDRANT_COLLECTION;

const shouldRun =
  typeof QDRANT_URL === 'string' &&
  QDRANT_URL.trim().length > 0 &&
  typeof QDRANT_COLLECTION === 'string' &&
  QDRANT_COLLECTION.trim().length > 0;

const runIf = shouldRun ? it : it.skip;

describe('LangChainMemoryProvider (integration)', () => {
  runIf('writes and searches memory entries via Qdrant', async () => {
    // Ensure the Qdrant collection vector size matches this embedding length.
    const embeddingProvider: EmbeddingProvider = {
      embed: async text => toVector(text, 6),
      embedMany: async texts => texts.map(text => toVector(text, 6)),
    };

    const embeddings = new EmbeddingProviderEmbeddings(embeddingProvider);
    const vectorStore = await QdrantVectorStore.fromExistingCollection(
      embeddings,
      {
        url: QDRANT_URL as string,
        collectionName: QDRANT_COLLECTION as string,
      }
    );

    const provider = new LangChainMemoryProvider({
      vectorStore,
      embeddingProvider,
    });

    const entry: MemoryEntry = {
      id: `integration-${Date.now()}`,
      kind: 'note',
      content: 'Qdrant integration memory',
      metadata: {
        createdAt: new Date().toISOString(),
        source: 'integration',
        tags: ['qdrant'],
      },
    };

    await expect(
      provider.write({
        entries: [entry],
      })
    ).resolves.toBeUndefined();

    const results = await provider.search({
      question: 'Qdrant integration',
      topK: 3,
    });

    expect(results.some(chunk => chunk.content === entry.content)).toBe(true);
  });
});

const toVector = (text: string, size: number): number[] => {
  const base = text.length % 10;
  const vector: number[] = [];
  for (let index = 0; index < size; index += 1) {
    vector.push((base + index) / 10);
  }
  return vector;
};
