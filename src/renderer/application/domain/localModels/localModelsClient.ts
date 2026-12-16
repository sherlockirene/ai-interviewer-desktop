/** 中文：部署快照编排唯一来源，不处理Provider请求、计费或能力选择。 */
import type {
  LocalModelAction,
  LocalModelId,
  LocalModelsState,
} from 'shared/localModels/types';
/** 中文：受限IO端口，UI不直接访问Preload。 */
export interface LocalModelsPort {
  /** 中文：读取主进程共享快照。 */
  getState: () => Promise<LocalModelsState>;
  /** 中文：订阅主进程状态并返回释放句柄。 */
  subscribe: (listener: (state: LocalModelsState) => void) => () => void;
  /** 中文：提交固定模型身份和部署动作。 */
  action: (id: LocalModelId, action: LocalModelAction) => Promise<void>;
  /** 中文：持久记录用户已处理首次提醒。 */
  dismissPrompt: () => Promise<void>;
}
/** 中文：单例快照同时供首启提示、设置卡片和状态栏订阅。 */
export const createLocalModelsClient = (port: LocalModelsPort) => {
  let state: LocalModelsState = { prompted: true, models: [] };
  const listeners = new Set<() => void>();
  let revision = 0;
  let references = 0;
  let stop: undefined | (() => void);
  const accept = (next: LocalModelsState) => {
    revision++;
    // 中文：未接资源桥接的宿主重复返回空目录时，不制造无意义渲染。
    if (
      !state.models.length &&
      !next.models.length &&
      state.prompted === next.prompted
    )
      return;
    state = next;
    for (const listener of listeners) listener();
  };
  const refresh = async () => {
    const expected = revision;
    const next = await port.getState();
    if (revision === expected) accept(next);
  };
  return {
    getState: () => state,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    refresh,
    start: () => {
      references++;
      if (references === 1) {
        stop = port.subscribe(accept);
        void refresh().catch(() => undefined);
      }
      let released = false;
      return () => {
        if (released) return;
        released = true;
        if (--references === 0) {
          stop?.();
          stop = undefined;
        }
      };
    },
    action: async (id: LocalModelId, action: LocalModelAction) => {
      await port.action(id, action);
      await refresh();
    },
    dismissPrompt: async () => {
      await port.dismissPrompt();
      await refresh();
    },
  };
};
