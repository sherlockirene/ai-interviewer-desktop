/** 中文：各 Local 能力共用资源就绪判定，运行库可用性由实例探针提供。 */
import type { LocalModelReference, LocalModelsState } from './types';
export const isLocalModelAvailable = (
  /** 中文：服务冻结的资源身份与精确版本。 */ reference: LocalModelReference,
  /** 中文：模型管理器唯一的部署状态快照。 */ state: LocalModelsState,
  /** 中文：当前平台要求的随包运行库是否可用。 */ runtimeReady: boolean
): boolean =>
  runtimeReady &&
  state.models.some(
    item =>
      item.model.id === reference.modelId &&
      item.model.version === reference.version &&
      item.phase === 'ready'
  );
