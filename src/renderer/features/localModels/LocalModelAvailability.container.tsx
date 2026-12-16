/** 中文：可下载模型的选择门禁只读取部署状态，不擅自选择或开始下载。 */
import type { ReactNode } from 'react';
import type { LocalModelId } from 'shared/localModels/types';
import { useLocalModels } from './useLocalModels';
export interface LocalModelAvailabilityProps {
  /** 中文：系统自带或云端能力传null，不受下载门禁影响。 */
  modelId: LocalModelId | null;
  /** 中文：纯展示按钮根据资源是否就绪渲染。 */
  children: (ready: boolean) => ReactNode;
}
export function LocalModelAvailabilityContainer({
  modelId,
  children,
}: LocalModelAvailabilityProps) {
  const { state } = useLocalModels();
  const model = state.models.find(item => item.model.id === modelId);
  // 中文：未提供资源桥接的Storybook保持宿主现有能力夹具，正式程序有完整目录。
  return children(!modelId || !model || model.phase === 'ready');
}
