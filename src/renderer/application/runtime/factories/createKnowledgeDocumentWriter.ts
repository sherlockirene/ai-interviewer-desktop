// 中文：知识入库复用公共 Embedding 桥接及向量存储，仅适配冻结路由、稳定ID与取消。
import type { EmbeddingProvider } from 'lib/memory/contracts/EmbeddingProvider';
import type { LangChainVectorStore } from 'lib/memory/providers/LangChainMemoryProvider';
import { createMemoryWriteDocuments } from 'lib/memory/providers/langchain/memoryWriteDocuments';
import type {
  KnowledgeDocumentWriteMetrics,
  KnowledgeDocumentWriter,
} from 'renderer/application/domain/documents/KnowledgeDocumentImportService';
import type { KnowledgeImportEmbeddingSnapshot } from 'shared/documents/knowledgeImportTypes';
import type { EmbeddingCapabilityRoute } from 'shared/embedding/capabilityRoute';
import { createEmbeddingProviderFromRoute } from './createEmbeddingProvider';
import {
  type VectorStoreOptions,
  type VectorStoreTimingEvent,
  createVectorStore,
} from './createVectorStore';

/** 中文：调用现有 preload 公共执行，不让知识业务直接请求 Provider。 */
interface KnowledgeEmbeddingBridge {
  /** 中文：兼容原单条接口。 */ generateEmbedding(input: {
    route: EmbeddingCapabilityRoute;
    text: string;
    requestKey: string;
  }): Promise<{ embedding: number[] }>;
  /** 中文：正式写入使用原批量接口，保留公共计费与响应次序。 */ generateEmbeddings(input: {
    route: EmbeddingCapabilityRoute;
    text: readonly string[];
    requestKey: string;
  }): Promise<{ embeddings: number[][] }>;
  /** 中文：按业务请求身份取消原执行。 */ cancelEmbedding(
    requestKey: string
  ): Promise<boolean>;
}
/** 中文：测试只替换模型和向量存储IO，正式实现继续使用统一框架。 */
interface KnowledgeWriterDependencies {
  /** 中文：可注入的原模型API。 */ ai?: KnowledgeEmbeddingBridge;
  /** 中文：统一向量存储工厂。 */ createStore?: (
    provider: EmbeddingProvider,
    collectionName: string,
    options?: VectorStoreOptions
  ) => Pick<LangChainVectorStore, 'addDocuments'>;
}
/** 中文：按持久化快照创建写入器；每次处理一批，不读取后来变化的设置。 */
export const createKnowledgeDocumentWriter = (
  /** 中文：文档版本绑定的模型与集合。 */ snapshot: KnowledgeImportEmbeddingSnapshot,
  /** 中文：用于生产装配或确定性测试的外部IO。 */ dependencies: KnowledgeWriterDependencies = {}
): KnowledgeDocumentWriter => {
  let activeSignal: AbortSignal | undefined;
  let activeKey = '';
  let writing = false;
  let writeMetrics: KnowledgeDocumentWriteMetrics = {};
  const recordTiming = (event: VectorStoreTimingEvent) => {
    const add = (key: keyof KnowledgeDocumentWriteMetrics) => {
      const current = writeMetrics[key];
      if (typeof current === 'number')
        writeMetrics = { ...writeMetrics, [key]: current + event.durationMs };
      else writeMetrics = { ...writeMetrics, [key]: event.durationMs };
    };
    if (event.stage === 'embedding_generation') add('embeddingGenerationMs');
    if (event.stage === 'collection_initialization')
      add('collectionInitializationMs');
    if (event.stage === 'qdrant_upsert') add('qdrantUpsertMs');
  };
  const cancelled = () =>
    new DOMException('Knowledge import cancelled', 'AbortError');
  const call = <T>(
    execute: (ai: KnowledgeEmbeddingBridge) => Promise<T>
  ): Promise<T> =>
    new Promise((resolve, reject) => {
      const ai =
        dependencies.ai ??
        (typeof window !== 'undefined' ? window.App?.ai : undefined);
      if (!ai) {
        reject(new Error('embedding_bridge_unavailable'));
        return;
      }
      const signal = activeSignal;
      if (signal?.aborted) {
        reject(cancelled());
        return;
      }
      const key = activeKey;
      const abort = () => {
        void ai.cancelEmbedding(key).catch(() => undefined);
        reject(cancelled());
      };
      signal?.addEventListener('abort', abort, { once: true });
      execute(ai)
        .then(resolve, reject)
        .finally(() => signal?.removeEventListener('abort', abort));
    });
  const actualEmbedding = createEmbeddingProviderFromRoute({
    route: snapshot.route,
    generateEmbedding: input =>
      call(ai => ai.generateEmbedding({ ...input, requestKey: activeKey })),
    generateEmbeddings: input =>
      call(ai => ai.generateEmbeddings({ ...input, requestKey: activeKey })),
  });
  /** 中文：仅保留可信的执行阶段，不透传凭据或提供方原始错误。 */
  const failure = (
    /** 中文：模型或向量存储阶段。 */ knowledgeStage: 'embedding' | 'storage'
  ) => Object.assign(new Error('knowledge_write_failed'), { knowledgeStage });
  const embedding: EmbeddingProvider = {
    embed: async text => {
      try {
        return await actualEmbedding.embed(text);
      } catch {
        if (activeSignal?.aborted) throw cancelled();
        throw failure('embedding');
      }
    },
    embedMany: async texts => {
      try {
        return await actualEmbedding.embedMany(texts);
      } catch {
        if (activeSignal?.aborted) throw cancelled();
        throw failure('embedding');
      }
    },
  };
  const createStore =
    dependencies.createStore ??
    ((
      provider: EmbeddingProvider,
      collectionName: string,
      options?: VectorStoreOptions
    ) => createVectorStore(provider, collectionName, undefined, options));
  const store = createStore(embedding, snapshot.collectionName, {
    onTiming: recordTiming,
  });
  return {
    writeChunks: async (
      /** 中文：服务按上限组成的稳定分块批次。 */
      entries,
      /** 中文：批次取消信号，会继续传到现有 Embedding 请求桥接。 */
      signal
    ) => {
      if (entries.length === 0) throw new Error('knowledge_batch_empty');
      if (writing) throw new Error('knowledge_writer_already_running');
      if (signal?.aborted) throw cancelled();
      const firstId = entries[0]?.id;
      const lastId = entries.at(-1)?.id;
      if (!firstId || !lastId) throw new Error('knowledge_manifest_invalid');
      writing = true;
      activeSignal = signal;
      activeKey = `knowledge:${firstId}:${lastId}:${crypto.randomUUID()}`;
      writeMetrics = {};
      try {
        try {
          await store.addDocuments(createMemoryWriteDocuments(entries));
        } catch (error) {
          if (signal?.aborted) throw cancelled();
          if (
            (error as { knowledgeStage?: unknown } | null)?.knowledgeStage ===
            'embedding'
          )
            throw error;
          throw failure('storage');
        }
        if (signal?.aborted) throw cancelled();
        return Object.keys(writeMetrics).length
          ? { ...writeMetrics }
          : undefined;
      } finally {
        writing = false;
        activeSignal = undefined;
        activeKey = '';
      }
    },
  };
};
