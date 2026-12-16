// 复盘失败后的重试与恢复动作展示；不持有业务状态。
import React, { type ReactNode } from 'react';

/** 中文：复盘结果恢复动作；回调由业务层通过按钮传入。 */
export interface ReviewRecoveryActionSet {
  /** 中文：重新发起当前复盘尝试。 */
  retry?: ReactNode;
  /** 中文：放弃本次失败尝试并返回旧结果或空态。 */
  restore?: ReactNode;
}

/** 中文：复盘恢复动作组件参数。 */
export interface ReviewRecoveryActionsProps {
  /** 中文：当前复盘可执行的恢复动作集合。 */
  actions?: ReviewRecoveryActionSet;
  /** 中文：是否使用嵌入已有结果时的紧凑样式。 */
  compact?: boolean;
}

/**
 * 中文：所有复盘动作按钮共用的生产视觉契约；正常态与错误恢复态不得分叉。
 * 默认使用明亮中性色，悬停、按下、聚焦和禁用状态通过层级变化表达，不使用位移或业务颜色。
 */
export const REVIEW_ACTION_BUTTON_CLASS = [
  'inline-flex h-8 items-center justify-center',
  'rounded-md border border-[var(--ui-selected-border)] bg-[var(--ui-action)]',
  'cursor-pointer px-3 text-xs font-semibold leading-4 text-[var(--ui-action-foreground)]',
  'shadow-[var(--ui-panel-shadow)]',
  'transition-[background-color,border-color,color,box-shadow] duration-150',
  'hover:border-[var(--ui-border)] hover:bg-[var(--ui-action-hover)] hover:text-[var(--ui-action-foreground)] hover:shadow-[var(--ui-panel-shadow)]',
  'active:border-[var(--ui-border)] active:bg-[var(--ui-action-pressed)] active:text-[var(--ui-action-foreground)] active:shadow-sm',
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ui-action)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--ui-surface-base)]',
  'disabled:cursor-not-allowed disabled:border-[var(--ui-border)] disabled:bg-[var(--ui-surface-raised)] disabled:text-[var(--ui-text-subtle)] disabled:shadow-none',
].join(' ');

/** 主要动作的低强调配套样式；颜色、焦点态仍跟随当前主题。 */
export const REVIEW_ACTION_SECONDARY_BUTTON_CLASS = [
  'inline-flex h-8 items-center justify-center',
  'rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-raised)]',
  'cursor-pointer px-3 text-xs font-medium leading-4 text-[var(--ui-text-primary)]',
  'transition-[background-color,border-color,color,box-shadow] duration-150',
  'hover:border-[var(--ui-selected-border)] hover:bg-[var(--ui-neutral-hover)]',
  'active:bg-[var(--ui-surface-base)]',
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ui-action)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--ui-surface-base)]',
  'disabled:cursor-not-allowed disabled:text-[var(--ui-text-subtle)]',
].join(' ');

const styleAction = (action: ReactNode, className: string): ReactNode => {
  if (!React.isValidElement<{ className?: string }>(action)) {
    return action;
  }
  return React.cloneElement(action, {
    className: `${className} ${action.props.className ?? ''}`,
  });
};

/** 展示复盘恢复动作，不创建新的业务状态。 */
export const ReviewRecoveryActions = ({
  actions,
  compact = false,
}: ReviewRecoveryActionsProps) => {
  if (!actions?.retry && !actions?.restore) return null;
  return (
    <div
      className={
        compact ? 'flex flex-wrap gap-2' : 'flex flex-wrap justify-center gap-2'
      }
      data-review-recovery-actions
    >
      {actions.retry ? (
        <span data-review-recovery-retry-action>
          {styleAction(actions.retry, REVIEW_ACTION_BUTTON_CLASS)}
        </span>
      ) : null}
      {actions.restore ? (
        <span data-review-recovery-restore-action>
          {styleAction(actions.restore, REVIEW_ACTION_BUTTON_CLASS)}
        </span>
      ) : null}
    </div>
  );
};
