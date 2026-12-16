// 使用真实 LangChain Qdrant SDK 验证写入，只替换外部 Qdrant IO。
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Document } from '@langchain/core/documents';
import type { EmbeddingProvider } from 'lib/memory/contracts/EmbeddingProvider';
import { createVectorStore } from '../createVectorStore';

const qdrant = vi.hoisted(() => ({
  getCollections: vi.fn(),
  createCollection: vi.fn(),
  upsert: vi.fn(),
}));

vi.mock('@langchain/qdrant', async importOriginal => {
  const actual = await importOriginal<typeof import('@langchain/qdrant')>();
  return {
    ...actual,
    /** 中文：沿用真实 SDK 方法，仅注入替身 client，避免构造器联网检查版本。 */
    QdrantVectorStore: class extends actual.QdrantVectorStore {
      constructor(
        ...[embeddings, args]: ConstructorParameters<
          typeof actual.QdrantVectorStore
        >
      ) {
        super(embeddings, {
          ...args,
          client: qdrant as unknown as typeof args.client,
        });
      }
    },
  };
});

vi.mock('../ensureQdrantPayloadIndexes', () => ({
  ensureQdrantPayloadIndexes: vi.fn(async () => undefined),
}));

/** 中文：持久化清单分配后不得随重试变化的向量 UUID。 */
const POINT_IDS = [
  'ae1c56f8-5d83-4601-88ae-0928d982e816',
  '74f0e90e-227c-4926-a275-62d022f91ca3',
];
const COLLECTION = 'test-document-import';

/** 中文：两个非空块用于校验批量数量与维度，不使用模型或网络。 */
const createDocuments = () => POINT_IDS.map((id, index) => new Document({
  id,
  pageContent: `第 ${index + 1} 段正文`,
  metadata: { knowledgeBaseId: 'kb-document', id },
}));

const createProvider = () => ({
  embed: vi.fn(async () => [0.1, 0.2]),
  embedMany: vi.fn(async (_texts: string[]) => [[0.1, 0.2], [0.3, 0.4]]),
} satisfies EmbeddingProvider);

beforeEach(() => {
  vi.resetAllMocks();
  qdrant.getCollections.mockResolvedValue({
    collections: [{ name: COLLECTION }],
  });
  qdrant.createCollection.mockResolvedValue(true);
  qdrant.upsert.mockResolvedValue({ status: 'completed' });
});

describe('createVectorStore confirmed writes', () => {
  it('rejects an empty document batch before embedding or Qdrant IO', async () => {
    const provider = createProvider();
    const store = createVectorStore(provider, COLLECTION);

    await expect(store.addDocuments([])).rejects.toThrow();
    expect(provider.embedMany).not.toHaveBeenCalled();
    expect(qdrant.getCollections).not.toHaveBeenCalled();
    expect(qdrant.upsert).not.toHaveBeenCalled();
  });

  it('propagates a Qdrant upsert failure instead of confirming success', async () => {
    const provider = createProvider();
    qdrant.upsert.mockRejectedValue(new Error('qdrant offline'));
    const store = createVectorStore(provider, COLLECTION);

    await expect(store.addDocuments(createDocuments()))
      .rejects.toThrow('qdrant offline');
  });

  it('propagates an embedding failure before writing any points', async () => {
    const provider = createProvider();
    provider.embedMany.mockRejectedValue(new Error('embedding failed'));
    const store = createVectorStore(provider, COLLECTION);

    await expect(store.addDocuments(createDocuments()))
      .rejects.toThrow('embedding failed');
    expect(qdrant.upsert).not.toHaveBeenCalled();
  });

  it.each([
    { name: 'zero results', vectors: [] },
    { name: 'missing result', vectors: [[0.1, 0.2]] },
    { name: 'extra result', vectors: [[1, 2], [3, 4], [5, 6]] },
    { name: 'empty vector', vectors: [[], []] },
    { name: 'NaN value', vectors: [[Number.NaN, 2], [3, 4]] },
    { name: 'infinite value', vectors: [[1, 2], [3, Infinity]] },
    { name: 'different dimensions', vectors: [[1, 2], [3]] },
  ])('rejects $name before upsert', async ({ vectors }) => {
    const provider = createProvider();
    provider.embedMany.mockResolvedValue(vectors);
    const store = createVectorStore(provider, COLLECTION);

    await expect(store.addDocuments(createDocuments())).rejects.toThrow();
    expect(qdrant.upsert).not.toHaveBeenCalled();
  });

  it('creates a collection from actual vectors without a test embedding', async () => {
    const provider = createProvider();
    qdrant.getCollections.mockResolvedValue({ collections: [] });
    const store = createVectorStore(provider, COLLECTION);

    await store.addDocuments(createDocuments());

    expect(provider.embed).not.toHaveBeenCalled();
    expect(provider.embedMany).toHaveBeenCalledExactlyOnceWith([
      '第 1 段正文', '第 2 段正文',
    ]);
    expect(qdrant.createCollection).toHaveBeenCalledWith(
      COLLECTION,
      expect.objectContaining({
        vectors: expect.objectContaining({ size: 2 }),
      })
    );
  });

  it('awaits Qdrant completion with stable UUIDs on repeated writes', async () => {
    const provider = createProvider();
    const store = createVectorStore(provider, COLLECTION);
    let confirm: (() => void) | undefined;
    qdrant.upsert.mockImplementationOnce(() => new Promise<void>(resolve => {
      confirm = resolve;
    }));
    let finished = false;
    const pending = store.addDocuments(createDocuments()).then(() => {
      finished = true;
    });

    await vi.waitFor(() => expect(qdrant.upsert).toHaveBeenCalledTimes(1));
    expect(finished).toBe(false);
    confirm?.();
    await pending;
    await store.addDocuments(createDocuments());

    expect(qdrant.upsert).toHaveBeenCalledTimes(2);
    for (const [, request] of qdrant.upsert.mock.calls) {
      expect(request).toMatchObject({
        wait: true,
        points: POINT_IDS.map(id => ({ id })),
      });
    }
  });
});
