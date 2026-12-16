import type React from 'react';

export interface TimelineItem {
  [key: string]: unknown;
}

export interface TimelineFormat {
  title: string;
  subtitle?: string;
  period?: string;
  description?: string;
}

export type TimelineVariant = 'resume' | 'job';

export interface TimelineProps<T extends TimelineItem> {
  items: T[];
  format: TimelineFormat;
  variant?: TimelineVariant;
  className?: string;
}

const variantStyles: Record<
  TimelineVariant,
  {
    nodeBorder: string;
    nodeGlow: string;
    nodeInner: string;
    line: string;
  }
> = {
  resume: {
    nodeBorder: 'border-[var(--ui-status-success-border)]',
    nodeGlow: 'shadow-[0_0_6px_var(--ui-status-success-border)]',
    nodeInner: 'bg-[var(--ui-status-success)]',
    line: 'border-[var(--ui-status-success-border)]',
  },
  job: {
    nodeBorder: 'border-[var(--ui-status-info-border)]',
    nodeGlow: 'shadow-[0_0_6px_var(--ui-status-info-border)]',
    nodeInner: 'bg-[var(--ui-status-info)]',
    line: 'border-[var(--ui-status-info-border)]',
  },
};

export function Timeline<T extends TimelineItem>({
  items,
  format,
  variant = 'resume',
  className,
}: TimelineProps<T>): React.ReactElement | null {
  if (items.length === 0) {
    return null;
  }

  const styles = variantStyles[variant];
  const keyCounts = new Map<string, number>();
  let renderedCount = 0;
  const totalCount = items.length;

  return (
    <div
      className={`relative pt-4 ${className || ''}`}
      data-timeline
      data-variant={variant}
    >
      {items.map(item => {
        renderedCount += 1;
        const isLast = renderedCount === totalCount;
        const baseKeyCandidate = item.id ?? item.key ?? item[format.title];
        const baseKey = String(baseKeyCandidate ?? JSON.stringify(item));
        const count = keyCounts.get(baseKey) ?? 0;
        keyCounts.set(baseKey, count + 1);
        const itemKey = `${baseKey}:${count}`;

        const titleValue = String(item[format.title] || '');
        const subtitleValue = format.subtitle
          ? item[format.subtitle]
          : undefined;
        const periodValue = format.period ? item[format.period] : undefined;
        const descriptionValue = format.description
          ? item[format.description]
          : undefined;
        const periodStr = periodValue ? String(periodValue) : '';

        return (
          <div key={itemKey} className="flex gap-3 items-start">
            {/* Timeline Column - Node + Vertical Line */}
            <div className="relative flex flex-col items-center w-5 shrink-0 pt-1.5">
              {/* Connector Line - 虚线 */}
              {!isLast && (
                <div
                  role="presentation"
                  className={`absolute top-4 left-1/2 -translate-x-1/2 h-[calc(100%+60px)] border-l border-dashed ${styles.line}`}
                />
              )}

              {/* Double-circle Node */}
              <div
                className={`w-3.5 h-3.5 rounded-full flex items-center justify-center bg-transparent border ${styles.nodeBorder} ${styles.nodeGlow} z-10`}
              >
                <div
                  className={`w-1.5 h-1.5 rounded-full ${styles.nodeInner}`}
                />
              </div>
            </div>

            {/* Content Column */}
            <div className="flex-1 pb-6">
              {/* Title + Period on the same line */}
              <div className="flex items-baseline gap-2 flex-wrap">
                <h3 className="text-base font-semibold text-[var(--ui-text-primary)]">
                  {titleValue}
                </h3>
                {periodStr && (
                  <span className="text-sm text-[var(--ui-text-subtle)]">
                    {periodStr}
                  </span>
                )}
              </div>

              {/* Subtitle */}
              {subtitleValue !== undefined && subtitleValue !== null && (
                <div className="mt-1 text-sm text-[var(--ui-text-subtle)]">
                  {String(subtitleValue)}
                </div>
              )}

              {/* Description */}
              {descriptionValue !== undefined && descriptionValue !== null && (
                <p className="mt-2 text-sm text-[var(--ui-text-subtle)] leading-relaxed">
                  {Array.isArray(descriptionValue)
                    ? descriptionValue.join(', ')
                    : String(descriptionValue)}
                </p>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
