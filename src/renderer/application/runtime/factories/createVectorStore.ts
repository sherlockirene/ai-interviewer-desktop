// Vector store factory for long-term memory retrieval.
import { QdrantVectorStore } from '@langchain/qdrant';

import type { Logger } from 'lib/logger/Logger';
import type { EmbeddingProvider } from 'lib/memory/contracts/EmbeddingProvider';
import { MemorySearchDegradedError } from 'lib/memory/contracts/MemoryProvider';
import type {
  MemorySearchTimingEvent,
  MemorySearchTimingReporter,
} from 'lib/memory/contracts/MemoryProvider';
import type {
  LangChainDocumentLike,
  LangChainVectorFilter,
  LangChainVectorStore,
} from 'lib/memory/providers/LangChainMemoryProvider';
import { EmbeddingProviderEmbeddings } from 'lib/memory/providers/langchain/EmbeddingProviderEmbeddings';
import {
  type MemorySearchRelevancePolicy,
  evaluateMemorySearchRelevance,
} from 'lib/memory/search/MemorySearchRelevancePolicy';
import { ensureQdrantPayloadIndexes } from './ensureQdrantPayloadIndexes';

const DEFAULT_QDRANT_URL = 'http://localhost:6333';

const sanitizeSegment = (input: string): string =>
  input
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 50);

const slugify = (input: string): string =>
  input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60);

const mapSearchTimingStage = (
  /** 中文：向量存储内部阶段名称。 */
  stage: VectorStoreTimingStage
): MemorySearchTimingEvent['stage'] | undefined => {
  switch (stage) {
    case 'embedding_generation':
      return 'query_embedding';
    case 'collection_initialization':
    case 'payload_index_initialization':
    case 'qdrant_search':
      return stage;
    case 'qdrant_upsert':
      return undefined;
  }
};

/** 中文：Qdrant 适配器内部可单独观测的 IO 阶段。 */
export type VectorStoreTimingStage =
  | 'embedding_generation'
  | 'collection_initialization'
  | 'payload_index_initialization'
  | 'qdrant_upsert'
  | 'qdrant_search';

/** 中文：Qdrant 阶段的无正文耗时事件，不包含查询文本或凭据。 */
export interface VectorStoreTimingEvent {
  /** 中文：本次观察到的 Qdrant 阶段。 */
  stage: VectorStoreTimingStage;
  /** 中文：阶段墙钟耗时，单位为毫秒。 */
  durationMs: number;
}

/** 中文：向量存储可选的运行配置，默认继续读取应用 Qdrant 地址。 */
export interface VectorStoreOptions {
  /** 中文：隔离评测或验收注入的 Qdrant 地址；不得覆盖持久化集合身份。 */
  qdrantUrl?: string;
  /** 中文：可选的无正文阶段计时回调；生产默认不采集也不记录。 */
  onTiming?: (event: VectorStoreTimingEvent) => void;
  /** 中文：可选的余弦相似度过滤门槛，未配置时保留全部候选。 */
  searchRelevancePolicy?: MemorySearchRelevancePolicy;
}

/** 中文：开发诊断中可安全识别候选分块的排名信息，不含正文。 */
interface VectorSearchCandidateDiagnostic {
  /** 中文：Qdrant 返回的候选顺序，从 1 开始。 */
  rank: number;
  /** 中文：Qdrant 返回的相似度分数，按原值记录以便实测判断。 */
  score: number;
}

/** 中文：从向量结果中提取不含正文的候选诊断字段。 */
const toVectorSearchCandidateDiagnostics = (
  /** 中文：Qdrant 按相似度排序返回的文档与分数。 */
  results: Array<[LangChainDocumentLike, number]>
): VectorSearchCandidateDiagnostic[] =>
  results.map(([, score], index) => ({ rank: index + 1, score }));

export const resolveCollectionName = (
  providerId: string,
  model?: string
): string => {
  const base = 'ai-interviewer-memory';
  const safeProvider = sanitizeSegment(providerId);
  if (!model?.trim()) return `${base}-${safeProvider}`;
  const slug = slugify(model.trim());
  return `${base}-${safeProvider}-${slug}`;
};

/**
 * Creates a lazily initialized Qdrant-backed LangChain vector store.
 */
export const createVectorStore = (
  embeddingProvider: EmbeddingProvider,
  collectionName: string,
  logger?: Logger,
  /** 中文：可替换的 Qdrant 连接参数；未提供时保留应用默认配置。 */
  options: VectorStoreOptions = {}
): LangChainVectorStore => {
  const url = options.qdrantUrl?.trim() || resolveQdrantUrl();
  const embeddings = new EmbeddingProviderEmbeddings(embeddingProvider);
  const safeLogger = logger ?? createFallbackLogger();
  const reportSearchCandidates = (
    /** 中文：本次 Qdrant 返回的有序候选文档和相似度。 */
    results: Array<[LangChainDocumentLike, number]>,
    /** 中文：本次检索向 Qdrant 请求的最大候选数。 */
    requestedTopK: number
  ): void => {
    try {
      safeLogger.debug('memory.search.candidates', {
        module: 'memory',
        operation: 'vectorstore.search_candidates',
        collectionName,
        requestedTopK,
        candidateCount: results.length,
        candidates: toVectorSearchCandidateDiagnostics(results),
      });
    } catch {
      // 中文：候选诊断不能改变正式检索结果或阻断面试提问。
    }
  };
  const selectSearchDocuments = (
    /** 中文：Qdrant 按相似度降序返回的候选及分数。 */
    results: Array<[LangChainDocumentLike, number]>,
    /** 中文：业务层原本允许进入上下文的候选数量。 */
    requestedTopK: number
  ): LangChainDocumentLike[] => {
    reportSearchCandidates(results, requestedTopK);
    if (!options.searchRelevancePolicy) {
      return results.map(([document, score]) => ({ ...document, score }));
    }

    const evaluation = evaluateMemorySearchRelevance(
      results,
      options.searchRelevancePolicy,
      requestedTopK
    );
    try {
      safeLogger.debug('memory.search.relevance_gate', {
        module: 'memory',
        operation: 'vectorstore.relevance_gate',
        collectionName,
        requestedTopK,
        candidateCount: results.length,
        acceptedCount: evaluation.candidates.length,
        minimumScore: options.searchRelevancePolicy.minimumScore,
        ...(evaluation.rejectionReason
          ? { rejectionReason: evaluation.rejectionReason }
          : {}),
        ...(evaluation.topScore === undefined
          ? {}
          : { topScore: evaluation.topScore }),
      });
    } catch {
      // 中文：相关度诊断出口故障不能阻断面试问题处理。
    }
    return evaluation.candidates.map(([document, score]) => ({ ...document, score }));
  };
  let storePromise: Promise<QdrantVectorStore> | null = null;
  let payloadIndexPromise: Promise<void> | null = null;
  const measure = async <T>(
    /** 中文：本次 Qdrant IO 所属阶段。 */
    stage: VectorStoreTimingStage,
    /** 中文：需要记录墙钟耗时的单项 Qdrant 操作。 */
    operation: () => Promise<T>,
    /** 中文：当前检索请求的回调；写入阶段继续使用运行时级回调。 */
    searchTiming?: MemorySearchTimingReporter
  ): Promise<T> => {
    if (!options.onTiming && !searchTiming) return operation();
    const startedAt = performance.now();
    try {
      return await operation();
    } finally {
      const durationMs = performance.now() - startedAt;
      try {
        options.onTiming?.({ stage, durationMs });
      } catch {
        // 中文：诊断出口故障不得改变向量存储操作结果。
      }
      const searchStage = mapSearchTimingStage(stage);
      if (searchTiming && searchStage) {
        try {
          searchTiming({ stage: searchStage, durationMs });
        } catch {
          // 中文：请求级诊断出口故障不得让检索降级。
        }
      }
    }
  };

  const ensureStore = async (
    /** 中文：来自本次实际请求的已校验维度，禁止另发测试 Embedding。 */
    dimensions: number,
    /** 中文：写入前等待索引就绪，确保新向量参与过滤感知的 HNSW 构建。 */
    waitForPayloadIndexes = false,
    /** 中文：检索请求级回调，用于记录冷启动及索引初始化耗时。 */
    searchTiming?: MemorySearchTimingReporter
  ): Promise<QdrantVectorStore> => {
    if (!storePromise) {
      storePromise = measure(
        'collection_initialization',
        async () => {
          const store = await QdrantVectorStore.fromExistingCollection(
            embeddings,
            {
              url,
              collectionName,
              collectionConfig: {
                vectors: { size: dimensions, distance: 'Cosine' },
              },
            }
          );
          await store.ensureCollection();
          return store;
        },
        searchTiming
      );
    }
    let store: QdrantVectorStore;
    try {
      store = await storePromise;
    } catch (error) {
      storePromise = null;
      throw error;
    }
    if (!payloadIndexPromise) {
      payloadIndexPromise = measure(
        'payload_index_initialization',
        () => ensureQdrantPayloadIndexes(url, collectionName),
        searchTiming
      ).catch(error => {
        safeLogger.warn('memory_payload_index_unavailable', {
          module: 'memory',
          operation: 'vectorstore.payload_indexes',
          collectionName,
          reason: extractReason(error),
        });
      });
    }
    if (waitForPayloadIndexes) {
      await payloadIndexPromise;
    }
    return store;
  };

  const similaritySearch = async (
    /** 中文：待向量化的语义检索文本。 */
    query: string,
    /** 中文：最多返回的候选数量。 */
    k: number,
    /** 中文：可选的 Qdrant payload 过滤表达式。 */
    filter?: LangChainVectorFilter,
    /** 中文：请求级诊断出口，仅由显式计时入口提供。 */
    searchTiming?: MemorySearchTimingReporter
  ): Promise<LangChainDocumentLike[]> => {
    try {
      const vector = await measure(
        'embedding_generation',
        () => embeddings.embedQuery(query),
        searchTiming
      );
      validateVectors([vector], 1);
      const store = await ensureStore(vector.length, false, searchTiming);
      const results = await measure(
        'qdrant_search',
        () => store.similaritySearchVectorWithScore(vector, k, filter),
        searchTiming
      );
      return selectSearchDocuments(results, k);
    } catch (error) {
      safeLogger.debug('memory_search_degraded', {
        module: 'memory',
        operation: 'vectorstore.search',
        degraded: true,
        reason: extractReason(error),
      });
      throw new MemorySearchDegradedError('vector_store_unavailable');
    }
  };

  const similaritySearchByVector = async (
    /** 中文：已经生成的查询向量。 */
    queryVector: number[],
    /** 中文：最多返回的候选数量。 */
    k: number,
    /** 中文：可选的 Qdrant payload 过滤表达式。 */
    filter?: LangChainVectorFilter,
    /** 中文：请求级诊断出口，仅由显式计时入口提供。 */
    searchTiming?: MemorySearchTimingReporter
  ): Promise<LangChainDocumentLike[]> => {
    try {
      validateVectors([queryVector], 1);
      const store = await ensureStore(queryVector.length, false, searchTiming);
      const results = await measure(
        'qdrant_search',
        () => store.similaritySearchVectorWithScore(queryVector, k, filter),
        searchTiming
      );
      return selectSearchDocuments(results, k);
    } catch (error) {
      safeLogger.debug('memory_search_degraded', {
        module: 'memory',
        operation: 'vectorstore.search_by_vector',
        degraded: true,
        reason: extractReason(error),
      });
      throw new MemorySearchDegradedError('vector_store_unavailable');
    }
  };

  const addDocuments: LangChainVectorStore['addDocuments'] =
    async documents => {
      try {
        if (documents.length === 0) {
          throw new Error('memory_write_empty');
        }
        // 中文：先生成并校验实际向量，再让 SDK 建库与 wait:true upsert；
        // addDocuments 会把空向量视为成功且建库时可能额外调用 test Embedding。
        const vectors = await measure('embedding_generation', () =>
          embeddings.embedDocuments(
            documents.map(document => document.pageContent)
          )
        );
        const dimensions = validateVectors(vectors, documents.length);
        const store = await ensureStore(dimensions, true);
        await measure('qdrant_upsert', () =>
          store.addVectors(vectors, documents)
        );
      } catch (error) {
        safeLogger.warn('memory_write_failed', {
          module: 'memory',
          operation: 'vectorstore.write',
          reason: extractReason(error),
        });
        throw error;
      }
    };

  return {
    similaritySearch: (query, k, filter) => similaritySearch(query, k, filter),
    similaritySearchWithTiming: (query, k, filter, searchTiming) =>
      similaritySearch(query, k, filter, searchTiming),
    similaritySearchByVector: (queryVector, k, filter) =>
      similaritySearchByVector(queryVector, k, filter),
    similaritySearchByVectorWithTiming: (
      queryVector,
      k,
      filter,
      searchTiming
    ) => similaritySearchByVector(queryVector, k, filter, searchTiming),
    addDocuments,
  };
};

/** 中文：写入确认要求条目数量相同、非空有限向量且批内维度一致。 */
const validateVectors = (
  /** 中文：Provider 的实际向量结果，不补空、不截断、不移除非法元素。 */
  vectors: number[][],
  /** 中文：原始非空请求所要求的向量数量。 */
  expectedCount: number
): number => {
  if (!Array.isArray(vectors) || vectors.length !== expectedCount) {
    throw new Error('memory_embedding_count_mismatch');
  }
  const dimensions = vectors[0]?.length ?? 0;
  if (dimensions === 0) {
    throw new Error('memory_embedding_empty');
  }
  for (const vector of vectors) {
    if (
      !Array.isArray(vector) ||
      vector.length !== dimensions ||
      !vector.every(
        value => typeof value === 'number' && Number.isFinite(value)
      )
    ) {
      throw new Error('memory_embedding_invalid');
    }
  }
  return dimensions;
};

/**
 * Resolves the configured Qdrant base URL for health checks.
 */
export const resolveQdrantUrl = (): string =>
  readEnv('VITE_QDRANT_URL', 'QDRANT_URL') ?? DEFAULT_QDRANT_URL;

const readEnv = (primary: string, fallback: string): string | null => {
  const primaryValue = import.meta.env[primary];
  const env = (globalThis as { process?: { env?: Record<string, string> } })
    .process?.env;
  const value = primaryValue ?? env?.[fallback];
  if (!value) {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
};

const createFallbackLogger = (): Logger => ({
  debug: () => undefined,
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined,
});

const extractReason = (error: unknown): string => {
  if (error instanceof Error && error.message.length > 0) {
    return error.message;
  }
  return 'unknown';
};
