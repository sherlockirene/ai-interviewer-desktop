// 中文：知识导入正文和清单存储的 IPC 通道，业务执行留在 Application。
export const KNOWLEDGE_IMPORT_IPC_CHANNELS = {
  restoreContext: 'knowledge-import:restore-context',
  create: 'knowledge-import:create',
  get: 'knowledge-import:get',
  list: 'knowledge-import:list',
  save: 'knowledge-import:save',
  updateProgress: 'knowledge-import:update-progress',
  remove: 'knowledge-import:remove',
} as const;
