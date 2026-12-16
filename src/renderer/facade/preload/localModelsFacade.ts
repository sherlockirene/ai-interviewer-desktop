/** 中文：只进行模型部署IPC，不返回或修改业务领域状态。 */
import type { LocalModelsPort } from 'renderer/application/domain/localModels/localModelsClient';
/** 中文：无Electron桥接的宿主不弹首启提示，正式安装包必须提供API。 */
export const localModelsFacade: LocalModelsPort = {
  getState: async () =>
    window.App?.localModels?.getState() ?? { prompted: true, models: [] },
  subscribe: listener =>
    window.App?.localModels?.subscribe(listener) ?? (() => undefined),
  action: async (id, action) => {
    if (!window.App?.localModels)
      throw new Error('local_model_bridge_unavailable');
    await window.App.localModels.action(id, action);
  },
  dismissPrompt: async () => {
    await window.App?.localModels?.dismissPrompt();
  },
};
