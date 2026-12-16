// DiagnosticsProviderSection renders provider status cards.
import type * as React from 'react';

import { cn } from 'renderer/shared/utils/cn';
import type {
  ProviderStatusItem,
  SystemStatus,
} from './AboutDiagnosticsPage';

interface DiagnosticsProviderSectionProps {
  title: string;
  emptyLabel: string;
  providers: ProviderStatusItem[];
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

export const DiagnosticsProviderSection: React.FC<
  DiagnosticsProviderSectionProps
> = ({ title, emptyLabel, providers, statusToneMap, statusLabelMap }) => (
  <section className="rounded-lg border border-border/60 bg-card/70 p-4">
    <h2 className="select-text text-xs font-semibold uppercase tracking-wide text-muted-foreground">
      {title}
    </h2>
    <div className="mt-3 space-y-3">
      {providers.length === 0 ? (
        <p className="select-text text-sm text-muted-foreground">
          {emptyLabel}
        </p>
      ) : (
        providers.map((provider) => (
          <div
            key={provider.id}
            className="rounded-md border border-border/60 bg-background/40 p-3"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span
                  className={cn(
                    'h-2 w-2 rounded-full',
                    statusToneMap[provider.status]
                  )}
                />
                <span className="select-text text-sm text-foreground">
                  {provider.name}
                </span>
              </div>
              <span className="select-text text-xs text-muted-foreground">
                {statusLabelMap[provider.status]}
              </span>
            </div>
            {renderDetail(provider.detail)}
          </div>
        ))
      )}
    </div>
  </section>
);
