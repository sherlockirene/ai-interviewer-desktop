import { describe, expect, it, vi } from 'vitest';

import { QdrantVectorStore } from '@langchain/qdrant';
import type { EmbeddingProvider } from 'lib/memory/contracts/EmbeddingProvider';
import { createVectorStore } from '../factories/createVectorStore';

vi.mock('@langchain/qdrant', () => ({
  QdrantVectorStore: {
    fromExistingCollection: vi.fn(),
  },
}));

vi.mock('../factories/ensureQdrantPayloadIndexes', () => ({
  ensureQdrantPayloadIndexes: vi.fn(async () => undefined),
}));

const createEmbeddingProvider = (): EmbeddingProvider => ({
  embed: async () => [0.1, 0.2],
  embedMany: async (texts: string[]) => texts.map(() => [0.1, 0.2]),
});

describe('vector store search diagnostics', () => {
  it('reports ranked candidate scores without logging indexed text', async () => {
    const secretBody = 'private indexed document text';
    const logger = {
      debug: vi.fn(),
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
    };
    vi.spyOn(QdrantVectorStore, 'fromExistingCollection').mockResolvedValue({
      similaritySearchVectorWithScore: vi.fn(async () => [
        [
          {
            pageContent: secretBody,
            metadata: {
              id: 'chunk-1',
              knowledgeBaseId: 'kb-cpp',
              documentVersion: 'version-1',
              ordinal: 7,
              source: 'cpp-notes.md',
              sectionPath: ['C++', '内存模型'],
              contentKind: 'code',
            },
          },
          0.37,
        ],
      ]),
      similaritySearch: vi.fn(),
      addDocuments: vi.fn(),
      ensureCollection: vi.fn(),
    } as never);

    const store = createVectorStore(
      createEmbeddingProvider(),
      'test-collection',
      logger
    );
    await store.similaritySearchByVector?.([0.1, 0.2], 3);

    expect(logger.debug).toHaveBeenCalledWith(
      'memory.search.candidates',
      expect.objectContaining({
        operation: 'vectorstore.search_candidates',
        collectionName: 'test-collection',
        requestedTopK: 3,
        candidates: [
          { rank: 1, score: 0.37 },
        ],
      })
    );
    expect(JSON.stringify(logger.debug.mock.calls)).not.toContain(secretBody);
    expect(JSON.stringify(logger.debug.mock.calls)).not.toContain('cpp-notes.md');
    expect(JSON.stringify(logger.debug.mock.calls)).not.toContain('内存模型');
    expect(JSON.stringify(logger.debug.mock.calls)).not.toContain('kb-cpp');
  });
});
