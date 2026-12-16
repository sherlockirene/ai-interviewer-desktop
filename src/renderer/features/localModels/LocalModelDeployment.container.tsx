/** 中文：设置卡片装配资源状态，展示组件只收到快照和回调。 */
import type { LocalModelId } from 'shared/localModels/types';
import { LocalModelControls } from './LocalModelControls';
import { useLocalModels } from './useLocalModels';
export interface LocalModelDeploymentContainerProps {
  /** 中文：卡片对应的本地模型身份。 */
  modelId: LocalModelId;
}
export function LocalModelDeploymentContainer({
  modelId,
}: LocalModelDeploymentContainerProps) {
  const { state, action } = useLocalModels();
  const snapshot = state.models.find(item => item.model.id === modelId);
  return snapshot ? (
    <LocalModelControls snapshot={snapshot} onAction={action} />
  ) : null;
}
