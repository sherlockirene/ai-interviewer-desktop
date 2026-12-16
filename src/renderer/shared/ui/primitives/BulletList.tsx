import type React from 'react';
import { useTranslation } from 'react-i18next';

export interface BulletListProps<T> {
  items: T[];
  maxVisible?: number;
  /** Controlled expanded state - if provided, component is fully controlled */
  expanded?: boolean;
  /** Callback when expand/collapse is toggled */
  onExpandChange?: (expanded: boolean) => void;
  renderItem?: (item: T, index: number) => React.ReactNode;
  getItemKey?: (item: T) => string;
  className?: string;
}

export function BulletList<T>({
  items,
  maxVisible,
  expanded = false,
  onExpandChange,
  renderItem,
  getItemKey,
  className,
}: BulletListProps<T>): React.ReactElement {
  const { t } = useTranslation('common');

  // Controlled truncation - no internal state per pure presentation principle
  const isTruncated = maxVisible !== undefined && !expanded && items.length > maxVisible;
  const displayItems = isTruncated ? items.slice(0, maxVisible) : items;
  const remainingCount = maxVisible !== undefined ? items.length - maxVisible : 0;

  const listClassName = [
    'space-y-2',
    'text-sm leading-relaxed text-muted-foreground',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  const keyCounts = new Map<string, number>();

  return (
    <ul className={listClassName} data-bullet-list>
      {displayItems.map((item, index) => (
        <li
          key={(() => {
            const base = getItemKey
              ? getItemKey(item)
              : typeof item === 'string' || typeof item === 'number'
              ? String(item)
              : JSON.stringify(item);
            const count = keyCounts.get(base) ?? 0;
            keyCounts.set(base, count + 1);
            return `${base}:${count}`;
          })()}
          className="flex items-start gap-1 group"
        >
          <span
            aria-hidden="true"
            className="mt-1.5 flex h-2.5 w-2.5 shrink-0 items-center justify-center text-muted-foreground/60 transition-colors group-hover:text-muted-foreground"
          >
            •
          </span>
          <span className="min-w-0 flex-1 text-foreground/80">
            {renderItem ? renderItem(item, index) : String(item)}
          </span>
        </li>
      ))}
      {isTruncated && (
        <li className="flex items-center gap-3 pl-5">
          {onExpandChange ? (
            <button
              onClick={() => onExpandChange(true)}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted/50 hover:text-foreground"
            >
              <span className="text-primary">+{remainingCount}</span>{' '}
              <span>{t('more')}</span>
            </button>
          ) : (
            <span className="inline-flex items-center px-2 py-1 text-xs text-muted-foreground/60">
              +{remainingCount} {t('more')}
            </span>
          )}
        </li>
      )}
    </ul>
  );
}
