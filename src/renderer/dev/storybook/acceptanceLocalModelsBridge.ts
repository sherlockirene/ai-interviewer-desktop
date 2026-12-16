/** 中文：完整应用通过正式 Local 资源端口读取独立内存夹具，不连接磁盘或 OSS。 */
import type { PreloadAPI } from 'preload/api';
import { LOCAL_MODEL_CATALOG } from 'shared/localModels/catalog';
import type { LocalModelsState } from 'shared/localModels/types';

/** 中文：本地资源验收桥的场景开关，只影响当前 Story 内存状态。 */
export interface AcceptanceLocalModelsBridgeOptions {
  /** 中文：是否模拟从未处理的首启提示与未部署模型。 */
  firstRun?: boolean;
}

/** 中文：默认全部部署；首启场景可提供缺失模型，动作只改变本故事内存。 */
export const createAcceptanceLocalModelsBridge = (
  /** 中文：选择正常已部署状态或首启待部署状态。 */
  options: AcceptanceLocalModelsBridgeOptions = {}
): PreloadAPI['localModels'] => {
  const firstRun = options.firstRun === true;
  let state: LocalModelsState = {
    prompted: !firstRun,
    models: LOCAL_MODEL_CATALOG.map(model => ({
      model,
      phase: firstRun ? 'missing' : 'ready',
      downloadedBytes: firstRun ? 0 : model.sizeBytes,
      runtimeReady: true,
    })),
  };
  const listeners = new Set<(state: LocalModelsState) => void>();
  const publish = () => {
    for (const listener of listeners) listener(structuredClone(state));
  };
  return {
    getState: async () => structuredClone(state),
    subscribe: listener => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    dismissPrompt: async () => {
      state = { ...state, prompted: true };
      publish();
    },
    action: async (id, action) => {
      const item = state.models.find(item => item.model.id === id);
      if (!item) throw new Error('local_model_unknown');
      if (item.phase === 'ready') return;
      state = {
        ...state,
        models: state.models.map(snapshot =>
          snapshot !== item
            ? snapshot
            : {
                ...snapshot,
                phase:
                  action === 'download'
                    ? 'ready'
                    : action === 'pause'
                      ? 'paused'
                      : 'missing',
                downloadedBytes:
                  action === 'download' ? snapshot.model.sizeBytes : 0,
              }
        ),
      };
      publish();
    },
  };
};
