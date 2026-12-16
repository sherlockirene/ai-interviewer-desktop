// Displays STT billing summary for the current interview session.
import { memo } from 'react';
import { useTranslation } from 'react-i18next';
import { UI_SURFACE } from 'renderer/shared/ui/shared/ui/surfaceStyles';
export type { SttBillingSummary } from 'renderer/application/domain/billing/sttBillingStorage';
import type { SttBillingSummary } from 'renderer/application/domain/billing/sttBillingStorage';

type SttBillingDisplayProps = {
  /** 中文：当前会话 STT 尝试、成功次数和累计时长。 */
  summary: SttBillingSummary;
};

function formatDuration(totalSeconds: number): string {
  const roundedSeconds = Math.max(0, Math.round(totalSeconds));
  const minutes = Math.floor(roundedSeconds / 60);
  const seconds = roundedSeconds % 60;
  return minutes > 0 ? `${minutes}m${seconds}s` : `${seconds}s`;
}

const SttBillingDisplayComponent = ({ summary }: SttBillingDisplayProps) => {
  const { t } = useTranslation('interview');
  if (summary.totalAttempts === 0 && summary.successfulCommits === 0) {
    return null;
  }

  const durationText = formatDuration(summary.totalSeconds);
  const allFailed = summary.successfulCommits === 0;

  const ariaLabel = `STT: ${summary.totalAttempts} attempts, ${summary.successfulCommits} successful, ${durationText}`;
  const hoverTitle = `发送 ${summary.totalAttempts} 次，成功 ${summary.successfulCommits} 次，总计 ${durationText}`;

  return (
    <div
      data-testid="stt-billing-display"
      title={hoverTitle}
      aria-label={ariaLabel}
      className={[
        'flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs',
        UI_SURFACE.textSecondary,
        'bg-[var(--ui-surface-raised)]',
        allFailed ? 'text-[var(--ui-status-error)]' : '',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <span className="text-[var(--ui-text-secondary)]">
        {t('display.sttLabel')}
      </span>
      <span className="text-[var(--ui-text-subtle)]">·</span>
      <span>
        {summary.totalAttempts}({summary.successfulCommits}&#10003;)
      </span>
      <span className="text-[var(--ui-text-subtle)]">·</span>
      <span>{durationText}</span>
    </div>
  );
};

/** 中文：QA 流式更新不改变 STT 统计，跳过无关父级重渲染。 */
export const SttBillingDisplay = memo(SttBillingDisplayComponent);
