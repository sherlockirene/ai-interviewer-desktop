import { CapabilityCardAction } from './CapabilityCardAction';
import { CapabilityCardStatus } from './CapabilityCardStatus';
/** 中文：任意 Local 能力均可复用的资源展示，不包含下载状态机。 */
import type { CapabilityCardCopy, CardDeployment } from './capabilityCardTypes';

export interface CapabilityCardDeploymentProps {
  /** 中文：上游资源快照的展示投影，动作已按当前阶段筛选。 */
  deployment: CardDeployment;
  /** 中文：共用状态文案。 */
  copy: CapabilityCardCopy;
  /** 中文：只提交既有下载、暂停、取消或删除意图。 */
  onAction: (actionId: string) => void;
}

export function CapabilityCardDeployment({
  deployment,
  copy,
  onAction,
}: CapabilityCardDeploymentProps) {
  return (
    <div className="capability-deployment" data-phase={deployment.phase}>
      <div className="capability-deployment__summary">
        <CapabilityCardStatus status={deployment.status} copy={copy} />
        {!deployment.progress ? <span>{deployment.sizeLabel}</span> : null}
      </div>
      {deployment.progress ? (
        <div className="capability-deployment__progress">
          <progress
            aria-label={deployment.status.label}
            value={deployment.progress.value}
            max={deployment.progress.max}
          />
          <span>{deployment.progress.label}</span>
        </div>
      ) : null}
      {deployment.actions.length ? (
        <div className="capability-deployment__footer">
          <div className="capability-actions">
            {deployment.actions.map(action => (
              <CapabilityCardAction
                key={action.id}
                action={action}
                onAction={onAction}
              />
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
