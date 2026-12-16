/** 中文：模型操作只暴露固定身份，不暴露文件系统或OSS写入能力。 */
import { ipcMain, webContents } from 'electron';
import { LOCAL_MODEL_CATALOG } from 'shared/localModels/catalog';
import {
  LOCAL_MODELS_IPC,
  type LocalModelAction,
  type LocalModelId,
} from 'shared/localModels/types';
import type { LocalModelManager } from './localModelManager';
/** 中文：状态由同一个管理器跨窗口广播，资源目录仅留在主进程。 */
export const registerLocalModelsIpc = (manager: LocalModelManager) => {
  ipcMain.handle(LOCAL_MODELS_IPC.state, () => manager.getState());
  ipcMain.handle(LOCAL_MODELS_IPC.dismiss, () => manager.dismissPrompt());
  ipcMain.handle(
    LOCAL_MODELS_IPC.action,
    (_event, id: LocalModelId, action: LocalModelAction) => {
      if (
        !LOCAL_MODEL_CATALOG.some(model => model.id === id) ||
        !['download', 'pause', 'cancel', 'delete'].includes(action)
      )
        throw new Error('local_model_action_invalid');
      return manager.action(id, action);
    }
  );
  let timer: ReturnType<typeof setTimeout> | undefined;
  const unsubscribe = manager.subscribe(() => {
    if (timer) return;
    timer = setTimeout(() => {
      timer = undefined;
      for (const contents of webContents.getAllWebContents())
        if (!contents.isDestroyed())
          contents.send(LOCAL_MODELS_IPC.changed, manager.getState());
    }, 100);
  });
  return {
    dispose: () => {
      unsubscribe();
      if (timer) clearTimeout(timer);
      for (const key of ['state', 'dismiss', 'action'] as const)
        ipcMain.removeHandler(LOCAL_MODELS_IPC[key]);
    },
  };
};
