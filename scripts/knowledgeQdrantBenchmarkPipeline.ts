import { createHash, randomUUID } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
// 中文：串行测量真实文档解析、分块、Embedding、SQLite、Qdrant 和搜索。
import Database from 'better-sqlite3';
import { extractDocument } from '../src/lib/file/documentExtraction';
import { LangChainMemoryProvider } from '../src/lib/memory/providers/LangChainMemoryProvider';
import { buildKnowledgeBaseVectorFilter } from '../src/lib/memory/providers/langchain/memoryDocumentMapping';
import { createMemoryWriteDocuments } from '../src/lib/memory/providers/langchain/memoryWriteDocuments';
import { createKnowledgeImportStore } from '../src/main/documents/KnowledgeImportStore';
import { KnowledgeDocumentImportService } from '../src/renderer/application/domain/documents/KnowledgeDocumentImportService';
import { createKnowledgeDocumentWriter } from '../src/renderer/application/runtime/factories/createKnowledgeDocumentWriter';
import { createKnowledgeImportChunks } from '../src/shared/documents/knowledgeImportChunks';
import type { KnowledgeImportJob } from '../src/shared/documents/knowledgeImportTypes';
import {
  type StageTimings,
  createFilterProbeEntry,
  createLocalEmbeddingProvider,
  createStageTimer,
  createTimedStorage,
  createTimedVectorStore,
  summarizeStageTimings,
} from './knowledgeQdrantBenchmarkRuntime';
import { runKnowledgeQdrantRetrievalEvaluation } from './knowledgeQdrantRetrievalRun';
import { parseKnowledgeRetrievalManifest } from './knowledgeRetrievalEval';

/** 中文：一份文档从解析到入库并经真实知识库过滤搜索的性能测量。 */
export const runKnowledgeQdrantBenchmark = async (input: {
  /** 中文：已校验为 loopback 的本机 Qdrant 地址。 */
  qdrantUrl: URL;
  /** 中文：已校验为 loopback 的本机 Ollama 地址。 */
  ollamaUrl: URL;
  /** 中文：已安装的本地 Embedding 模型名。 */
  model: string;
  /** 中文：本轮唯一拥有的 Qdrant 集合名。 */
  collectionName: string;
}) => {
  const timings: StageTimings = {};
  let importTimingSamples: StageTimings = {};
  const timer = createStageTimer(timings);
  const pipelineStartedAt = performance.now();
  const corpusPath = resolve(
    process.cwd(),
    '../docs/benchmarks/cpp-rag-candidate/C++面试知识库-含上下文.md'
  );
  const evalManifestPath = resolve(
    process.cwd(),
    '../docs/benchmarks/cpp-rag-candidate/cpp-retrieval-eval.v1.json'
  );
  const fileBytes = await timer.measure('file_read', () =>
    readFile(corpusPath)
  );
  const evalManifest = parseKnowledgeRetrievalManifest(
    JSON.parse(await readFile(evalManifestPath, 'utf8')) as unknown
  );
  const corpusSha256 = createHash('sha256').update(fileBytes).digest('hex');
  if (corpusSha256 !== evalManifest.corpusSha256) {
    throw new Error('benchmark_cpp_corpus_hash_mismatch');
  }
  const document = await timer.measure('document_parse', () =>
    extractDocument({
      name: 'C++面试知识库-含上下文.md',
      mimeType: 'text/markdown',
      bytes: new Uint8Array(fileBytes),
    })
  );
  const knowledgeBaseId = `kb-benchmark-${randomUUID()}`;
  const decoyKnowledgeBaseId = `kb-decoy-${randomUUID()}`;
  const chunks = await timer.measure('chunking', async () =>
    createKnowledgeImportChunks({
      knowledgeBaseId,
      document,
      maxChunkCharacters: 384,
    })
  );
  const sqliteDirectory = await mkdtemp(
    join(tmpdir(), 'knowledge-qdrant-bench-')
  );
  const sqlitePath = join(sqliteDirectory, 'knowledge-import.sqlite');
  const database = new Database(sqlitePath);
  try {
    const storage = createTimedStorage(
      createKnowledgeImportStore({ db: database }),
      timer
    );
    const createdAt = Date.now();
    const job: KnowledgeImportJob = {
      id: randomUUID(),
      knowledgeBaseId,
      targetRevision: 1,
      documentVersion: document.id,
      document,
      embedding: {
        route: {
          domain: 'embedding',
          providerId: 'ollama',
          source: 'byok',
          model: input.model,
          baseUrl: input.ollamaUrl.origin,
          selectionKey: `embedding:ollama:byok:${input.model}`,
          fallbackReason: null,
        },
        collectionName: input.collectionName,
        maxChunkCharacters: 384,
      },
      acceptedPartial: false,
      chunks,
      status: 'awaiting_confirmation',
      revision: 0,
      createdAt,
      updatedAt: createdAt,
    };
    await storage.create(job);

    const embeddingProvider = createLocalEmbeddingProvider(
      input.ollamaUrl,
      input.model,
      timer
    );
    const vectorStore = createTimedVectorStore(
      embeddingProvider,
      input.collectionName,
      input.qdrantUrl,
      timer
    );
    const service = new KnowledgeDocumentImportService({
      storage,
      writerFactory: snapshot =>
        createKnowledgeDocumentWriter(snapshot, {
          ai: {
            generateEmbedding: async ({ text }) => ({
              embedding: await embeddingProvider.embed(text),
            }),
            generateEmbeddings: async ({ text }) => ({
              embeddings: await embeddingProvider.embedMany([...text]),
            }),
            cancelEmbedding: async () => false,
          },
          createStore: () => vectorStore,
        }),
    });
    const indexedJob = await timer.measure('import_indexing_total', () =>
      service.start(job.id)
    );
    if (indexedJob?.status !== 'ready') {
      throw new Error(
        `benchmark_import_not_ready:${indexedJob?.status ?? 'missing'}`
      );
    }
    timer.record('import_end_to_end', performance.now() - pipelineStartedAt);
    importTimingSamples = Object.fromEntries(
      Object.entries(timings).map(([stage, samples]) => [stage, [...samples]])
    );

    const decoy = createMemoryWriteDocuments([
      createFilterProbeEntry(decoyKnowledgeBaseId),
    ]);
    await timer.measure('filter_probe_write_total', () =>
      vectorStore.addDocuments(decoy)
    );
    const probeCase = evalManifest.cases.find(
      item => item.answerability === 'answerable'
    );
    if (!probeCase) throw new Error('benchmark_filter_probe_missing');
    const probeVector = await embeddingProvider.embed(probeCase.query);
    const targetFilter = buildKnowledgeBaseVectorFilter([knowledgeBaseId]);
    const decoyFilter = buildKnowledgeBaseVectorFilter([decoyKnowledgeBaseId]);
    const targetScopeResults = await vectorStore.similaritySearchByVector?.(
      probeVector,
      evalManifest.topK,
      targetFilter
    );
    const decoyScopeResults = await vectorStore.similaritySearchByVector?.(
      probeVector,
      evalManifest.topK,
      decoyFilter
    );
    const qdrantFilterVerification = {
      targetCount: targetScopeResults?.length ?? 0,
      targetContainsForeignKnowledgeBase: (targetScopeResults ?? []).some(
        result => result.metadata?.knowledgeBaseId !== knowledgeBaseId
      ),
      decoyCount: decoyScopeResults?.length ?? 0,
      decoyContainsExpectedKnowledgeBase: (decoyScopeResults ?? []).some(
        result => result.metadata?.knowledgeBaseId === decoyKnowledgeBaseId
      ),
    };
    if (
      qdrantFilterVerification.targetContainsForeignKnowledgeBase ||
      !qdrantFilterVerification.decoyContainsExpectedKnowledgeBase
    ) {
      throw new Error('benchmark_qdrant_filter_verification_failed');
    }

    const memoryProvider = new LangChainMemoryProvider({
      vectorStore,
      embeddingProvider,
    });
    const {
      evaluation: retrievalEvaluation,
      evaluationsByTopK: retrievalComparisons,
      searchResults,
    } = await runKnowledgeQdrantRetrievalEvaluation({
      cases: evalManifest.cases,
      topK: evalManifest.topK,
      additionalTopKs: [10, 20],
      knowledgeBaseId,
      memoryProvider,
      timer,
    });

    const collectionInfoResponse = await fetch(
      new URL(
        `/collections/${encodeURIComponent(input.collectionName)}`,
        input.qdrantUrl
      ),
      { signal: AbortSignal.timeout(5000) }
    );
    if (!collectionInfoResponse.ok) {
      throw new Error(
        `benchmark_qdrant_collection_info_failed:${collectionInfoResponse.status}`
      );
    }
    const collectionInfo = (await collectionInfoResponse.json()) as {
      result?: { points_count?: number; indexed_vectors_count?: number };
    };
    return {
      qdrantUrl: input.qdrantUrl.origin,
      ollamaUrl: input.ollamaUrl.origin,
      embeddingModel: input.model,
      corpus: {
        fileName: document.source.name,
        bytes: document.source.byteLength,
        characters: document.text.length,
        pageCount: document.pages.length,
        chunks: chunks.length,
        targetKnowledgeBaseId: knowledgeBaseId,
        decoyKnowledgeBaseId,
      },
      qdrant: {
        collectionName: input.collectionName,
        pointCount: collectionInfo.result?.points_count ?? null,
        expectedPointCount: chunks.length + 1,
        indexedVectorCount:
          collectionInfo.result?.indexed_vectors_count ?? null,
      },
      qdrantFilterVerification,
      evaluationSet: {
        version: evalManifest.version,
        corpusSha256,
        topK: evalManifest.topK,
        comparedTopKs: retrievalComparisons.map(comparison => comparison.topK),
        totalCaseCount: evalManifest.cases.length,
      },
      retrievalEvaluation,
      retrievalComparisons,
      searchResults,
      timings: summarizeStageTimings(timings),
      importTimings: summarizeStageTimings(importTimingSamples),
      sqliteStore: 'temporary SQLite database removed after run',
    };
  } finally {
    database.close();
    await rm(sqliteDirectory, { recursive: true, force: true });
  }
};
