// 复习工作区主内容中的原位状态提示。
import { AlertTriangle, FolderPlus, RefreshCw } from 'lucide-react';

/** 工作区状态语义。 */
export type ReviewPlanWorkspaceStateStatus =
  | 'no_plan'
  | 'load_failed'
  | 'batch_partial_failure';

/** 状态提示中的一项确定性结果。 */
export interface ReviewPlanWorkspaceStateMetric {
  /** 指标名称。 */
  label: string;
  /** 已格式化的指标值。 */
  value: string;
}

/** 复习工作区原位状态参数。 */
export interface ReviewPlanWorkspaceStateProps {
  /** 当前状态的稳定语义。 */
  status: ReviewPlanWorkspaceStateStatus;
  /** 状态标题。 */
  title: string;
  /** 原因、影响范围或下一步说明。 */
  description: string;
  /** 可选补充事实。 */
  detail?: string;
  /** 可选结果指标。 */
  metrics?: ReviewPlanWorkspaceStateMetric[];
  /** 恢复动作名称。 */
  actionLabel: string;
  /** 页面级面板或嵌入报告的紧凑提示。 */
  variant?: 'panel' | 'banner';
  /** 用户执行恢复动作时触发。 */
  onAction: () => void;
}

export const ReviewPlanWorkspaceState = (
  /** 状态事实与唯一恢复动作。 */ {
    status,
    title,
    description,
    detail,
    metrics = [],
    actionLabel,
    variant = 'panel',
    onAction,
  }: ReviewPlanWorkspaceStateProps
) => {
  const Icon = status === 'no_plan' ? FolderPlus : AlertTriangle;
  const isBanner = variant === 'banner';

  return (
    <section
      className={[
        'rounded-2xl border',
        isBanner
          ? 'flex flex-wrap items-center gap-3 border-[var(--ui-status-warning-border)] bg-[var(--ui-status-warning-surface)] px-4 py-3'
          : 'flex min-h-[28rem] flex-col items-center justify-center border-[var(--ui-border)] bg-[var(--ui-surface-base)] px-8 py-12 text-center',
      ].join(' ')}
      data-review-workspace-state={status}
    >
      <span
        className={[
          'flex shrink-0 items-center justify-center rounded-xl border',
          isBanner ? 'h-9 w-9' : 'h-12 w-12',
          status === 'no_plan'
            ? 'border-[var(--ui-status-info-border)] bg-[var(--ui-status-info-surface)] text-[var(--ui-status-info)]'
            : 'border-[var(--ui-status-warning-border)] bg-[var(--ui-status-warning-surface)] text-[var(--ui-status-warning)]',
        ].join(' ')}
      >
        <Icon aria-hidden="true" className={isBanner ? 'h-4 w-4' : 'h-5 w-5'} />
      </span>
      <div className={isBanner ? 'min-w-48 flex-1' : 'mt-4 max-w-lg'}>
        <h2 className="text-sm font-semibold text-[var(--ui-text-primary)]">
          {title}
        </h2>
        <p className="mt-1 text-[length:var(--ui-font-size-11px)] leading-5 text-[var(--ui-text-secondary)]">
          {description}
        </p>
        {detail ? (
          <p className="mt-1 text-[length:var(--ui-font-size-10px)] leading-5 text-[var(--ui-text-subtle)]">
            {detail}
          </p>
        ) : null}
      </div>
      {metrics.length > 0 ? (
        <div className="flex shrink-0 gap-2">
          {metrics.map(metric => (
            <div
              className="rounded-lg border border-[var(--ui-border)] bg-[var(--ui-surface-base)] px-3 py-2"
              key={metric.label}
            >
              <span className="block text-[length:var(--ui-font-size-9px)] text-[var(--ui-text-subtle)]">
                {metric.label}
              </span>
              <strong className="mt-0.5 block text-xs font-semibold text-[var(--ui-text-primary)]">
                {metric.value}
              </strong>
            </div>
          ))}
        </div>
      ) : null}
      <button
        className={[
          'app-no-drag inline-flex shrink-0 items-center gap-1.5 rounded-md border px-3 py-2 text-[length:var(--ui-font-size-10px)] font-medium',
          isBanner ? '' : 'mt-5',
          status === 'no_plan'
            ? 'border-[var(--ui-selected-border)] bg-[var(--ui-selected-surface)] text-[var(--ui-action)] hover:bg-[var(--ui-selected-surface)]'
            : 'border-[var(--ui-border)] bg-[var(--ui-surface-raised)] text-[var(--ui-text-primary)] hover:bg-[var(--ui-neutral-hover)]',
        ].join(' ')}
        onClick={onAction}
        type="button"
      >
        {status === 'no_plan' ? (
          <FolderPlus aria-hidden="true" className="h-3.5 w-3.5" />
        ) : (
          <RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />
        )}
        {actionLabel}
      </button>
    </section>
  );
};
