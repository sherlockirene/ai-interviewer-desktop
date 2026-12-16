// DiagnosticsStorageSection renders storage and memory status cards.
import type * as React from 'react';

import { cn } from 'renderer/shared/utils/cn';
import type {
  MemoryStatusItem,
  SystemStatus,
} from './AboutDiagnosticsPage';

interface DiagnosticsStorageSectionProps {
  title: string;
  emptyLabel: string;
  memoryStatus: MemoryStatusItem[];
  statusToneMap: Record<SystemStatus, string>;
  statusLabelMap: Record<SystemStatus, string>;
}

const renderDetail = (detail?: string) => {
  if (!detail) {
    return null;
  }
  return (
    <p className="mt-1 select-text text-xs text-muted-foreground">
      {detail}
    </p>
  );
};

export const DiagnosticsStorageSection: React.FC<
  DiagnosticsStorageSectionProps
> = ({ title, emptyLabel, memoryStatus, statusToneMap, statusLabelMap }) => (
  <section className="rounded-lg border border-border/60 bg-card/70 p-4">
    <h2 className="select-text text-xs font-semibold uppercase tracking-wide text-muted-foreground">
      {title}
    </h2>
    <div className="mt-3 space-y-3">
      {memoryStatus.length === 0 ? (
        <p className="select-text text-sm text-muted-foreground">
          {emptyLabel}
        </p>
      ) : (
        memoryStatus.map((item, index) => (
          <div
            key={`${item.label}-${index}`}
            className="rounded-md border border-border/60 bg-background/40 p-3"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span
                  className={cn(
                    'h-2 w-2 rounded-full',
                    statusToneMap[item.status]
                  )}
                />
                <span className="select-text text-sm text-foreground">
                  {item.label}
                </span>
              </div>
              <span className="select-text text-xs text-muted-foreground">
                {statusLabelMap[item.status]}
              </span>
            </div>
            {renderDetail(item.detail)}
          </div>
        ))
      )}
    </div>
  </section>
);
