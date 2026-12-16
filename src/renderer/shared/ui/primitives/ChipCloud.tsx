import type React from 'react';

export interface ChipCloudProps {
  items: string[];
  colorScheme?: 'default' | 'skill' | 'requirement' | 'tag' | 'status';
  maxRows?: number;
  className?: string;
}

const colorSchemeClasses: Record<string, string> = {
  default:
    'bg-[var(--ui-surface-raised)] text-[var(--ui-text-primary)] ring-[var(--ui-border)]',
  skill:
    'bg-[var(--ui-status-success-surface)] text-[var(--ui-status-success)] ring-[var(--ui-status-success-border)]',
  requirement:
    'bg-[var(--ui-status-info-surface)] text-[var(--ui-status-info)] ring-[var(--ui-status-info-border)]',
  tag: 'bg-[var(--ui-surface-raised)] text-[var(--ui-text-primary)] ring-[var(--ui-border)]',
  status:
    'bg-[var(--ui-status-success-surface)] text-[var(--ui-status-success)] ring-[var(--ui-status-success-border)]',
};

export const ChipCloud: React.FC<ChipCloudProps> = ({
  items,
  colorScheme = 'default',
  maxRows,
  className,
}) => {
  if (items.length === 0) {
    return null;
  }

  // Calculate max items based on rows (estimate ~5 items per row for truncation purposes)
  const maxItems = maxRows !== undefined ? maxRows * 5 : items.length;
  const displayItems = items.slice(0, maxItems);
  const remainingCount = items.length - displayItems.length;
  const keyCounts = new Map<string, number>();

  return (
    <div className={`flex flex-wrap gap-2 ${className || ''}`} data-chip-cloud>
      {displayItems.map(item => (
        <span
          key={(() => {
            const count = keyCounts.get(item) ?? 0;
            keyCounts.set(item, count + 1);
            return `${item}:${count}`;
          })()}
          data-tag
          className={`inline-flex max-w-full items-center rounded-full px-3 py-1 text-xs font-medium ring-1 ring-inset break-all ${colorSchemeClasses[colorScheme]}`}
        >
          {item}
        </span>
      ))}
      {remainingCount > 0 && (
        <span className="inline-flex items-center rounded-full px-3 py-1 text-xs font-medium ring-1 ring-inset ring-[var(--ui-border)] text-[var(--ui-text-secondary)]">
          +{remainingCount} more
        </span>
      )}
    </div>
  );
};
