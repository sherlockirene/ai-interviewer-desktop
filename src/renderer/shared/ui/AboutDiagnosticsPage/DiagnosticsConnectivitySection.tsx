// DiagnosticsConnectivitySection renders connectivity checks and actions.
import type * as React from 'react';

import { cn } from 'renderer/shared/utils/cn';
import type {
  ConnectivityCheckItem,
  SystemStatus,
} from './AboutDiagnosticsPage';

interface DiagnosticsConnectivitySectionProps {
  title: string;
  emptyLabel: string;
  actionLabel: string;
  lastCheckedPrefix: string;
  checks: ConnectivityCheckItem[];
  statusToneMap: Record<SystemStatus, string>;
  statusLabelMap: Record<SystemStatus, string>;
  onRunConnectivityCheck: () => void;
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

const renderLastChecked = (
  lastCheckedPrefix: string,
  label?: string
) => {
  if (!label) {
    return null;
  }
  return (
    <span className="select-text text-xs text-muted-foreground">
      {lastCheckedPrefix} {label}
    </span>
  );
};

export const DiagnosticsConnectivitySection: React.FC<
  DiagnosticsConnectivitySectionProps
> = ({
  title,
  emptyLabel,
  actionLabel,
  lastCheckedPrefix,
  checks,
  statusToneMap,
  statusLabelMap,
  onRunConnectivityCheck,
}) => (
  <section className="rounded-lg border border-border/60 bg-card/70 p-4">
    <div className="flex items-center justify-between">
      <h2 className="select-text text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {title}
      </h2>
      <button
        type="button"
        onClick={onRunConnectivityCheck}
        className="rounded-sm border border-border/60 bg-muted/30 px-2 py-1 text-[length:var(--ui-font-size-11px)] text-foreground transition hover:bg-muted/50"
      >
        <span className="select-text">{actionLabel}</span>
      </button>
    </div>
    <div className="mt-3 space-y-3">
      {checks.length === 0 ? (
        <p className="select-text text-sm text-muted-foreground">
          {emptyLabel}
        </p>
      ) : (
        checks.map((check) => (
          <div
            key={check.id}
            className="rounded-md border border-border/60 bg-background/40 p-3"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span
                  className={cn(
                    'h-2 w-2 rounded-full',
                    statusToneMap[check.status]
                  )}
                />
                <span className="select-text text-sm text-foreground">
                  {check.label}
                </span>
              </div>
              <span className="select-text text-xs text-muted-foreground">
                {statusLabelMap[check.status]}
              </span>
            </div>
            <div className="mt-1 flex items-center justify-between">
              {renderDetail(check.detail)}
              {renderLastChecked(lastCheckedPrefix, check.lastCheckedLabel)}
            </div>
          </div>
        ))
      )}
    </div>
  </section>
);
