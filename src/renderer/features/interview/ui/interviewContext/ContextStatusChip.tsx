// Compact status chip for interview context title row.
import type React from 'react';

export type ContextStatusTone = 'neutral' | 'success' | 'error' | 'warning';

type ContextStatusChipProps = {
  testId: string;
  label: string;
  tone: ContextStatusTone;
};

export const ContextStatusChip: React.FC<ContextStatusChipProps> = ({
  testId,
  label,
  tone,
}) => (
  <span
    data-testid={testId}
    className={`rounded-full px-2 py-0.5 text-[length:var(--ui-font-size-10px)] ${
      tone === 'success'
        ? 'bg-[var(--ui-status-success-surface)] text-[var(--ui-status-success)]'
        : tone === 'error'
          ? 'bg-[var(--ui-status-error-surface)] text-[var(--ui-status-error)]'
          : tone === 'warning'
            ? 'bg-[var(--ui-status-warning-surface)] text-[var(--ui-status-warning)]'
            : 'bg-[var(--ui-surface-raised)] text-[var(--ui-text-secondary)]'
    }`}
  >
    {label}
  </span>
);
