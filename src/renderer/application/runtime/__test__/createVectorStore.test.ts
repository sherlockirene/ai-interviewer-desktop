// Unit tests for vector store runtime wiring.
import { describe, expect, it, vi } from 'vitest';

import { QdrantVectorStore } from '@langchain/qdrant';
import type { EmbeddingProvider } from 'lib/memory/contracts/EmbeddingProvider';
import { MemorySearchDegradedError } from 'lib/memory/contracts/MemoryProvider';
import { createVectorStore, resolveCollectionName } from '../factories/createVectorStore';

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

const createSearchRelevanceOptions = (): NonNullable<
  Parameters<typeof createVectorStore>[3]
> => ({
  searchRelevancePolicy: {
    minimumScore: 0.49,
  },
});

describe('createVectorStore', () => {
  it('passes knowledge base filters to Qdrant vector search', async () => {
    const similaritySearchVectorWithScore = vi.fn(async () => [
      [
        {
          pageContent: 'Filtered memory',
          metadata: { knowledgeBaseId: 'kb-current' },
        },
        0.9,
      ],
    ]);
    vi.spyOn(QdrantVectorStore, 'fromExistingCollection').mockResolvedValue({
      similaritySearchVectorWithScore,
      similaritySearch: vi.fn(),
      addDocuments: vi.fn(),
      ensureCollection: vi.fn(),
    } as never);

    const store = createVectorStore(createEmbeddingProvider(), 'test-collection');
    const filter = {
      must: [
        {
          key: 'metadata.knowledgeBaseId',
          match: { any: ['kb-current'] },
        },
      ],
    };

    await expect(
      store.similaritySearchByVector?.([0.1, 0.2], 3, filter)
    ).resolves.toEqual([
      {
        pageContent: 'Filtered memory',
        metadata: { knowledgeBaseId: 'kb-current' },
        score: 0.9,
      },
    ]);

    expect(similaritySearchVectorWithScore).toHaveBeenCalledWith(
      [0.1, 0.2],
      3,
      filter
    );
  });

  it('retains each candidate above the absolute floor despite a small score gap', async () => {
    const candidates = [0.5309583, 0.5262305, 0.5246248].map((score, index) => [
      {
        pageContent: `Uncertain candidate ${index + 1}`,
        metadata: { knowledgeBaseId: 'kb-current' },
      },
      score,
    ] as const);
    const similaritySearchVectorWithScore = vi.fn(async () => candidates);
    vi.spyOn(QdrantVectorStore, 'fromExistingCollection').mockResolvedValue({
      similaritySearchVectorWithScore,
      similaritySearch: vi.fn(),
      addDocuments: vi.fn(),
      ensureCollection: vi.fn(),
    } as never);

    const store = createVectorStore(
      createEmbeddingProvider(),
      'test-collection',
      undefined,
      createSearchRelevanceOptions()
    );

    await expect(
      store.similaritySearchByVector?.([0.1, 0.2], 3)
    ).resolves.toEqual([
      {
        pageContent: 'Uncertain candidate 1',
        metadata: { knowledgeBaseId: 'kb-current' },
        score: 0.5309583,
      },
      {
        pageContent: 'Uncertain candidate 2',
        metadata: { knowledgeBaseId: 'kb-current' },
        score: 0.5262305,
      },
      {
        pageContent: 'Uncertain candidate 3',
        metadata: { knowledgeBaseId: 'kb-current' },
        score: 0.5246248,
      },
    ]);
  });

  it('filters below-floor candidates from one Qdrant request without fetching extra results', async () => {
    const candidates = [0.82, 0.52, 0.48].map((score, index) => [
      { pageContent: `Relevant candidate ${index + 1}`, metadata: {} },
      score,
    ] as const);
    const similaritySearchVectorWithScore = vi.fn(async () => candidates);
    vi.spyOn(QdrantVectorStore, 'fromExistingCollection').mockResolvedValue({
      similaritySearchVectorWithScore,
      similaritySearch: vi.fn(),
      addDocuments: vi.fn(),
      ensureCollection: vi.fn(),
    } as never);

    const store = createVectorStore(
      createEmbeddingProvider(),
      'test-collection',
      undefined,
      createSearchRelevanceOptions()
    );

    await expect(
      store.similaritySearchByVector?.([0.1, 0.2], 2)
    ).resolves.toEqual([
      { pageContent: 'Relevant candidate 1', metadata: {}, score: 0.82 },
      { pageContent: 'Relevant candidate 2', metadata: {}, score: 0.52 },
    ]);
    expect(similaritySearchVectorWithScore).toHaveBeenCalledTimes(1);
    expect(similaritySearchVectorWithScore).toHaveBeenCalledWith(
      [0.1, 0.2],
      2,
      undefined
    );
  });

  it('passes collectionName to QdrantVectorStore.fromExistingCollection', async () => {
    vi.spyOn(QdrantVectorStore, 'fromExistingCollection').mockResolvedValue({
      similaritySearchVectorWithScore: vi.fn(async () => []),
      similaritySearch: vi.fn(async () => []),
      addDocuments: vi.fn(),
      ensureCollection: vi.fn(),
    } as never);

    const store = createVectorStore(createEmbeddingProvider(), 'my-custom-collection');
    await store.similaritySearch('query', 2);

    expect(QdrantVectorStore.fromExistingCollection).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ collectionName: 'my-custom-collection' }),
    );
  });

  it('allows a caller to inject an explicit Qdrant URL for isolated runs', async () => {
    vi.spyOn(QdrantVectorStore, 'fromExistingCollection').mockResolvedValue({
      similaritySearchVectorWithScore: vi.fn(async () => []),
      similaritySearch: vi.fn(async () => []),
      addDocuments: vi.fn(),
      ensureCollection: vi.fn(),
    } as never);

    const store = createVectorStore(
      createEmbeddingProvider(),
      'benchmark-collection',
      undefined,
      { qdrantUrl: 'http://127.0.0.1:6333' }
    );
    await store.similaritySearch('query', 1);

    expect(QdrantVectorStore.fromExistingCollection).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        url: 'http://127.0.0.1:6333',
        collectionName: 'benchmark-collection',
      })
    );
  });

  it('reports collection setup, Qdrant write and search durations when observed', async () => {
    const timings: Array<{ stage: string; durationMs: number }> = [];
    const ensureCollection = vi.fn(async () => undefined);
    const addVectors = vi.fn(async () => undefined);
    const similaritySearchVectorWithScore = vi.fn(async () => []);
    vi.spyOn(QdrantVectorStore, 'fromExistingCollection').mockResolvedValue({
      similaritySearchVectorWithScore,
      similaritySearch: vi.fn(async () => []),
      addDocuments: vi.fn(),
      addVectors,
      ensureCollection,
    } as never);

    const store = createVectorStore(
      createEmbeddingProvider(),
      'timed-collection',
      undefined,
      {
        qdrantUrl: 'http://127.0.0.1:6333',
        onTiming: event => timings.push(event),
      }
    );
    await store.addDocuments([
      { pageContent: '正文', metadata: { knowledgeBaseId: 'kb-timing' } },
    ]);
    await store.similaritySearchByVector?.([0.1, 0.2], 1);

    expect(timings.map(timing => timing.stage)).toEqual([
      'embedding_generation',
      'collection_initialization',
      'payload_index_initialization',
      'qdrant_upsert',
      'qdrant_search',
    ]);
    expect(timings.every(timing => timing.durationMs >= 0)).toBe(true);
  });

  it('ensures the provider/model collection exists before using the store', async () => {
    const ensureCollection = vi.fn(async () => undefined);
    vi.spyOn(QdrantVectorStore, 'fromExistingCollection').mockResolvedValue({
      similaritySearchVectorWithScore: vi.fn(async () => []),
      similaritySearch: vi.fn(async () => []),
      addDocuments: vi.fn(),
      addVectors: vi.fn(),
      ensureCollection,
    } as never);

    const store = createVectorStore(
      createEmbeddingProvider(),
      'new-provider-model-collection'
    );

    await store.addDocuments([
      {
        pageContent: '面试评分标准：技术能力 40%',
        metadata: { knowledgeBaseId: 'kb-current' },
      },
    ]);

    expect(ensureCollection).toHaveBeenCalledTimes(1);
  });

  it('degrades search but rejects writes when initialization fails', async () => {
    const fromExistingCollection = vi
      .spyOn(QdrantVectorStore, 'fromExistingCollection')
      .mockRejectedValue(new Error('init failed'));
    const logger = {
      debug: vi.fn(),
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
    };

    const store = createVectorStore(createEmbeddingProvider(), 'test-collection', logger);

    await expect(store.similaritySearch('query', 2)).rejects.toBeInstanceOf(
      MemorySearchDegradedError
    );
    await expect(store.addDocuments([
      {
        id: 'ae1c56f8-5d83-4601-88ae-0928d982e816',
        pageContent: 'Persist this knowledge',
        metadata: { knowledgeBaseId: 'kb-current' },
      },
    ])).rejects.toThrow('init failed');

    expect(fromExistingCollection).toHaveBeenCalled();
    expect(logger.debug).toHaveBeenCalledWith(
      'memory_search_degraded',
      expect.objectContaining({
        operation: 'vectorstore.search',
        degraded: true,
      })
    );
    expect(logger.warn).toHaveBeenCalledWith(
      'memory_write_failed',
      expect.objectContaining({
        operation: 'vectorstore.write',
        reason: 'init failed',
      })
    );
  });
});

describe('resolveCollectionName', () => {
  it('generates collection name with provider only', () => {
    expect(resolveCollectionName('openai')).toBe('ai-interviewer-memory-openai');
  });

  it('generates collection name with provider and model', () => {
    expect(resolveCollectionName('ollama', 'nomic-embed-text')).toBe(
      'ai-interviewer-memory-ollama-nomic-embed-text'
    );
  });

  it('generates collection name with provider only when model is empty', () => {
    expect(resolveCollectionName('openai', '')).toBe('ai-interviewer-memory-openai');
    expect(resolveCollectionName('openai', undefined)).toBe('ai-interviewer-memory-openai');
  });

  it('slugifies model with special characters', () => {
    expect(resolveCollectionName('ollama', 'Nomic Embed Text v1.5')).toBe(
      'ai-interviewer-memory-ollama-nomic-embed-text-v1-5'
    );
  });

  it('handles provider with uppercase characters', () => {
    expect(resolveCollectionName('OpenAI')).toBe('ai-interviewer-memory-openai');
  });

  it('handles provider with spaces', () => {
    expect(resolveCollectionName('my provider')).toBe('ai-interviewer-memory-my-provider');
  });
});
