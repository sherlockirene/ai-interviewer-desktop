/** 中文：只订阅共享部署快照并桥接原管理动作，能力设置仍由上游唯一决定。 */
import { useTranslation } from 'react-i18next';
import { useLocalModels } from 'renderer/features/localModels/useLocalModels';
import type { LocalModelId } from 'shared/localModels/types';
import { CapabilityCard } from './capability/CapabilityCard';
import type { CapabilityCardProps } from './capability/capabilityCardTypes';
import { buildLocalResourceModules } from './localDeploymentView';

export interface LocalResourceCapabilityCardProps extends CapabilityCardProps {
  /** 中文：Service.resource 的原始模型身份，不从 Provider 名称推断。 */
  resourceId?: LocalModelId;
}
export function LocalResourceCapabilityCard({
  resourceId,
  ...props
}: LocalResourceCapabilityCardProps) {
  const { t } = useTranslation('settings');
  const { state, action } = useLocalModels();
  const snapshot = state.models.find(item => item.model.id === resourceId);
  const modules = snapshot ? buildLocalResourceModules(snapshot, t) : undefined;
  const ready = !snapshot || snapshot.phase === 'ready';
  return (
    <CapabilityCard
      {...props}
      view={{
        ...props.view,
        selection: {
          ...props.view.selection,
          visible:
            props.view.selection.visible &&
            (ready || props.view.selection.selected),
          disabled: props.view.selection.disabled || !ready,
        },
        menuActions: [
          ...(props.view.menuActions ?? []),
          ...(modules?.menuActions ?? []),
        ],
        access: {
          kind: 'local',
          deployment: modules?.deployment ?? props.view.access.deployment,
          authorization: props.view.access.authorization,
        },
      }}
      onIntent={intent => {
        if (intent.type === 'action' && resourceId) {
          const command = intent.actionId.slice('resource:'.length);
          if (
            command === 'download' ||
            command === 'pause' ||
            command === 'cancel' ||
            command === 'delete'
          ) {
            action(resourceId, command);
            return;
          }
        }
        return props.onIntent(intent);
      }}
    />
  );
}
