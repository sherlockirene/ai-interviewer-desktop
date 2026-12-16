// 中文：在隔离临时集合中运行真实 Qdrant 知识导入与检索性能评测。
import { randomUUID } from 'node:crypto';
import { runKnowledgeQdrantBenchmark } from './knowledgeQdrantBenchmarkPipeline';
import {
  listCollectionNames,
  loadLocalTargets,
} from './knowledgeQdrantBenchmarkRuntime';
import {
  benchmarkCollectionsToDelete,
  buildBenchmarkCollectionPrefix,
} from './knowledgeQdrantBenchmarkSupport';

/** 中文：仅删除本次随机前缀集合，并验证原有集合均被保留。 */
const main = async (): Promise<void> => {
  const { qdrantUrl, ollamaUrl, model } = await loadLocalTargets();
  const beforeCollections = await listCollectionNames(qdrantUrl);
  const runId = `${Date.now()}-${randomUUID().slice(0, 8)}`;
  const collectionPrefix = buildBenchmarkCollectionPrefix(runId);
  const collectionName = `${collectionPrefix}-structure`;
  if (
    benchmarkCollectionsToDelete(beforeCollections, collectionPrefix).length
  ) {
    throw new Error('benchmark_collection_prefix_collision');
  }
  let report:
    | Awaited<ReturnType<typeof runKnowledgeQdrantBenchmark>>
    | undefined;
  let benchmarkError: unknown;
  try {
    report = await runKnowledgeQdrantBenchmark({
      qdrantUrl,
      ollamaUrl,
      model,
      collectionName,
    });
  } catch (error) {
    benchmarkError = error;
  }
  const cleanupErrors: string[] = [];
  try {
    const currentCollections = await listCollectionNames(qdrantUrl);
    const ownedCollections = benchmarkCollectionsToDelete(
      currentCollections,
      collectionPrefix
    );
    for (const ownedCollection of ownedCollections) {
      try {
        const response = await fetch(
          new URL(
            `/collections/${encodeURIComponent(ownedCollection)}`,
            qdrantUrl
          ),
          { method: 'DELETE', signal: AbortSignal.timeout(10_000) }
        );
        if (!response.ok) {
          cleanupErrors.push(
            `benchmark_qdrant_cleanup_failed:${response.status}`
          );
        }
      } catch (error) {
        cleanupErrors.push(
          error instanceof Error ? error.message : String(error)
        );
      }
    }
  } catch (error) {
    cleanupErrors.push(error instanceof Error ? error.message : String(error));
  }
  if (benchmarkError && cleanupErrors.length > 0) {
    throw new AggregateError(
      [benchmarkError, ...cleanupErrors.map(message => new Error(message))],
      'benchmark_execution_and_cleanup_failed'
    );
  }
  if (benchmarkError) throw benchmarkError;
  if (cleanupErrors.length > 0) throw new Error(cleanupErrors.join(';'));
  const afterCollections = await listCollectionNames(qdrantUrl);
  if (
    JSON.stringify(beforeCollections.sort()) !==
    JSON.stringify(afterCollections.sort())
  ) {
    throw new Error('benchmark_qdrant_collection_snapshot_changed');
  }
  if (!report) throw new Error('benchmark_report_missing');
  process.stdout.write(
    `${JSON.stringify(
      {
        ...report,
        cleanup: {
          temporaryCollectionDeleted: true,
          originalCollectionsPreserved: true,
          collectionCountBefore: beforeCollections.length,
          collectionCountAfter: afterCollections.length,
        },
      },
      null,
      2
    )}\n`
  );
};

void main().catch(error => {
  process.stderr.write(
    `${error instanceof Error ? error.message : String(error)}\n`
  );
  process.exitCode = 1;
});
