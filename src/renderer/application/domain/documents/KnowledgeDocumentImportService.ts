// 中文：知识文档的预览存档、逐块确认与显式重试协调器。
import type { MemoryEntry } from 'lib/memory/types';
import { createKnowledgeImportChunks } from 'shared/documents/knowledgeImportChunks';
import type {
  KnowledgeImportEmbeddingSnapshot,
  KnowledgeImportJob,
  KnowledgeImportMetrics,
  KnowledgeImportStorage,
  PrepareKnowledgeImportInput,
} from 'shared/documents/knowledgeImportTypes';

/** 中文：Embedding 与向量存储适配器返回的真实阶段耗时，不含 Provider 凭据或正文。 */
export interface KnowledgeDocumentWriteMetrics {
  /** 中文：Embedding 生成向量耗时，单位为毫秒。 */
  embeddingGenerationMs?: number;
  /** 中文：首次集合初始化耗时，单位为毫秒。 */
  collectionInitializationMs?: number;
  /** 中文：Qdrant upsert 耗时，单位为毫秒。 */
  qdrantUpsertMs?: number;
  /** 中文：Embedding 服务实际返回的使用量；未返回时不推算。 */
  embeddingUsage?: KnowledgeImportMetrics['embeddingUsage'];
}

/** 中文：外层装配精确冻结路由，服务不读取设置或重新选择 Provider。 */
export interface KnowledgeDocumentWriter {
  /**
   * 中文：整批底层确认成功后才 resolve；信号必须交给实际执行层。
   * @param entries 中文：本批待向量化并写入的稳定分块。
   * @param signal 中文：取消当前 Provider 与向量存储执行的信号。
   */
  writeChunks(
    /** 中文：该批次的稳定分块正文与来源元数据。 */
    entries: MemoryEntry[],
    /** 中文：调用方用于取消正在执行的模型/存储请求。 */
    signal?: AbortSignal
  ): Promise<KnowledgeDocumentWriteMetrics | undefined>;
}

/** 中文：限制单次模型与 Qdrant 请求大小，确认和恢复均在批次边界执行。 */
export const KNOWLEDGE_IMPORT_BATCH_SIZE = 32;

/** 中文：导入服务依赖；持久化与 Provider IO 保持显式注入。 */
export interface KnowledgeDocumentImportDependencies {
  /** 中文：本机正文和清单真相源。 */
  storage: KnowledgeImportStorage;
  /** 中文：按存档快照构造写入器，不得回读当前设置。 */
  writerFactory(
    snapshot: KnowledgeImportEmbeddingSnapshot
  ): KnowledgeDocumentWriter;
  /** 中文：可替换时钟，便于确定性验收。 */
  now?: () => number;
  /** 中文：业务目标被编辑、替换或删除后阻断迟到提交。 */
  isTargetCurrent?: (job: KnowledgeImportJob) => boolean;
  /** 中文：通知业务层刷新视图和检索摘要；不存储 UI 状态。 */
  onChange?: (job: KnowledgeImportJob) => void;
}

/** 中文：prepare 只持久化预览，start/retry 必须由用户显式触发。 */
export class KnowledgeDocumentImportService {
  private readonly inflight = new Map<
    string,
    {
      controller: AbortController;
      promise: Promise<KnowledgeImportJob | null>;
      pauseRequested: boolean;
    }
  >();
  private readonly now: () => number;
  constructor(
    private readonly dependencies: KnowledgeDocumentImportDependencies
  ) {
    this.now = dependencies.now ?? Date.now;
  }
  /** 中文：冻结正文、分块、路由并返回待确认存档。 */
  async prepare(
    input: PrepareKnowledgeImportInput
  ): Promise<KnowledgeImportJob> {
    const snapshot = structuredClone(input);
    const chunkingStartedAt = this.now();
    const chunks = createKnowledgeImportChunks({
      ...snapshot,
      maxChunkCharacters: snapshot.embedding.maxChunkCharacters,
    });
    const chunkingDurationMs = Math.max(0, this.now() - chunkingStartedAt);
    const timestamp = this.now();
    const job = await this.dependencies.storage.create({
      ...snapshot,
      documentVersion:
        snapshot.document.contentRevision ?? snapshot.document.id,
      chunks,
      metrics: {
        ...snapshot.metrics,
        fileByteLength: snapshot.document.source.byteLength,
        pageCount: snapshot.document.pages.length,
        ocrPageCount: snapshot.document.pages.filter(
          page =>
            page.method === 'ocr' ||
            page.blocks.some(block => block.method === 'ocr')
        ).length,
        characterCount: snapshot.document.text.length,
        chunkCount: chunks.length,
        chunkingDurationMs,
      },
      acceptedPartial: snapshot.acceptedPartial === true,
      status: 'awaiting_confirmation',
      revision: 0,
      createdAt: timestamp,
      updatedAt: timestamp,
    });
    this.notify(job);
    return job;
  }
  /** 中文：用户确认正文后首次入库，重复调用复用同一次执行。 */
  start(id: string, signal?: AbortSignal): Promise<KnowledgeImportJob | null> {
    return this.begin(id, false, signal);
  }
  /** 中文：用户主动重试未确认的块，已确认块不得再次计费。 */
  retry(id: string, signal?: AbortSignal): Promise<KnowledgeImportJob | null> {
    return this.begin(id, true, signal);
  }
  /** 中文：请求在当前分块确认后暂停，不中断可能已被 Provider 接收的请求。 */
  async pause(id: string): Promise<KnowledgeImportJob | null> {
    const active = this.inflight.get(id);
    if (!active) return this.dependencies.storage.get(id);
    active.pauseRequested = true;
    return active.promise;
  }
  /** 中文：用户显式恢复暂停任务，只写入未确认的分块。 */
  async resume(id: string): Promise<KnowledgeImportJob | null> {
    const job = await this.dependencies.storage.get(id);
    return job?.status === 'paused' ? this.begin(id, true) : job;
  }
  /** 中文：取消实际执行并持久化不可检索状态。 */
  async cancel(id: string): Promise<KnowledgeImportJob | null> {
    const active = this.inflight.get(id);
    if (active) {
      active.controller.abort();
      return active.promise;
    }
    const job = await this.dependencies.storage.get(id);
    return job && job.status !== 'ready'
      ? this.persist({ ...job, status: 'cancelled', reason: 'cancelled' })
      : job;
  }
  /** 中文：在删除向量前保存不可重试标记，支持进程中断后恢复清理。 */
  async markForDeletion(
    /** 中文：待清理文件的稳定任务身份。 */ id: string
  ): Promise<KnowledgeImportJob | null> {
    const job = await this.dependencies.storage.get(id);
    if (!job || job.deletionPending) return job;
    return this.persist({ ...job, deletionPending: true });
  }
  /** 中文：仅加载存档供页面恢复，不自动调用付费能力。 */
  async restore(): Promise<KnowledgeImportJob[]> {
    return this.dependencies.storage.list();
  }

  private begin(id: string, retry: boolean, externalSignal?: AbortSignal) {
    const existing = this.inflight.get(id);
    if (existing) return existing.promise;
    const controller = new AbortController();
    const active = {
      controller,
      promise: Promise.resolve(null) as Promise<KnowledgeImportJob | null>,
      pauseRequested: false,
    };
    const abort = () => controller.abort();
    if (externalSignal?.aborted) abort();
    externalSignal?.addEventListener('abort', abort, { once: true });
    const promise = this.run(
      id,
      retry,
      controller.signal,
      () => active.pauseRequested
    ).finally(() => {
      externalSignal?.removeEventListener('abort', abort);
      this.inflight.delete(id);
    });
    active.promise = promise;
    this.inflight.set(id, active);
    return promise;
  }

  private async run(
    id: string,
    retry: boolean,
    signal: AbortSignal,
    isPauseRequested: () => boolean
  ): Promise<KnowledgeImportJob | null> {
    let job = await this.dependencies.storage.get(id);
    if (!job || job.status === 'ready' || job.deletionPending) return job;
    // 中文：恢复或普通 start 绝不替代用户的重试/正文确认动作。
    if (
      retry
        ? !['failed', 'cancelled', 'interrupted', 'paused'].includes(job.status)
        : job.status !== 'awaiting_confirmation'
    ) {
      return job;
    }
    if (signal.aborted || !this.current(job)) {
      return this.persist({ ...job, status: 'cancelled', reason: 'cancelled' });
    }
    job = await this.persist({ ...job, status: 'indexing', reason: undefined });
    try {
      const snapshot = structuredClone(job.embedding);
      const writer = this.dependencies.writerFactory(
        Object.freeze({
          ...snapshot,
          route: Object.freeze(snapshot.route),
        })
      );
      let index = 0;
      while (index < job.chunks.length) {
        const batch: KnowledgeImportJob['chunks'] = [];
        while (
          index < job.chunks.length &&
          batch.length < KNOWLEDGE_IMPORT_BATCH_SIZE
        ) {
          const chunk = job.chunks[index];
          index += 1;
          if (chunk && chunk.status !== 'acknowledged') batch.push(chunk);
        }
        if (batch.length === 0) continue;
        if (signal.aborted || !this.current(job))
          throw new Error('knowledge_cancelled');
        const batchIds = new Set(batch.map(chunk => chunk.id));
        const chunks = job.chunks.map(chunk =>
          batchIds.has(chunk.id)
            ? {
                ...chunk,
                status: 'writing' as const,
                attempts: chunk.attempts + 1,
              }
            : chunk
        );
        const writingJob = await this.persist({ ...job, chunks }, [
          ...batchIds,
        ]);
        job = writingJob;
        const entries = batch.map(chunk => ({
          id: chunk.id,
          kind: 'note' as const,
          content: chunk.text,
          metadata: {
            pageNumber: chunk.pageNumber,
            sourceBlockId: chunk.sourceBlockId,
            method: chunk.method,
            documentVersion: writingJob.documentVersion,
            ordinal: chunk.ordinal,
            sourceStart: chunk.sourceStart,
            sourceEnd: chunk.sourceEnd,
            sectionPath: chunk.sectionPath,
            contentKind: chunk.contentKind,
            codeLanguage: chunk.codeLanguage,
            knowledgeBaseId: writingJob.knowledgeBaseId,
            source: writingJob.document.source.name,
            createdAt: new Date(writingJob.createdAt).toISOString(),
          },
        }));
        const writeStartedAt = this.now();
        const writeMetrics = await writer.writeChunks(entries, signal);
        const writeDurationMs = Math.max(0, this.now() - writeStartedAt);
        // 中文：用批次开始时的修订号 CAS 确认；任务被删除或变更时不会被迟到写回重建。
        if (signal.aborted || !this.current(job))
          throw new Error('knowledge_cancelled');
        job = await this.persist(
          {
            ...job,
            metrics: this.addWriteMetrics(
              job.metrics,
              writeMetrics,
              writeDurationMs
            ),
            chunks: job.chunks.map(item =>
              batchIds.has(item.id)
                ? {
                    ...item,
                    status: 'acknowledged' as const,
                    acknowledgedAt: this.now(),
                  }
                : item
            ),
          },
          [...batchIds]
        );
        if (
          isPauseRequested() &&
          job.chunks.some(chunk => chunk.status !== 'acknowledged')
        ) {
          return this.persist({ ...job, status: 'paused', reason: undefined });
        }
      }
      if (signal.aborted || !this.current(job))
        throw new Error('knowledge_cancelled');
      return this.persist({ ...job, status: 'ready', reason: undefined });
    } catch (error) {
      const latest = await this.dependencies.storage.get(id);
      if (!latest || latest.status !== 'indexing') return latest;
      const cancelled = signal.aborted || !this.current(latest);
      return this.persist(
        {
          ...latest,
          status: cancelled ? 'cancelled' : 'failed',
          reason: cancelled
            ? 'cancelled'
            : (error as { knowledgeStage?: unknown } | null)?.knowledgeStage ===
                'embedding'
              ? 'embedding_failed'
              : (error as { knowledgeStage?: unknown } | null)
                    ?.knowledgeStage === 'storage'
                ? 'vector_store_failed'
                : 'indexing_failed',
          chunks: latest.chunks.map(chunk =>
            chunk.status === 'writing' ? { ...chunk, status: 'failed' } : chunk
          ),
        },
        latest.chunks
          .filter(chunk => chunk.status === 'writing')
          .map(chunk => chunk.id)
      );
    }
  }

  private current(job: KnowledgeImportJob): boolean {
    return this.dependencies.isTargetCurrent?.(job) ?? true;
  }

  private addWriteMetrics(
    /** 中文：上次持久化的单文件累计计时。 */
    current: KnowledgeImportMetrics | undefined,
    /** 中文：本次 Adapter 实际测得的 Embedding/Qdrant 阶段值。 */
    write: KnowledgeDocumentWriteMetrics | undefined,
    /** 中文：本次已确认写入的完整耗时。 */
    indexingDurationMs: number
  ): KnowledgeImportMetrics {
    const add = (left = 0, right?: number) =>
      right === undefined ? left : left + Math.max(0, right);
    const usage = write?.embeddingUsage;
    const previousUsage = current?.embeddingUsage;
    const fieldsDiffer =
      previousUsage &&
      usage &&
      ['inputTokens', 'characters', 'requests'].some(
        key => key in previousUsage !== key in usage
      );
    return {
      ...current,
      ...(current?.embeddingUsageIncomplete || !usage || fieldsDiffer
        ? { embeddingUsageIncomplete: true }
        : {}),
      indexingDurationMs: add(current?.indexingDurationMs, indexingDurationMs),
      ...(write?.embeddingGenerationMs !== undefined
        ? {
            embeddingDurationMs: add(
              current?.embeddingDurationMs,
              write.embeddingGenerationMs
            ),
          }
        : {}),
      ...(write?.collectionInitializationMs !== undefined
        ? {
            collectionInitializationDurationMs: add(
              current?.collectionInitializationDurationMs,
              write.collectionInitializationMs
            ),
          }
        : {}),
      ...(write?.qdrantUpsertMs !== undefined
        ? {
            qdrantWriteDurationMs: add(
              current?.qdrantWriteDurationMs,
              write.qdrantUpsertMs
            ),
          }
        : {}),
      ...(usage
        ? {
            embeddingUsage: {
              ...previousUsage,
              ...(usage.inputTokens !== undefined
                ? {
                    inputTokens: add(
                      previousUsage?.inputTokens,
                      usage.inputTokens
                    ),
                  }
                : {}),
              ...(usage.characters !== undefined
                ? {
                    characters: add(
                      previousUsage?.characters,
                      usage.characters
                    ),
                  }
                : {}),
              ...(usage.requests !== undefined
                ? { requests: add(previousUsage?.requests, usage.requests) }
                : {}),
            },
          }
        : {}),
    };
  }

  private notify(job: KnowledgeImportJob): void {
    if (this.current(job)) this.dependencies.onChange?.(structuredClone(job));
  }

  private async persist(
    job: KnowledgeImportJob,
    /** 中文：本次状态变化的分块身份；其余冻结正文不跨 IPC 重传。 */
    chunkIds: string[] = []
  ): Promise<KnowledgeImportJob> {
    const chunkIdSet = new Set(chunkIds);
    const saved = await this.dependencies.storage.updateProgress({
      id: job.id,
      expectedRevision: job.revision,
      status: job.status,
      updatedAt: this.now(),
      reason: job.reason ?? null,
      metrics: job.metrics,
      deletionPending: job.deletionPending === true,
      chunkUpdates: job.chunks
        .filter(chunk => chunkIdSet.has(chunk.id))
        .map(chunk => ({
          id: chunk.id,
          status: chunk.status,
          attempts: chunk.attempts,
          ...(chunk.acknowledgedAt === undefined
            ? {}
            : { acknowledgedAt: chunk.acknowledgedAt }),
        })),
    });
    this.notify(saved);
    return saved;
  }
}
