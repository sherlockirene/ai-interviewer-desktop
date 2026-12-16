// 独立专注复习页中的恢复、保存和错误状态提示。
import { AlertTriangle, LoaderCircle, RotateCcw } from 'lucide-react';

/** 专注复习页可见状态。 */
export type ReviewPracticePageStateStatus =
  | 'restoring'
  | 'saving'
  | 'save_failed'
  | 'session_unrecoverable'
  | 'stt_stop_failed';

/** 专注复习页状态参数。 */
export interface ReviewPracticePageStateProps {
  /** 当前状态的稳定语义。 */
  status: ReviewPracticePageStateStatus;
  /** 当前发生的事情或错误标题。 */
  title: string;
  /** 对已有回答、音频和导航影响的说明。 */
  description: string;
  /** 可选补充事实或恢复边界。 */
  detail?: string;
  /** 主恢复动作名称。 */
  actionLabel?: string;
  /** 页面级阻塞面板或保留卡片的紧凑提示。 */
  variant?: 'panel' | 'banner';
  /** 用户执行恢复动作时触发。 */
  onAction?: () => void;
}

export const ReviewPracticePageState = (
  /** 当前会话状态事实和可选恢复动作。 */ {
    status,
    title,
    description,
    detail,
    actionLabel,
    variant = 'panel',
    onAction,
  }: ReviewPracticePageStateProps
) => {
  const isPending = status === 'restoring' || status === 'saving';
  const isBanner = variant === 'banner';
  const Icon = isPending ? LoaderCircle : AlertTriangle;

  return (
    <section
      className={[
        'rounded-2xl border',
        isBanner
          ? 'flex flex-wrap items-center gap-3 border-[var(--ui-status-warning-border)] bg-[var(--ui-status-warning-surface)] px-4 py-3'
          : 'mx-auto flex w-full max-w-3xl flex-col items-center justify-center border-[var(--ui-border)] bg-[var(--ui-surface-base)] px-8 py-10 text-center',
      ].join(' ')}
      data-review-practice-state={status}
    >
      <span
        className={[
          'flex shrink-0 items-center justify-center rounded-xl border',
          isBanner ? 'h-9 w-9' : 'h-12 w-12',
          isPending
            ? 'border-[var(--ui-status-info-border)] bg-[var(--ui-status-info-surface)] text-[var(--ui-status-info)]'
            : 'border-[var(--ui-status-warning-border)] bg-[var(--ui-status-warning-surface)] text-[var(--ui-status-warning)]',
        ].join(' ')}
      >
        <Icon
          aria-hidden="true"
          className={`${isBanner ? 'h-4 w-4' : 'h-5 w-5'} ${isPending ? 'animate-spin' : ''}`}
          data-practice-state-spinner={isPending ? true : undefined}
        />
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
      {!isPending && actionLabel && onAction ? (
        <button
          className={`app-no-drag inline-flex shrink-0 items-center gap-1.5 rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] px-3 py-2 text-[length:var(--ui-font-size-10px)] font-medium text-[var(--ui-text-primary)] hover:bg-[var(--ui-neutral-hover)] ${isBanner ? '' : 'mt-5'}`}
          onClick={onAction}
          type="button"
        >
          <RotateCcw aria-hidden="true" className="h-3.5 w-3.5" />
          {actionLabel}
        </button>
      ) : null}
    </section>
  );
};
