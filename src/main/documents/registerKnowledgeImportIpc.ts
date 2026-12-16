// 中文：知识导入本机存档 IPC 转发，业务执行不进入主进程。
import { ipcMain } from 'electron';
import { KNOWLEDGE_IMPORT_IPC_CHANNELS } from 'shared/documents/knowledgeImportIpc';
import type { KnowledgeImportStorage } from 'shared/documents/knowledgeImportTypes';
import { createKnowledgeImportStore } from './KnowledgeImportStore';

/** 中文：允许测试注入真实 SQLite 存储；正式环境创建默认存储。 */
export const registerKnowledgeImportIpc = (
  override?: KnowledgeImportStorage
): void => {
  const store = override ?? createKnowledgeImportStore();
  ipcMain.handle(KNOWLEDGE_IMPORT_IPC_CHANNELS.restoreContext, (_event, input) =>
    store.restoreContext?.(input) ?? null
  );
  ipcMain.handle(KNOWLEDGE_IMPORT_IPC_CHANNELS.create, (_event, job) =>
    store.create(job)
  );
  ipcMain.handle(KNOWLEDGE_IMPORT_IPC_CHANNELS.get, (_event, id) =>
    store.get(id)
  );
  ipcMain.handle(KNOWLEDGE_IMPORT_IPC_CHANNELS.list, () => store.list());
  ipcMain.handle(KNOWLEDGE_IMPORT_IPC_CHANNELS.save, (_event, job, revision) =>
    store.save(job, revision)
  );
  ipcMain.handle(
    KNOWLEDGE_IMPORT_IPC_CHANNELS.updateProgress,
    (_event, input) => store.updateProgress(input)
  );
  ipcMain.handle(KNOWLEDGE_IMPORT_IPC_CHANNELS.remove, (_event, id) =>
    store.remove(id)
  );
};
