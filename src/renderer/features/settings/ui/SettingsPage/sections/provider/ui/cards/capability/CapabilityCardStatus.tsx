/** 中文：部署、授权和健康模块共用短状态；长原因按需展开。 */
import type { CapabilityCardCopy, CardStatus } from './capabilityCardTypes';

export interface CapabilityCardStatusProps {
  /** 中文：来自既有业务投影的状态和原因。 */
  status: CardStatus;
  /** 中文：详情展开的本地化名称。 */
  copy: CapabilityCardCopy;
}

export function CapabilityCardStatus({
  status,
  copy,
}: CapabilityCardStatusProps) {
  return (
    <div
      className="capability-status"
      data-tone={status.tone}
      data-capability-status={status.tone === 'warning' || undefined}
    >
      <div className="capability-status__line">
        <span
          className="capability-status__dot"
          data-testid="provider-card-health-indicator"
          aria-hidden="true"
        />
        <span>{status.label}</span>
      </div>
      {status.detail ? (
        <details className="capability-status__details">
          <summary>{copy.details}</summary>
          <p>{status.detail}</p>
        </details>
      ) : null}
    </div>
  );
}
