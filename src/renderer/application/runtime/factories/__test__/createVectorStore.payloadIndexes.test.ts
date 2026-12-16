/** 中文：验证 payload 索引初始化顺序及其对检索可用性的影响。 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { QdrantVectorStore } from '@langchain/qdrant';
import type { EmbeddingProvider } from 'lib/memory/contracts/EmbeddingProvider';
import { createVectorStore } from '../createVectorStore';

const { ensureQdrantPayloadIndexesMock } = vi.hoisted(() => ({
  ensureQdrantPayloadIndexesMock: vi.fn(),
}));

vi.mock('@langchain/qdrant', () => ({
  QdrantVectorStore: {
    fromExistingCollection: vi.fn(),
  },
}));

vi.mock('../ensureQdrantPayloadIndexes', () => ({
  ensureQdrantPayloadIndexes: ensureQdrantPayloadIndexesMock,
}));

beforeEach(() => {
  ensureQdrantPayloadIndexesMock.mockReset();
  ensureQdrantPayloadIndexesMock.mockResolvedValue(undefined);
});

const createEmbeddingProvider = (): EmbeddingProvider => ({
  embed: async () => [0.1, 0.2],
  embedMany: async (texts: string[]) => texts.map(() => [0.1, 0.2]),
});

describe('createVectorStore payload indexes', () => {
  it('reports cold search initialization and Qdrant timings to the requesting turn', async () => {
    const timingEvents: Array<{ stage: string; durationMs: number }> = [];
    vi.spyOn(QdrantVectorStore, 'fromExistingCollection').mockResolvedValue({
      similaritySearchVectorWithScore: vi.fn(async () => [
        [{ pageContent: '检索结果', metadata: {} }, 0.9],
      ]),
      similaritySearch: vi.fn(async () => []),
      addDocuments: vi.fn(),
      ensureCollection: vi.fn(async () => undefined),
    } as never);

    const store = createVectorStore(
      createEmbeddingProvider(),
      'timed-search-collection'
    );
    await store.similaritySearchByVectorWithTiming?.(
      [0.1, 0.2],
      1,
      undefined,
      event => timingEvents.push(event)
    );

    expect(timingEvents.map(event => event.stage)).toEqual([
      'collection_initialization',
      'payload_index_initialization',
      'qdrant_search',
    ]);
    expect(timingEvents.every(event => event.durationMs >= 0)).toBe(true);
  });

  it('keeps Qdrant search available when the request timing reporter throws', async () => {
    vi.spyOn(QdrantVectorStore, 'fromExistingCollection').mockResolvedValue({
      similaritySearchVectorWithScore: vi.fn(async () => [
        [{ pageContent: '检索结果', metadata: {} }, 0.9],
      ]),
      similaritySearch: vi.fn(async () => []),
      addDocuments: vi.fn(),
      ensureCollection: vi.fn(async () => undefined),
    } as never);

    const store = createVectorStore(
      createEmbeddingProvider(),
      'timing-failure-search-collection'
    );
    await expect(
      store.similaritySearchByVectorWithTiming?.(
        [0.1, 0.2],
        1,
        undefined,
        () => {
          throw new Error('diagnostics unavailable');
        }
      )
    ).resolves.toEqual([{ pageContent: '检索结果', metadata: {}, score: 0.9 }]);
  });

  it('ensures payload indexes before writing new vectors', async () => {
    const order: string[] = [];
    const ensureCollection = vi.fn(async () => {
      order.push('collection');
    });
    const addVectors = vi.fn(async () => {
      order.push('upsert');
    });
    ensureQdrantPayloadIndexesMock.mockImplementation(async () => {
      order.push('payload_indexes');
    });
    vi.spyOn(QdrantVectorStore, 'fromExistingCollection').mockResolvedValue({
      similaritySearchVectorWithScore: vi.fn(async () => []),
      similaritySearch: vi.fn(async () => []),
      addDocuments: vi.fn(),
      addVectors,
      ensureCollection,
    } as never);

    const store = createVectorStore(
      createEmbeddingProvider(),
      'indexed-write-collection'
    );
    await store.addDocuments([
      { pageContent: '新资料', metadata: { knowledgeBaseId: 'kb-write' } },
    ]);

    expect(order).toEqual(['collection', 'payload_indexes', 'upsert']);
    expect(ensureQdrantPayloadIndexesMock).toHaveBeenCalledTimes(1);
    expect(ensureQdrantPayloadIndexesMock).toHaveBeenCalledWith(
      expect.any(String),
      'indexed-write-collection'
    );
  });

  it('does not block a search while the payload indexes are being ensured', async () => {
    let resolveIndexes: (() => void) | undefined;
    let indexStarted: (() => void) | undefined;
    const started = new Promise<void>(resolve => {
      indexStarted = resolve;
    });
    const indexesReady = new Promise<void>(resolve => {
      resolveIndexes = resolve;
    });
    ensureQdrantPayloadIndexesMock.mockImplementation(() => {
      indexStarted?.();
      return indexesReady;
    });
    vi.spyOn(QdrantVectorStore, 'fromExistingCollection').mockResolvedValue({
      similaritySearchVectorWithScore: vi.fn(async () => [
        [{ pageContent: '检索结果', metadata: {} }, 0.9],
      ]),
      similaritySearch: vi.fn(async () => []),
      addDocuments: vi.fn(),
      ensureCollection: vi.fn(async () => undefined),
    } as never);

    const store = createVectorStore(
      createEmbeddingProvider(),
      'responsive-search-collection'
    );
    const search = store.similaritySearchByVector?.([0.1, 0.2], 1);

    await started;
    await expect(search).resolves.toEqual([
      { pageContent: '检索结果', metadata: {}, score: 0.9 },
    ]);
    resolveIndexes?.();
  });

  it('keeps search available and logs a warning when index creation fails', async () => {
    const indexFailure = new Error('qdrant_payload_index_failed');
    ensureQdrantPayloadIndexesMock.mockRejectedValue(indexFailure);
    const logger = {
      debug: vi.fn(),
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
    };
    vi.spyOn(QdrantVectorStore, 'fromExistingCollection').mockResolvedValue({
      similaritySearchVectorWithScore: vi.fn(async () => [
        [{ pageContent: '可用的检索结果', metadata: {} }, 0.9],
      ]),
      similaritySearch: vi.fn(async () => []),
      addDocuments: vi.fn(),
      ensureCollection: vi.fn(async () => undefined),
    } as never);

    const store = createVectorStore(
      createEmbeddingProvider(),
      'index-failure-collection',
      logger
    );

    await expect(
      store.similaritySearchByVector?.([0.1, 0.2], 1)
    ).resolves.toEqual([
      { pageContent: '可用的检索结果', metadata: {}, score: 0.9 },
    ]);
    await vi.waitFor(() => {
      expect(logger.warn).toHaveBeenCalledWith(
        'memory_payload_index_unavailable',
        expect.objectContaining({
          operation: 'vectorstore.payload_indexes',
          collectionName: 'index-failure-collection',
        })
      );
    });
  });
});
