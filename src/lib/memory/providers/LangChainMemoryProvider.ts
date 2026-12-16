// LangChain-based adapter for long-term memory retrieval and persistence.

import type { Document } from '@langchain/core/documents';
import type { Logger } from '../../logger/Logger';
import type { EmbeddingProvider } from '../contracts/EmbeddingProvider';
import {
  type MemoryProvider,
  MemorySearchDegradedError,
  type MemorySearchTimingReporter,
} from '../contracts/MemoryProvider';
import type { MemoryChunk, MemoryWriteRequest } from '../types';
import {
  type LangChainDocumentLike,
  type LangChainVectorFilter,
  buildKnowledgeBaseVectorFilter,
  filterDocumentsByKnowledgeBase,
  mapDocumentsToChunks,
  normalizeKnowledgeBaseIds,
} from './langchain/memoryDocumentMapping';
import { createMemoryWriteDocuments } from './langchain/memoryWriteDocuments';

export type {
  LangChainDocumentLike,
  LangChainVectorFilter,
} from './langchain/memoryDocumentMapping';

/** 中文：封装 LangChain Retriever 的最小兼容接口。 */
export type LangChainRetriever = {
  /** 中文：新版 LangChain 检索入口。 */
  invoke?: (
    /** 中文：交给 Retriever 的用户查询文本。 */
    query: string
  ) => Promise<LangChainDocumentLike[]>;
  /** 中文：旧版 LangChain 检索入口。 */
  getRelevantDocuments?: (
    /** 中文：交给 Retriever 的用户查询文本。 */
    query: string
  ) => Promise<LangChainDocumentLike[]>;
};

/** 中文：封装相似度检索与文档写入的 LangChain 向量接口。 */
export type LangChainVectorStore = {
  /** 中文：使用文本查询向量库。 */
  similaritySearch: (
    /** 中文：待向量化的检索问题。 */
    query: string,
    /** 中文：候选结果数量上限。 */
    k: number,
    /** 中文：可选的知识库元数据过滤条件。 */
    filter?: LangChainVectorFilter
  ) => Promise<LangChainDocumentLike[]>;
  /** 中文：向量存储提供的请求级计时检索入口。 */
  similaritySearchWithTiming?: (
    /** 中文：待向量化的检索问题。 */
    query: string,
    /** 中文：候选结果数量上限。 */
    k: number,
    /** 中文：可选的知识库元数据过滤条件。 */
    filter: LangChainVectorFilter | undefined,
    /** 中文：当前检索请求的阶段计时出口。 */
    onTiming: MemorySearchTimingReporter
  ) => Promise<LangChainDocumentLike[]>;
  /** 中文：复用调用方 Embedding 的查询入口。 */
  similaritySearchByVector?: (
    /** 中文：已经生成的查询向量。 */
    queryVector: number[],
    /** 中文：候选结果数量上限。 */
    k: number,
    /** 中文：可选的知识库元数据过滤条件。 */
    filter?: LangChainVectorFilter
  ) => Promise<LangChainDocumentLike[]>;
  /** 中文：复用调用方 Embedding 并提供请求级阶段计时的检索入口。 */
  similaritySearchByVectorWithTiming?: (
    /** 中文：已经生成的查询向量。 */
    queryVector: number[],
    /** 中文：候选结果数量上限。 */
    k: number,
    /** 中文：可选的知识库元数据过滤条件。 */
    filter: LangChainVectorFilter | undefined,
    /** 中文：当前检索请求的阶段计时出口。 */
    onTiming: MemorySearchTimingReporter
  ) => Promise<LangChainDocumentLike[]>;
  /** 中文：批量写入已组装的 LangChain 文档。 */
  addDocuments: (
    /** 中文：带稳定 ID、正文及来源元数据的待写入文档。 */
    documents: Document[]
  ) => Promise<void>;
};

/** 中文：构造长期记忆 Provider 的依赖，不拥有外部连接生命周期。 */
export type LangChainMemoryProviderConfig = {
  /** 中文：结构化记录 Provider 失败的日志接口。 */
  logger?: Logger;
  /** 中文：可选检索器；未配置时使用向量存储。 */
  retriever?: LangChainRetriever;
  /** 中文：可选向量存储写入及查询接口。 */
  vectorStore?: LangChainVectorStore;
  /** 中文：可选复用的向量化能力。 */
  embeddingProvider?: EmbeddingProvider;
};

/**
 * MemoryProvider implementation that wraps LangChain retrievers/vector stores.
 */
export class LangChainMemoryProvider implements MemoryProvider {
  private readonly logger: Logger;
  private readonly retriever?: LangChainRetriever;
  private readonly vectorStore?: LangChainVectorStore;
  private readonly embeddingProvider?: EmbeddingProvider;

  constructor(
    /** 中文：检索、写入及日志能力的显式组合依赖。 */
    config: LangChainMemoryProviderConfig = {}
  ) {
    this.logger = config.logger ?? createFallbackLogger();
    this.retriever = config.retriever;
    this.vectorStore = config.vectorStore;
    this.embeddingProvider = config.embeddingProvider;
  }

  /**
   * Searches long-term memory using LangChain retrievers or vector stores.
   */
  async search(input: {
    /** 中文：用户提出的语义检索问题。 */
    question: string;
    /** 中文：最多允许返回的相关记忆数量。 */
    topK: number;
    /** 中文：启用的知识库范围；缺省表示不限制。 */
    knowledgeBaseIds?: string[];
    /** 中文：可选请求级计时出口，不向日志传递原始问题。 */
    onTiming?: MemorySearchTimingReporter;
  }): Promise<MemoryChunk[]> {
    const trimmedQuestion = input.question.trim();
    const knowledgeBaseIds =
      input.knowledgeBaseIds === undefined
        ? undefined
        : normalizeKnowledgeBaseIds(input.knowledgeBaseIds);

    // 中文：显式无可用库时，在 Embedding、Retriever 和向量 IO 前返回。
    if (
      trimmedQuestion.length === 0 ||
      input.topK <= 0 ||
      knowledgeBaseIds?.length === 0
    ) {
      return [];
    }

    try {
      const documents = await this.loadDocuments(
        trimmedQuestion,
        input.topK,
        knowledgeBaseIds,
        input.onTiming
      );
      return measureMemorySearchStage(
        input.onTiming,
        'result_mapping',
        async () => {
          const filtered = filterDocumentsByKnowledgeBase(
            documents,
            knowledgeBaseIds
          );
          const limited = filtered.slice(0, input.topK);
          return mapDocumentsToChunks(limited);
        }
      );
    } catch (error) {
      if (error instanceof MemorySearchDegradedError) {
        throw error;
      }
      this.logger.debug('memory_search_degraded', {
        module: 'memory',
        operation: 'search',
        degraded: true,
      });
      return [];
    }
  }

  /**
   * Writes a memory entry into the LangChain vector store.
   */
  async write(
    /** 中文：调用方已完成分块和来源标注的记忆写入请求。 */
    input: MemoryWriteRequest
  ): Promise<void> {
    try {
      if (!this.vectorStore) {
        throw new Error('memory_write_unavailable');
      }
      if (input.entries.length === 0) {
        throw new Error('memory_write_empty');
      }
      const documents = createMemoryWriteDocuments(input.entries);
      await this.vectorStore.addDocuments(documents);
    } catch (error) {
      this.logger.warn('memory_write_failed', {
        module: 'memory',
        operation: 'write',
        reason: 'provider_error',
      });
      throw error;
    }
  }

  private async loadDocuments(
    /** 中文：已经去除首尾空白的查询文本。 */
    question: string,
    /** 中文：最多读取的向量候选数量。 */
    topK: number,
    /** 中文：调用方启用的知识库范围；缺省表示不限制。 */
    knowledgeBaseIds?: string[],
    /** 中文：可选请求级计时出口。 */
    onTiming?: MemorySearchTimingReporter
  ): Promise<LangChainDocumentLike[]> {
    const vectorFilter = buildKnowledgeBaseVectorFilter(knowledgeBaseIds);
    const vectorStore = this.vectorStore;
    const embeddingProvider = this.embeddingProvider;
    const similaritySearchByVector = vectorStore?.similaritySearchByVector;
    if (vectorStore && similaritySearchByVector && embeddingProvider) {
      let vector: number[];
      try {
        vector = await measureMemorySearchStage(
          onTiming,
          'query_embedding',
          () => embeddingProvider.embed(question)
        );
      } catch (error) {
        throw new MemorySearchDegradedError(readErrorReason(error));
      }
      if (vector.length === 0) {
        throw new MemorySearchDegradedError('embedding_empty');
      }
      const documents = await measureMemorySearchStage(
        onTiming,
        'vector_store_request',
        () => {
          if (onTiming && vectorStore.similaritySearchByVectorWithTiming) {
            return vectorStore.similaritySearchByVectorWithTiming(
              vector,
              topK,
              vectorFilter,
              onTiming
            );
          }
          return similaritySearchByVector(vector, topK, vectorFilter);
        }
      );
      return Array.isArray(documents) ? documents : [];
    }

    const retriever = this.retriever;
    const invoke = retriever?.invoke;
    if (invoke) {
      const documents = await measureMemorySearchStage(
        onTiming,
        'retriever_search',
        () => invoke(question)
      );
      return Array.isArray(documents) ? documents : [];
    }

    const getRelevantDocuments = retriever?.getRelevantDocuments;
    if (getRelevantDocuments) {
      const documents = await measureMemorySearchStage(
        onTiming,
        'retriever_search',
        () => getRelevantDocuments(question)
      );
      return Array.isArray(documents) ? documents : [];
    }

    if (vectorStore) {
      const documents = await measureMemorySearchStage(
        onTiming,
        'vector_store_request',
        () => {
          if (onTiming && vectorStore.similaritySearchWithTiming) {
            return vectorStore.similaritySearchWithTiming(
              question,
              topK,
              vectorFilter,
              onTiming
            );
          }
          return vectorStore.similaritySearch(question, topK, vectorFilter);
        }
      );
      return Array.isArray(documents) ? documents : [];
    }

    return [];
  }
}

const readErrorReason = (error: unknown): string => {
  if (error instanceof Error && error.message.length > 0) {
    return error.message;
  }
  return 'unknown';
};

const measureMemorySearchStage = async <T>(
  /** 中文：由调用方传入的请求级计时出口。 */
  onTiming: MemorySearchTimingReporter | undefined,
  /** 中文：本阶段的固定名称。 */
  stage: Parameters<MemorySearchTimingReporter>[0]['stage'],
  /** 中文：阶段实际执行的异步操作。 */
  operation: () => Promise<T>
): Promise<T> => {
  const startedAt = performance.now();
  try {
    return await operation();
  } finally {
    if (onTiming) {
      try {
        onTiming({ stage, durationMs: performance.now() - startedAt });
      } catch {
        // 中文：诊断出口故障不得改变检索结果或降级路径。
      }
    }
  }
};

const createFallbackLogger = (): Logger => ({
  debug: () => undefined,
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined,
});
