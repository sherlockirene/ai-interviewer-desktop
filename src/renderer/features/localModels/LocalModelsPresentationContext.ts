/** 中文：在应用壳与状态栏之间共享安全下载快照和受限操作回调。 */
import { createContext } from 'react';
import type {
  LocalModelAction,
  LocalModelId,
  LocalModelSnapshot,
} from 'shared/localModels/types';

/** 中文：本地模型展示层可消费的状态与动作，不包含磁盘路径或网络细节。 */
export interface LocalModelsPresentationValue {
  /** 中文：主进程派生并供设置与状态栏共同展示的任务快照。 */
  models: readonly LocalModelSnapshot[];
  /** 中文：受限的模型身份和生命周期动作。 */
  onAction: (id: LocalModelId, action: LocalModelAction) => void;
  /** 中文：由消息通知动作主动打开共享选择器，不触发下载。 */
  onOpenPrompt: () => void;
}

export const LocalModelsPresentationContext =
  createContext<LocalModelsPresentationValue | null>(null);
