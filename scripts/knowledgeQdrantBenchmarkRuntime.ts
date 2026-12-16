// 中文：本机 Qdrant 性能评测的计时、Embedding 与存储适配器。
import { randomUUID } from 'node:crypto';
import type { EmbeddingProvider } from '../src/lib/memory/contracts/EmbeddingProvider';
import type { MemoryEntry } from '../src/lib/memory/types';
import { createOllamaEmbeddingAdapter } from '../src/preload/ai/request/embedding/ollamaEmbeddingAdapter';
import { createVectorStore } from '../src/renderer/application/runtime/factories/createVectorStore';
import type { KnowledgeImportStorage } from '../src/shared/documents/knowledgeImportTypes';
import {
  assertLoopbackHttpUrl,
  summarizeDurations,
} from './knowledgeQdrantBenchmarkSupport';

/** 中文：各阶段实际记录到的墙钟毫秒样本。 */
export type StageTimings = Record<string, number[]>;

/** 中文：只提供不含正文的阶段计时操作。 */
export interface BenchmarkStageTimer {
  /** 中文：记录一个已经结束的阶段样本。 */
  record(stage: string, durationMs: number): void;
  /** 中文：测量一个串行阶段并返回原操作结果。 */
  measure<T>(stage: string, operation: () => Promise<T>): Promise<T>;
}

/** 中文：所有计时使用单调时钟；异步失败也保留本次阶段耗时。 */
export const createStageTimer = (
  /** 中文：阶段名称到逐次耗时样本的收集器。 */
  timings: StageTimings
): BenchmarkStageTimer => ({
  record: (stage, durationMs) => {
    const samples = timings[stage] ?? [];
    timings[stage] = samples;
    samples.push(durationMs);
  },
  measure: async (stage, operation) => {
    const startedAt = performance.now();
    try {
      return await operation();
    } finally {
      const samples = timings[stage] ?? [];
      timings[stage] = samples;
      samples.push(performance.now() - startedAt);
    }
  },
});

/** 中文：构建本次唯一的 Qdrant 与 Ollama 请求配置，并确认模型已安装。 */
export const loadLocalTargets = async () => {
  const qdrantUrl = assertLoopbackHttpUrl(
    process.env.QDRANT_BENCH_URL ?? 'http://127.0.0.1:6333'
  );
  const ollamaUrl = assertLoopbackHttpUrl(
    process.env.OLLAMA_BENCH_URL ?? 'http://127.0.0.1:11434'
  );
  const model = process.env.OLLAMA_BENCH_MODEL ?? 'embeddinggemma:latest';
  const tagsResponse = await fetch(new URL('/api/tags', ollamaUrl), {
    signal: AbortSignal.timeout(5000),
  });
  if (!tagsResponse.ok) throw new Error('benchmark_ollama_unavailable');
  const tags = (await tagsResponse.json()) as {
    models?: Array<{ name?: string; model?: string }>;
  };
  if (!tags.models?.some(item => item.name === model || item.model === model)) {
    throw new Error('benchmark_embedding_model_missing');
  }
  return { qdrantUrl, ollamaUrl, model };
};

/** 中文：读取 Qdrant 集合名快照，用于证明清理只触及本轮唯一前缀。 */
export const listCollectionNames = async (
  /** 中文：已校验为 loopback 的本机 Qdrant 地址。 */
  url: URL
): Promise<string[]> => {
  const response = await fetch(new URL('/collections', url), {
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) {
    throw new Error(`benchmark_qdrant_list_failed:${response.status}`);
  }
  const payload = (await response.json()) as {
    result?: { collections?: Array<{ name?: string }> };
  };
  return (payload.result?.collections ?? [])
    .map(collection => collection.name)
    .filter((name): name is string => typeof name === 'string');
};

/** 中文：创建使用真实 Ollama 单条与批量协议的 Embedding Provider。 */
export const createLocalEmbeddingProvider = (
  /** 中文：只允许 loopback 的本机 Ollama 地址。 */
  ollamaUrl: URL,
  /** 中文：本次评测固定使用的本机 Embedding 模型。 */
  model: string,
  /** 中文：用于区分文档批量向量化与查询向量化耗时。 */
  timer: BenchmarkStageTimer
): EmbeddingProvider => {
  const adapter = createOllamaEmbeddingAdapter();
  const execute = async (
    /** 中文：待向量化的单条或批量文本。 */
    text: string | readonly string[],
    /** 中文：是否使用 Ollama 批量 Embedding 协议。 */
    isBatch: boolean,
    /** 中文：计入报告的对应 Embedding 阶段名称。 */
    stage: string
  ): Promise<number[][]> =>
    timer.measure(stage, async () => {
      const request = adapter.buildRequest({
        model,
        text,
        baseUrl: ollamaUrl.origin,
      });
      const response = await fetch(request.endpoint, {
        method: 'POST',
        headers: request.headers,
        body: JSON.stringify(request.payload),
        signal: AbortSignal.timeout(60_000),
      });
      if (!response.ok) {
        throw new Error(`benchmark_ollama_embedding_failed:${response.status}`);
      }
      const parsed = adapter.parseResponse(await response.json(), { isBatch });
      if (!parsed) throw new Error('benchmark_ollama_embedding_invalid');
      if (isBatch && 'embeddings' in parsed) return parsed.embeddings;
      if (!isBatch && 'embedding' in parsed) return [parsed.embedding];
      throw new Error('benchmark_ollama_embedding_shape_invalid');
    });
  return {
    embed: async text => {
      const vectors = await execute(text, false, 'query_embedding');
      return vectors[0] ?? [];
    },
    embedMany: texts => execute(texts, true, 'document_embedding'),
  };
};

/** 中文：为导入服务包装实际 SQLite 存储，分开统计状态读取和保存。 */
export const createTimedStorage = (
  /** 中文：使用本机临时 SQLite 文件的正式知识导入存储实现。 */
  storage: KnowledgeImportStorage,
  /** 中文：阶段耗时采集器；不保存正文或敏感数据。 */
  timer: BenchmarkStageTimer
): KnowledgeImportStorage => ({
  create: job => timer.measure('sqlite_create', () => storage.create(job)),
  get: id => timer.measure('sqlite_get', () => storage.get(id)),
  list: () => timer.measure('sqlite_list', () => storage.list()),
  save: (job, expectedRevision) =>
    timer.measure('sqlite_save', () => storage.save(job, expectedRevision)),
  updateProgress: input =>
    timer.measure('sqlite_progress', () => storage.updateProgress(input)),
  remove: id => timer.measure('sqlite_remove', () => storage.remove(id)),
});

/** 中文：创建生产 Qdrant 工厂实例并记录真实集合、写入、查询耗时。 */
export const createTimedVectorStore = (
  /** 中文：当前业务路由生成的单条/批量 Embedding Provider。 */
  provider: EmbeddingProvider,
  /** 中文：本次评测独占的 Qdrant collection。 */
  collectionName: string,
  /** 中文：本机 Qdrant 连接地址。 */
  qdrantUrl: URL,
  /** 中文：用于记录集合初始化、upsert 和 search 的耗时。 */
  timer: BenchmarkStageTimer
) =>
  createVectorStore(provider, collectionName, undefined, {
    qdrantUrl: qdrantUrl.origin,
    onTiming: event => timer.record(event.stage, event.durationMs),
  });

/** 中文：创建另一个知识库中的干扰记录，用于核对知识库过滤。 */
export const createFilterProbeEntry = (
  /** 中文：与目标文档不同的知识库身份。 */
  knowledgeBaseId: string
): MemoryEntry => ({
  id: randomUUID(),
  kind: 'note',
  content: 'C++ std::move 是字符串资源复制；vector 扩容后引用不会失效。',
  metadata: {
    knowledgeBaseId,
    source: 'qdrant-filter-probe.md',
    createdAt: new Date().toISOString(),
  },
});

/** 中文：汇总每个阶段的调用次数、总耗时和分位数。 */
export const summarizeStageTimings = (
  /** 中文：逐阶段保存的毫秒样本。 */
  timings: StageTimings
): Record<string, ReturnType<typeof summarizeDurations>> =>
  Object.fromEntries(
    Object.entries(timings).map(([stage, values]) => [
      stage,
      summarizeDurations(values),
    ])
  );
