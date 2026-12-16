// 中文：知识导入本机存档的纯 IO Facade，不更新业务状态。
import { ipcRenderer } from 'electron';
import { KNOWLEDGE_IMPORT_IPC_CHANNELS } from 'shared/documents/knowledgeImportIpc';
import type { KnowledgeImportStorage } from 'shared/documents/knowledgeImportTypes';

/** 中文：只做存档 IO，不调用 OCR/Embedding，也不更新业务状态。 */
export const createKnowledgeImportAPI = (): KnowledgeImportStorage => ({
  restoreContext: input => ipcRenderer.invoke(KNOWLEDGE_IMPORT_IPC_CHANNELS.restoreContext, input),
  create: job => ipcRenderer.invoke(KNOWLEDGE_IMPORT_IPC_CHANNELS.create, job),
  get: id => ipcRenderer.invoke(KNOWLEDGE_IMPORT_IPC_CHANNELS.get, id),
  list: () => ipcRenderer.invoke(KNOWLEDGE_IMPORT_IPC_CHANNELS.list),
  save: (job, expectedRevision) =>
    ipcRenderer.invoke(
      KNOWLEDGE_IMPORT_IPC_CHANNELS.save,
      job,
      expectedRevision
    ),
  updateProgress: input =>
    ipcRenderer.invoke(KNOWLEDGE_IMPORT_IPC_CHANNELS.updateProgress, input),
  remove: id => ipcRenderer.invoke(KNOWLEDGE_IMPORT_IPC_CHANNELS.remove, id),
});
