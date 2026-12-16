import { ChevronDown, ChevronRight } from 'lucide-react';
import { useId, useState } from 'react';

import type { MacosAuthAction } from '../../providerCardModel';

/** 中文：Provider 授权状态的纯展示输入，不包含权限探测或业务状态。 */
export type ProviderAuthStatusProps = {
  /** 中文：当前 Provider 是否已获得基础授权。 */
  isAuthorized: boolean;
  /** 中文：标题行显示的短状态文本。 */
  statusLabel: string;
  /** 中文：当前状态允许执行的恢复动作。 */
  action: MacosAuthAction;
  /** 中文：恢复按钮显示的短标签，无动作时为空。 */
  actionLabel: string | null;
  /** 中文：展开区域显示的解释或错误原因。 */
  detailMessage: string | null;
  /** 中文：用户点击恢复操作时调用的既有授权回调。 */
  onAction?: () => void;
  /** 中文：详情按钮的可访问名称，通常复用设置页授权状态标题。 */
  detailsLabel: string;
};

const resolveStatusClassName = ({
  isAuthorized,
  action,
}: Pick<ProviderAuthStatusProps, 'isAuthorized' | 'action'>): string => {
  if (isAuthorized) {
    return 'bg-[var(--ui-status-success-surface)] text-[color:var(--ui-status-success)] ring-[var(--ui-status-success-border)]';
  }
  if (action === 'check') {
    return 'bg-[var(--ui-status-warning-surface)] text-[color:var(--ui-status-warning)] ring-[var(--ui-status-warning-border)]';
  }
  return 'bg-destructive/20 text-destructive ring-destructive/55';
};

export const ProviderAuthStatus = ({
  isAuthorized,
  statusLabel,
  action,
  actionLabel,
  detailMessage,
  onAction,
  detailsLabel,
}: ProviderAuthStatusProps) => {
  const [isDetailsExpanded, setIsDetailsExpanded] = useState(false);
  const detailsId = useId();
  const hasAction = action !== 'none' && Boolean(actionLabel);
  const hasDetails = Boolean(detailMessage);

  return (
    <div
      data-testid="provider-auth-status"
      className="flex min-w-0 flex-wrap items-center gap-1.5"
    >
      <span
        className={`rounded px-1.5 py-0.5 text-[length:var(--ui-font-size-10px)] font-medium uppercase tracking-wide ring-1 ${resolveStatusClassName({ isAuthorized, action })}`}
      >
        {statusLabel}
      </span>
      {hasAction ? (
        <button
          type="button"
          data-testid="provider-auth-action"
          onClick={() => {
            onAction?.();
          }}
          className="rounded px-1.5 py-0.5 text-[length:var(--ui-font-size-10px)] font-medium text-foreground/80 underline decoration-foreground/30 underline-offset-2 transition hover:text-foreground"
        >
          {actionLabel}
        </button>
      ) : null}
      {hasDetails ? (
        <>
          <button
            type="button"
            data-testid="provider-auth-details-toggle"
            aria-controls={detailsId}
            aria-expanded={isDetailsExpanded}
            aria-label={detailsLabel}
            title={detailsLabel}
            onClick={() => {
              setIsDetailsExpanded(value => !value);
            }}
            className="inline-flex h-5 w-5 items-center justify-center rounded text-muted-foreground transition hover:bg-[var(--ui-neutral-hover)] hover:text-foreground"
          >
            {isDetailsExpanded ? (
              <ChevronDown className="h-3.5 w-3.5" aria-hidden />
            ) : (
              <ChevronRight className="h-3.5 w-3.5" aria-hidden />
            )}
          </button>
          {isDetailsExpanded ? (
            <p
              id={detailsId}
              data-testid="provider-auth-details"
              className="basis-full select-text text-[length:var(--ui-font-size-11px)] text-muted-foreground"
            >
              {detailMessage}
            </p>
          ) : null}
        </>
      ) : null}
    </div>
  );
};
