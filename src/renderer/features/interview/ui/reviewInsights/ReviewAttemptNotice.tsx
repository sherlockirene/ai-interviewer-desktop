// 复盘已有结果上的失败尝试提示；不覆盖或复制正式复盘内容。
import type { ReviewRecoveryActionSet } from './ReviewRecoveryActions';
import { ReviewRecoveryActions } from './ReviewRecoveryActions';

/** 中文：已有复盘结果时的失败尝试提示参数。 */
export interface ReviewAttemptNoticeProps {
  /** 中文：说明旧结果仍然可用的提示。 */
  message: string;
  /** 中文：脱敏后的本次尝试错误。 */
  errorMessage?: string;
  /** 中文：本次尝试可执行的重试与恢复动作。 */
  actions?: ReviewRecoveryActionSet;
}

/** 在旧结果旁提示本次失败，不把可用结果切成错误空态。 */
export const ReviewAttemptNotice = ({
  message,
  errorMessage,
  actions,
}: ReviewAttemptNoticeProps) => (
  <aside
    className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--ui-status-warning-border)] bg-[var(--ui-status-warning-surface)] px-3 py-2.5"
    data-review-recovery-notice
  >
    <div className="min-w-0">
      <p className="text-xs font-medium leading-5 text-[var(--ui-status-warning)]">
        {message}
      </p>
      {errorMessage?.trim() ? (
        <p
          className="mt-0.5 text-[length:var(--ui-font-size-11px)] leading-5 text-[var(--ui-text-secondary)]"
          data-review-recovery-error
        >
          {errorMessage}
        </p>
      ) : null}
    </div>
    <ReviewRecoveryActions actions={actions} compact />
  </aside>
);
