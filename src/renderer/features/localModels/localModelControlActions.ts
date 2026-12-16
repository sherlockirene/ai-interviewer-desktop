/** 中文：设置与任务区共用的部署动作投影，不维护资源状态。 */
import type {
  LocalModelAction,
  LocalModelSnapshot,
} from 'shared/localModels/types';
import type {
  LocalModelActionButtonAction,
  LocalModelActionButtonVariant,
} from './LocalModelActionButton';

/** 中文：展示动作与模型管理动作可能使用不同标识，但同属一项部署意图。 */
interface LocalModelControlAction {
  /** 中文：按钮对用户展示的本地模型动作。 */
  action: LocalModelActionButtonAction;
  /** 中文：交给共享资源管理器执行的部署动作。 */
  modelAction: LocalModelAction;
  /** 中文：该动作在界面中的视觉优先级。 */
  variant: LocalModelActionButtonVariant;
}

/** 中文：把当前阶段映射为一组确定的部署动作和统一按钮层级。 */
export function getLocalModelControlActions(
  /** 中文：当前安全快照中的部署阶段。 */
  phase: LocalModelSnapshot['phase']
): LocalModelControlAction[] {
  if (phase === 'missing' || phase === 'failed' || phase === 'paused') {
    const primaryAction: LocalModelControlAction = {
      action:
        phase === 'paused'
          ? 'resume'
          : phase === 'failed'
            ? 'retry'
            : 'download',
      modelAction: 'download',
      variant: 'primary',
    };
    return phase === 'paused'
      ? [
          primaryAction,
          { action: 'cancel', modelAction: 'cancel', variant: 'quiet' },
        ]
      : [primaryAction];
  }
  if (phase === 'queued' || phase === 'downloading') {
    return [
      { action: 'pause', modelAction: 'pause', variant: 'secondary' },
      { action: 'cancel', modelAction: 'cancel', variant: 'quiet' },
    ];
  }
  if (phase === 'verifying') {
    return [{ action: 'cancel', modelAction: 'cancel', variant: 'quiet' }];
  }
  if (phase === 'ready') {
    return [{ action: 'delete', modelAction: 'delete', variant: 'quiet' }];
  }
  return [];
}

/** 中文：统一以 MiB 展示模型数据大小，不把运行库计入下载量。 */
export const modelSizeLabel = (
  /** 中文：模型资源的字节数。 */
  bytes: number
) => `${(bytes / 1024 / 1024).toFixed(1)} MiB`;
