import type { DocumentImportViewState } from 'shared/documents/documentImportViewTypes';
// 中文：知识文件预览、逐文件队列、持久化清单与设置元数据的业务编排。
import type { KnowledgeImportJob } from 'shared/documents/knowledgeImportTypes';
import type { DocumentExtraction } from 'shared/documents/types';
import { editKnowledgeDocumentPage } from 'shared/documents/editKnowledgeDocument';
import { KnowledgeDocumentImportService } from './KnowledgeDocumentImportService';
import type { KnowledgeDocumentCoordinatorDependencies } from './knowledgeDocumentCoordinatorTypes';
export type { KnowledgeDocumentCoordinatorDependencies } from './knowledgeDocumentCoordinatorTypes';
import type { DocumentImportFileTask } from './documentImportTypes';
import {
  type KnowledgeImportTarget as ImportTarget,
  buildKnowledgeDocumentPreview,
  prepareKnowledgeDocumentVersion,
} from './knowledgeDocumentPreview';
import type {
  KnowledgeDocumentImportRuntime,
  KnowledgeDocumentImportViewState,
  KnowledgeImportQueueItem,
} from './knowledgeImportViewTypes';
import { projectDocumentImportViewState } from './projectDocumentImportViewState';

/** 中文：协调单份文件的解析、正文确认和持久化索引任务。 */
interface ImportContext {
  /** 中文：队列卡片身份，生命周期内稳定。 */
  id: string;
  /** 中文：当前任务绑定的知识库和文档清单。 */
  target: ImportTarget;
  /** 中文：每个文件拥有独立解析/OCR任务，互不覆盖。 */
  fileTask: DocumentImportFileTask;
  /** 中文：脱敏后的解析状态，不包含正文。 */
  fileImport: DocumentImportViewState;
  /** 中文：页面正文预览，仅保存在 Application 状态。 */
  preview?: ReturnType<typeof buildKnowledgeDocumentPreview>;
  /** 中文：当前是否正在创建冻结的分块清单。 */
  preparingPreview: boolean;
  /** 中文：没有 Embedding 配置时保留已解析文档以便之后重试。 */
  document?: DocumentExtraction;
}

/** 中文：创建知识导入应用运行时；恢复只读取本机状态，不自动收费。 */
export const createKnowledgeDocumentImportCoordinator = (
  /** 中文：外部 IO 和设置边界。 */ deps: KnowledgeDocumentCoordinatorDependencies
): KnowledgeDocumentImportRuntime => {
  const contexts = new Map<string, ImportContext>();
  const newBaseIds = new Set<string>();
  const embeddingSnapshotsByKnowledgeBase = new Map<
    string,
    ReturnType<KnowledgeDocumentCoordinatorDependencies['getEmbedding']>
  >();
  const removed = new Set<string>();
  /** 中文：预览替换未完成前暂不投影新任务，避免失败后残留半成品。 */
  const preparingJobIds = new Set<string>();
  const listeners = new Set<() => void>();
  let activeItemId: string | undefined;
  let restoring = false;
  let state: KnowledgeDocumentImportViewState = {
    fileImport: { phase: 'idle' },
    jobs: [],
    items: [],
  };

  const emit = () => {
    for (const listener of listeners) listener();
  };
  const current = (baseId: string) =>
    !removed.has(baseId) && (deps.hasBase?.(baseId) ?? true);
  const getContext = (itemId?: string) =>
    contexts.get(itemId ?? activeItemId ?? '');
  const projectLegacyActive = () => {
    const active = getContext();
    state = {
      ...state,
      fileImport: active?.fileImport ?? { phase: 'idle' },
      preview: active?.preview,
      preparingPreview: active?.preparingPreview,
    };
  };
  const publishContext = (context: ImportContext, remove = false) => {
    if (!remove && contexts.get(context.id) !== context) return;
    const item = toQueueItem(context);
    const items = state.items ?? [];
    state = {
      ...state,
      items: remove
        ? items.filter(candidate => candidate.id !== context.id)
        : items.some(candidate => candidate.id === context.id)
          ? items.map(candidate =>
              candidate.id === context.id ? item : candidate
            )
          : [...items, item],
    };
    projectLegacyActive();
    emit();
  };
  const toQueueItem = (context: ImportContext): KnowledgeImportQueueItem => ({
    id: context.id,
    fileName:
      context.fileImport.fileName ??
      context.target.job?.document.source.name ??
      context.document?.source.name ??
      '',
    knowledgeBaseId: context.target.baseId,
    knowledgeBaseName: context.target.name,
    fileImport: context.fileImport,
    ...(context.preview ? { preview: context.preview } : {}),
    ...(context.preparingPreview ? { preparingPreview: true } : {}),
    ...(context.target.job ? { job: context.target.job } : {}),
  });

  const resolveContextStatus = (
    context: ImportContext
  ): KnowledgeImportJob['status'] => {
    if (context.target.job) return context.target.job.status;
    if (context.fileImport.phase === 'failed') return 'failed';
    if (context.fileImport.phase === 'cancelled') return 'cancelled';
    if (context.fileImport.phase === 'paused') return 'paused';
    return 'awaiting_confirmation';
  };

  const updateNewBaseStatus = (baseId: string) => {
    if (!newBaseIds.has(baseId)) return;
    const contextsForBase = [...contexts.values()].filter(
      context => context.target.baseId === baseId
    );
    const jobsForBase = state.jobs.filter(
      job => job.knowledgeBaseId === baseId
    );
    const statuses = [
      ...jobsForBase.map(job => job.status),
      ...contextsForBase.map(resolveContextStatus),
    ];
    const allReady =
      statuses.length > 0 && statuses.every(status => status === 'ready');
    const indexingStatus: KnowledgeImportJob['status'] = allReady
      ? 'ready'
      : statuses.includes('indexing')
        ? 'indexing'
        : statuses.includes('failed')
          ? 'failed'
          : statuses.includes('paused')
            ? 'paused'
            : statuses.includes('interrupted')
              ? 'interrupted'
              : statuses.includes('cancelled')
                ? 'cancelled'
                : 'awaiting_confirmation';
    const route = jobsForBase[0]?.embedding.route;
    deps.updateBase(baseId, {
      indexingStatus,
      ...(route
        ? {
            embeddingProviderId: route.providerId,
            embeddingModel: route.model,
          }
        : {}),
      searchEnabled: allReady,
      updatedAt: Date.now(),
    });
    if (allReady) newBaseIds.delete(baseId);
  };

  const service = new KnowledgeDocumentImportService({
    storage: deps.storage,
    writerFactory: deps.writerFactory,
    isTargetCurrent: job => current(job.knowledgeBaseId),
    onChange: job => project(job),
  });

  const findContextForJob = (job: KnowledgeImportJob) =>
    [...contexts.values()].find(
      context =>
        context.target.job?.id === job.id || context.target.id === job.id
    ) ??
    [...contexts.values()].find(
      context =>
        context.target.baseId === job.knowledgeBaseId &&
        (context.document?.contentRevision ?? context.document?.id) ===
          job.documentVersion
    );

  const project = (job: KnowledgeImportJob) => {
    if (preparingJobIds.has(job.id)) return;
    if (!current(job.knowledgeBaseId)) return;
    state = {
      ...state,
      jobs: [...state.jobs.filter(item => item.id !== job.id), job],
    };
    const context = findContextForJob(job);
    if (context) {
      context.target.job = job;
      context.target.id = job.id;
      context.document = job.document;
      context.fileImport = {
        ...context.fileImport,
        phase:
          job.status === 'awaiting_confirmation'
            ? 'preview'
            : context.fileImport.phase,
        fileName: job.document.source.name,
        canReRecognizePages:
          job.status === 'awaiting_confirmation' &&
          context.fileImport.canReRecognizePages === true,
      };
    }
    // 中文：新建库必须等整份文档确认写入后可用；向已有库追加不改动旧内容状态。
    if (!restoring) updateNewBaseStatus(job.knowledgeBaseId);
    if (!restoring && job.status === 'ready') deps.syncSources?.(state.jobs);
    if (context) {
      if (job.status === 'ready') {
        contexts.delete(context.id);
        context.fileTask.invalidate();
        if (activeItemId === context.id)
          activeItemId = [...contexts.keys()].at(-1);
        publishContext(context, true);
      } else {
        publishContext(context);
      }
    } else {
      projectLegacyActive();
      emit();
    }
  };

  const prepare = async (
    /** 中文：待准备的文件上下文。 */ context: ImportContext,
    /** 中文：当前已提取或编辑后的正文。 */ document: DocumentExtraction,
    /** 中文：编辑保存失败时展示对应提示。 */ failureReason:
      | 'document_index_failed'
      | 'document_edit_failed' = 'document_index_failed'
  ): Promise<boolean> => {
    const active = context.target;
    let embedding =
      active.job?.embedding ??
      embeddingSnapshotsByKnowledgeBase.get(active.baseId) ??
      null;
    if (!embedding) embedding = deps.getEmbedding();
    // 中文：配置缺失时允许用户稍后设置；首次拿到路由后同库待处理文件共用该快照。
    if (embedding && !embeddingSnapshotsByKnowledgeBase.get(active.baseId)) {
      embeddingSnapshotsByKnowledgeBase.set(active.baseId, embedding);
    }
    context.preparingPreview = true;
    const previousDocument = context.document;
    const preparingJobId = active.job ? crypto.randomUUID() : active.id;
    preparingJobIds.add(preparingJobId);
    context.document = document;
    publishContext(context);
    try {
      if (!embedding) {
        context.preview = buildKnowledgeDocumentPreview(active.name, document);
        context.fileImport = { ...context.fileImport, phase: 'preview' };
        deps.notify('document_embedding_not_configured');
        return true;
      }
      const prepared = await prepareKnowledgeDocumentVersion({
        active,
        document,
        embedding,
        metrics: {
          ...(context.fileImport.parseDurationMs !== undefined
            ? { parseDurationMs: context.fileImport.parseDurationMs }
            : {}),
          ...(context.fileImport.ocrDurationMs !== undefined
            ? { ocrDurationMs: context.fileImport.ocrDurationMs }
            : {}),
        },
        service,
        storage: deps.storage,
        jobId: preparingJobId,
        isCurrent: () =>
          contexts.get(context.id) === context && current(active.baseId),
      });
      if (!prepared || contexts.get(context.id) !== context) return false;
      context.target.job = prepared.job;
      context.target.id = prepared.job.id;
      context.preview = buildKnowledgeDocumentPreview(
        active.name,
        document,
        embedding
      );
      context.fileImport = { ...context.fileImport, phase: 'preview' };
      state = {
        ...state,
        jobs: state.jobs.filter(job => job.id !== prepared.replacedId),
      };
      preparingJobIds.delete(preparingJobId);
      project(prepared.job);
      return true;
    } catch {
      context.document = previousDocument;
      deps.notify(failureReason);
      return false;
    } finally {
      preparingJobIds.delete(preparingJobId);
      if (contexts.get(context.id) === context) {
        context.preparingPreview = false;
        publishContext(context);
      }
    }
  };

  const createContext = (
    target: ImportTarget,
    fileName: string,
    initialState: DocumentImportViewState = { phase: 'validating', fileName }
  ) => {
    const id = target.id;
    /** 中文：任务回调晚于上下文创建执行，通过引用读取稳定上下文。 */
    const contextRef: { current?: ImportContext } = {};
    const fileTask = deps.createFileTask((document, canCommit) => {
      const context = contextRef.current;
      if (
        !context ||
        contexts.get(id) !== context ||
        !canCommit() ||
        !current(target.baseId)
      )
        return;
      return prepare(context, document).then(() => undefined);
    });
    const context: ImportContext = {
      id,
      target,
      fileTask,
      fileImport: initialState,
      preparingPreview: false,
      ...(target.document ? { document: target.document } : {}),
      ...(target.job?.status === 'awaiting_confirmation'
        ? {
            preview: buildKnowledgeDocumentPreview(
              target.name,
              target.job.document,
              target.job.embedding
            ),
          }
        : {}),
    };
    contextRef.current = context;
    contexts.set(id, context);
    fileTask.subscribe(() => {
      if (contexts.get(id) !== context) return;
      context.fileImport = projectDocumentImportViewState(fileTask.getState());
      if (context.target.job?.status !== 'awaiting_confirmation')
        context.fileImport.canReRecognizePages = false;
      publishContext(context);
    });
    return context;
  };

  const report = async (operation: () => Promise<unknown>) => {
    try {
      await operation();
    } catch {
      deps.notify('document_index_failed');
    }
  };

  const runtime: KnowledgeDocumentImportRuntime = {
    getState: () => state,
    subscribe: listener => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    begin: ({ name, file, targetKnowledgeBaseId }) =>
      runtime.beginBatch({
        name,
        files: [file],
        ...(targetKnowledgeBaseId ? { targetKnowledgeBaseId } : {}),
      }),
    beginBatch: async ({ name, files, targetKnowledgeBaseId }) => {
      const trimmed = name.trim();
      if (!files.length || (!trimmed && !targetKnowledgeBaseId)) return;
      if (!targetKnowledgeBaseId && files.length > 1) {
        await Promise.all(
          files.map(file =>
            runtime.begin({
              name: file.name.replace(/\.[^.]+$/, '') || file.name,
              file,
            })
          )
        );
        return;
      }
      if (targetKnowledgeBaseId && !current(targetKnowledgeBaseId)) return;
      if (
        targetKnowledgeBaseId &&
        deps.canAppendToBase &&
        !deps.canAppendToBase(targetKnowledgeBaseId)
      ) {
        deps.notify('document_embedding_incompatible');
        return;
      }
      const batchId = crypto.randomUUID();
      const isNewBase = !targetKnowledgeBaseId;
      const baseId = targetKnowledgeBaseId ?? `kb-${batchId}`;
      const batchName = targetKnowledgeBaseId
        ? (deps.getBaseName?.(targetKnowledgeBaseId) ?? trimmed)
        : trimmed;
      embeddingSnapshotsByKnowledgeBase.set(baseId, deps.getEmbedding());
      if (isNewBase) {
        const now = Date.now();
        newBaseIds.add(baseId);
        deps.addBase({
          id: baseId,
          name: trimmed,
          description: files.map(file => file.name).join(', '),
          source: 'file',
          fileSource: true,
          indexingStatus: 'awaiting_confirmation',
          searchEnabled: false,
          createdAt: now,
          updatedAt: now,
        });
      }
      const batchContexts = files.map(file => {
        const target: ImportTarget = {
          id: crypto.randomUUID(),
          baseId,
          name: batchName,
          isNewBase,
        };
        const context = createContext(target, file.name);
        activeItemId = context.id;
        publishContext(context);
        return { context, file };
      });
      await Promise.all(
        batchContexts.map(({ context, file }) =>
          context.fileTask.startFile(file)
        )
      );
    },
    continueOcr: itemId => getContext(itemId)?.fileTask.continueOcr(),
    editPage: async (pageNumber, text, itemId, format) => {
      const context = getContext(itemId);
      if (
        !context ||
        context.preparingPreview ||
        !context.document ||
        (context.target.job &&
          (context.target.job.status !== 'awaiting_confirmation' ||
            context.target.job.deletionPending))
      )
        return false;
      context.preparingPreview = true;
      publishContext(context);
      try {
        const edited = await editKnowledgeDocumentPage(
          context.document,
          pageNumber,
          text,
          format
        );
        if (
          contexts.get(context.id) !== context ||
          !current(context.target.baseId)
        )
          return false;
        if (edited !== context.document) {
          if (context.target.job)
            return await prepare(context, edited, 'document_edit_failed');
          else {
            context.document = edited;
            context.preview = buildKnowledgeDocumentPreview(
              context.target.name,
              edited
            );
          }
        }
        return true;
      } catch {
        deps.notify('document_edit_failed');
        return false;
      } finally {
        if (contexts.get(context.id) === context) {
          context.preparingPreview = false;
          publishContext(context);
        }
      }
    },
    pauseFile: itemId => getContext(itemId)?.fileTask.pause(),
    resumeFile: itemId => getContext(itemId)?.fileTask.resume(),
    requestOcrPages: async (range, itemId) => {
      const context = getContext(itemId);
      if (
        !context ||
        !current(context.target.baseId) ||
        context.preparingPreview ||
        !context.fileImport.canReRecognizePages ||
        context.target.job?.status !== 'awaiting_confirmation'
      )
        return;
      await context.fileTask.requestOcrPages(range);
    },
    retryFile: (encoding, itemId) =>
      getContext(itemId)?.fileTask.retry(encoding),
    acceptPartial: itemId => getContext(itemId)?.fileTask.acceptPartial(),
    cancelFile: itemId => {
      const context = getContext(itemId);
      if (!context) return;
      context.fileTask.cancel();
      updateNewBaseStatus(context.target.baseId);
    },
    removeFile: async itemId => {
      const context = getContext(itemId);
      if (
        !context ||
        (context.target.job &&
          ['indexing', 'ready'].includes(context.target.job.status))
      )
        return;
      context.fileTask.remove();
      if (context.target.job) {
        try {
          await service.cancel(context.target.job.id);
          const latest = await service.markForDeletion(context.target.job.id);
          if (latest) await deps.deleteVectors(latest);
          await deps.storage.remove(context.target.job.id);
        } catch {
          deps.notify('document_delete_failed');
          return;
        }
      }
      contexts.delete(context.id);
      state = {
        ...state,
        jobs: context.target.job
          ? state.jobs.filter(job => job.id !== context.target.job?.id)
          : state.jobs,
        items: (state.items ?? []).filter(item => item.id !== context.id),
      };
      if (context.target.isNewBase) {
        const hasRemainingWork =
          [...contexts.values()].some(
            candidate => candidate.target.baseId === context.target.baseId
          ) ||
          state.jobs.some(job => job.knowledgeBaseId === context.target.baseId);
        if (hasRemainingWork) {
          updateNewBaseStatus(context.target.baseId);
        } else {
          removed.add(context.target.baseId);
          newBaseIds.delete(context.target.baseId);
          embeddingSnapshotsByKnowledgeBase.delete(context.target.baseId);
          deps.removeBase(context.target.baseId);
        }
      }
      if (activeItemId === context.id) activeItemId = undefined;
      if (!activeItemId) activeItemId = [...contexts.keys()].at(-1);
      projectLegacyActive();
      emit();
    },
    confirm: async itemId => {
      const context = getContext(itemId);
      if (
        !context ||
        !current(context.target.baseId) ||
        context.preparingPreview ||
        ['validating', 'parsing', 'waiting_ocr', 'ocr'].includes(
          context.fileImport.phase
        )
      )
        return;
      if (!context.target.job) {
        if (context.document) await prepare(context, context.document);
        return;
      }
      const jobId = context.target.job.id;
      await report(async () => {
        const job = await service.start(jobId);
        if (job?.status === 'failed') deps.notify('document_index_failed');
      });
    },
    openPreview: async id => {
      const job = await deps.storage.get(id);
      if (
        !job ||
        job.status !== 'awaiting_confirmation' ||
        !current(job.knowledgeBaseId)
      )
        return;
      let context = [...contexts.values()].find(
        candidate => candidate.target.job?.id === job.id
      );
      if (!context) {
        context = createContext(
          {
            id: job.id,
            baseId: job.knowledgeBaseId,
            name:
              deps.getBaseName?.(job.knowledgeBaseId) ??
              job.document.source.name,
            job,
            document: job.document,
            isNewBase: newBaseIds.has(job.knowledgeBaseId),
          },
          job.document.source.name,
          { phase: 'preview', fileName: job.document.source.name }
        );
      } else {
        context.target.job = job;
        context.target.document = job.document;
        context.preview = buildKnowledgeDocumentPreview(
          context.target.name,
          job.document,
          job.embedding
        );
      }
      activeItemId = context.id;
      publishContext(context);
    },
    retryJob: id =>
      report(async () => {
        const job = await service.retry(id);
        if (job?.status === 'failed') deps.notify('document_index_failed');
      }),
    pauseJob: id => report(() => service.pause(id)),
    resumeJob: id => report(() => service.resume(id)),
    cancelJob: id => report(() => service.cancel(id)),
    removeKnowledgeBase: async id => {
      const scope = deps.getSourceScope?.(id);
      if (scope && 'excludedDocumentVersions' in scope) {
        try {
          deps.updateBase(id, { deletionPending: true, searchEnabled: false });
          await deps.deleteResidualVectors(scope);
          deps.updateBase(id, { hidden: true, searchEnabled: false });
        } catch {
          deps.notify('document_delete_failed');
        }
        return;
      }
      const matchesJob = (job: KnowledgeImportJob) =>
        scope && 'documentVersion' in scope
          ? job.knowledgeBaseId === scope.knowledgeBaseId &&
            job.documentVersion === scope.documentVersion
          : job.knowledgeBaseId === id;
      let jobs: KnowledgeImportJob[];
      try {
        jobs = (await deps.storage.list()).filter(matchesJob);
      } catch {
        deps.notify('document_delete_failed');
        return;
      }
      removed.add(id);
      newBaseIds.delete(id);
      for (const context of contexts.values()) {
        if (
          context.target.job
            ? !matchesJob(context.target.job)
            : context.target.baseId !== id
        )
          continue;
        contexts.delete(context.id);
        context.fileTask.invalidate();
      }
      try {
        for (const job of jobs) await service.cancel(job.id);
        const latestJobs: KnowledgeImportJob[] = [];
        for (const job of jobs) {
          const latest = await service.markForDeletion(job.id);
          if (latest) latestJobs.push(latest);
        }
        deps.updateBase(id, { deletionPending: true, searchEnabled: false });
        for (const job of latestJobs) await deps.deleteVectors(job);
        for (const job of jobs) await deps.storage.remove(job.id);
        if (scope && 'documentVersion' in scope) deps.markSourceDeleted(scope);
      } catch {
        removed.delete(id);
        deps.notify('document_delete_failed');
        return;
      }
      embeddingSnapshotsByKnowledgeBase.delete(id);
      state = {
        ...state,
        items: (state.items ?? []).filter(item =>
          item.job ? !matchesJob(item.job) : item.knowledgeBaseId !== id
        ),
        jobs: state.jobs.filter(job => !matchesJob(job)),
      };
      if (!getContext()) activeItemId = undefined;
      projectLegacyActive();
      deps.removeBase(id);
      emit();
    },
    restore: () =>
      report(async () => {
        const jobs = await service.restore();
        restoring = true;
        for (const job of jobs) {
          // 中文：页面重挂载期间运行中的上下文优先，不能以存档快照覆盖它。
          if (
            findContextForJob(job) ||
            state.jobs.some(currentJob => currentJob.id === job.id)
          )
            continue;
          if (!embeddingSnapshotsByKnowledgeBase.has(job.knowledgeBaseId))
            embeddingSnapshotsByKnowledgeBase.set(
              job.knowledgeBaseId,
              job.embedding
            );
          const baseStatus = deps.getBaseIndexingStatus?.(job.knowledgeBaseId);
          if (baseStatus !== undefined && baseStatus !== 'ready')
            newBaseIds.add(job.knowledgeBaseId);
          project(job);
          if (job.status === 'ready' || !current(job.knowledgeBaseId)) continue;
          const target: ImportTarget = {
            id: job.id,
            baseId: job.knowledgeBaseId,
            name:
              deps.getBaseName?.(job.knowledgeBaseId) ??
              job.document.source.name,
            job,
            document: job.document,
            isNewBase: newBaseIds.has(job.knowledgeBaseId),
          };
          const context = createContext(target, job.document.source.name, {
            phase: 'preview',
            fileName: job.document.source.name,
          });
          context.fileImport.canReRecognizePages = false;
          if (job.status === 'awaiting_confirmation')
            context.preview = buildKnowledgeDocumentPreview(
              target.name,
              job.document,
              job.embedding
            );
          // 中文：恢复期间合并投影并在结束时统一通知；不能只恢复旧单文件快照。
          state = {
            ...state,
            items: [...(state.items ?? []), toQueueItem(context)],
          };
        }
        restoring = false;
        for (const baseId of newBaseIds) updateNewBaseStatus(baseId);
        deps.syncSources?.(state.jobs);
        if (!activeItemId || !contexts.has(activeItemId))
          activeItemId = [...contexts.keys()].at(-1);
        projectLegacyActive();
        emit();
      }),
  };

  return runtime;
};
