/** 中文：模型部署桥接只传固定身份、动作和安全快照，不包含任意路径。 */
import { ipcRenderer } from 'electron';
import {
  LOCAL_MODELS_IPC,
  type LocalModelAction,
  type LocalModelId,
  type LocalModelsState,
} from 'shared/localModels/types';
/** 中文：订阅可完整释放，页面切换不会创建第二个下载器。 */
export const createLocalModelsAPI = () => ({
  getState: (): Promise<LocalModelsState> =>
    ipcRenderer.invoke(LOCAL_MODELS_IPC.state),
  dismissPrompt: (): Promise<void> =>
    ipcRenderer.invoke(LOCAL_MODELS_IPC.dismiss),
  action: (id: LocalModelId, action: LocalModelAction): Promise<void> =>
    ipcRenderer.invoke(LOCAL_MODELS_IPC.action, id, action),
  subscribe: (listener: (state: LocalModelsState) => void) => {
    const handler = (_event: unknown, state: LocalModelsState) =>
      listener(state);
    ipcRenderer.on(LOCAL_MODELS_IPC.changed, handler);
    return () => {
      ipcRenderer.removeListener(LOCAL_MODELS_IPC.changed, handler);
    };
  },
});
