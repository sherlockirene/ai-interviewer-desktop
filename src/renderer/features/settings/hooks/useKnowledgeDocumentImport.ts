import { useEffect, useMemo, useSyncExternalStore } from 'react';
import type {
  KnowledgeDocumentImportControl,
  KnowledgeDocumentImportRuntime,
} from 'renderer/application/domain/documents/knowledgeImportViewTypes';

export type {
  KnowledgeDocumentImportControl,
  KnowledgeDocumentImportRuntime,
  KnowledgeDocumentImportViewState,
  KnowledgeDocumentPreview,
} from 'renderer/application/domain/documents/knowledgeImportViewTypes';

/** 中文：只订阅 Application 快照并恢复存档，不启动任何收费任务。 */
export const useKnowledgeDocumentImport = (
  /** 中文：由 Application 装配的单例运行时。 */ runtime: KnowledgeDocumentImportRuntime
): { knowledgeImport: KnowledgeDocumentImportControl } => {
  const subscribe = useMemo(
    () => (listener: () => void) => runtime.subscribe(listener),
    [runtime]
  );
  const getState = useMemo(() => () => runtime.getState(), [runtime]);
  const state = useSyncExternalStore(subscribe, getState, getState);

  useEffect(() => {
    void runtime.restore();
  }, [runtime]);

  const knowledgeImport = useMemo<KnowledgeDocumentImportControl>(
    () => ({
      state,
      begin: input => runtime.begin(input),
      beginBatch: input => runtime.beginBatch(input),
      continueOcr: itemId => runtime.continueOcr(itemId),
      pauseFile: itemId => runtime.pauseFile(itemId),
      resumeFile: itemId => runtime.resumeFile(itemId),
      requestOcrPages: (pageRange, itemId) =>
        runtime.requestOcrPages(pageRange, itemId),
      retryFile: (encoding, itemId) => runtime.retryFile(encoding, itemId),
      acceptPartial: itemId => runtime.acceptPartial(itemId),
      cancelFile: itemId => runtime.cancelFile(itemId),
      removeFile: itemId => runtime.removeFile(itemId),
      confirm: itemId => runtime.confirm(itemId),
      editPage: (pageNumber, text, itemId, format) => runtime.editPage?.(pageNumber, text, itemId, format) ?? false,
      openPreview: jobId => runtime.openPreview(jobId),
      retryJob: jobId => runtime.retryJob(jobId),
      pauseJob: jobId => runtime.pauseJob(jobId),
      resumeJob: jobId => runtime.resumeJob(jobId),
      cancelJob: jobId => runtime.cancelJob(jobId),
      removeKnowledgeBase: id => runtime.removeKnowledgeBase(id),
    }),
    [state, runtime]
  );

  return { knowledgeImport };
};
