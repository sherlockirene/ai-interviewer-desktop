/** 中文：复用资源管理器允许动作，投影为与能力域无关的部署信息模块。 */
import type { TFunction } from 'i18next';
import {
  getLocalModelControlActions,
  modelSizeLabel,
} from 'renderer/features/localModels/localModelControlActions';
import type { LocalModelSnapshot } from 'shared/localModels/types';
import type {
  CardAction,
  CardDeployment,
} from './capability/capabilityCardTypes';

/** 中文：由动作语义决定图标，不包含 Provider、模型或能力域判断。 */
const icons: Record<string, CardAction['icon']> = {
  download: 'download',
  resume: 'play',
  retry: 'refresh',
  pause: 'pause',
  cancel: 'stop',
  delete: 'trash',
};

function buildLocalDeploymentView(
  /** 中文：权威资源快照，不得由卡片点击乐观构造。 */
  snapshot: LocalModelSnapshot,
  /** 中文：设置命名空间的本地化入口。 */
  t: TFunction<'settings'>
): CardDeployment {
  const { model, phase, downloadedBytes } = snapshot;
  const showProgress = [
    'queued',
    'downloading',
    'paused',
    'verifying',
  ].includes(phase);
  return {
    phase,
    status: {
      label:
        snapshot.runtimeReady === false
          ? t('settings:localModels.runtimeUnavailable')
          : t(`settings:localModels.phases.${phase}`),
      tone:
        phase === 'ready'
          ? 'success'
          : phase === 'failed'
            ? 'warning'
            : 'neutral',
    },
    sizeLabel: modelSizeLabel(model.sizeBytes),
    progress: showProgress
      ? {
          value: downloadedBytes,
          max: model.sizeBytes,
          label: t('settings:localModels.sizeProgress', {
            downloaded: modelSizeLabel(downloadedBytes),
            total: modelSizeLabel(model.sizeBytes),
          }),
        }
      : undefined,
    actions: getLocalModelControlActions(phase).map(item => ({
      id: `resource:${item.modelAction}`,
      label: t(`settings:localModels.${item.action}`),
      icon: icons[item.action],
      variant: item.variant,
      disabled:
        item.modelAction === 'download' && snapshot.runtimeReady === false,
      destructive: item.modelAction === 'delete',
    })),
  };
}

/** 中文：卡片将破坏性动作统一放入底部菜单，部署模块只显示当前必要操作。 */
export function buildLocalResourceModules(
  /** 中文：共享资源管理器的真实快照。 */ snapshot: LocalModelSnapshot,
  /** 中文：设置域的本地化入口。 */ t: TFunction<'settings'>
): { deployment: CardDeployment; menuActions: readonly CardAction[] } {
  const deployment = buildLocalDeploymentView(snapshot, t);
  return {
    deployment: {
      ...deployment,
      actions: deployment.actions.filter(action => !action.destructive),
    },
    menuActions: deployment.actions.filter(action => action.destructive),
  };
}
