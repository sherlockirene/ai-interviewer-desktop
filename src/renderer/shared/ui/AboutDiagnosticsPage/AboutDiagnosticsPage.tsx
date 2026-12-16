import { createI18nTextProxy } from 'i18n/proxyText';
// AboutDiagnosticsPage presents version and system health diagnostics.
import { Link } from 'react-router-dom';

import { DiagnosticsConnectivitySection } from './DiagnosticsConnectivitySection';
import { DiagnosticsProviderSection } from './DiagnosticsProviderSection';
import { DiagnosticsStorageSection } from './DiagnosticsStorageSection';

export type SystemStatus = 'ok' | 'warning' | 'error' | 'unknown';

export interface ProviderStatusItem {
  id: string;
  name: string;
  status: SystemStatus;
  detail?: string;
}

export interface MemoryStatusItem {
  label: string;
  status: SystemStatus;
  detail?: string;
}

export interface ConnectivityCheckItem {
  id: string;
  label: string;
  status: SystemStatus;
  detail?: string;
  lastCheckedLabel?: string;
}

export interface AboutDiagnosticsPageProps {
  appVersion: string;
  buildLabel: string;
  environmentLabel: string;
  providers: ProviderStatusItem[];
  memoryStatus: MemoryStatusItem[];
  connectivityChecks: ConnectivityCheckItem[];
  onRunConnectivityCheck: () => void;
  showNav?: boolean;
  isEmbedded?: boolean;
}

const ABOUT_DIAGNOSTICS_TEXT_FALLBACK = {
  title: 'About & Diagnostics',
  description: 'Review runtime status without triggering any AI requests.',
  sections: {
    about: 'About',
    providers: 'Provider Status',
    memory: 'Memory & Storage',
    connectivity: 'Connectivity',
  },
  labels: {
    version: 'Version',
    build: 'Build',
    environment: 'Environment',
    lastCheckedPrefix: 'Last checked:',
  },
  status: {
    ok: 'OK',
    warning: 'Warning',
    error: 'Error',
    unknown: 'Unknown',
  },
  empty: {
    providers: 'No providers configured yet.',
    memory: 'Memory status is unavailable.',
    connectivity: 'Connectivity checks are unavailable.',
  },
  actions: {
    runConnectivity: 'Run check',
  },
  nav: {
    interview: 'Interview',
    settings: 'Settings',
    about: 'About',
  },
};

const TEXT = createI18nTextProxy(
  'common',
  'aboutDiagnostics',
  ABOUT_DIAGNOSTICS_TEXT_FALLBACK
);

const statusToneMap: Record<SystemStatus, string> = {
  ok: 'bg-[var(--ui-status-success)]',
  warning: 'bg-muted-foreground/60',
  error: 'bg-destructive/80',
  unknown: 'bg-muted-foreground/40',
};

const statusLabelMap: Record<SystemStatus, string> = TEXT.status;

export function AboutDiagnosticsPage({
  appVersion,
  buildLabel,
  environmentLabel,
  providers,
  memoryStatus,
  connectivityChecks,
  onRunConnectivityCheck,
  showNav = true,
  isEmbedded = false,
}: AboutDiagnosticsPageProps) {
  const isWindowsWindow =
    typeof window !== 'undefined' && window.App?.runtime?.platform === 'win32';
  const layoutClass =
    isEmbedded || isWindowsWindow
      ? 'h-full w-full overflow-y-auto custom-scrollbar minimal bg-background p-4'
      : 'h-screen w-screen overflow-y-auto custom-scrollbar minimal bg-background p-6';
  return (
    <main className={layoutClass}>
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
        <header className="min-h-24">
          <h1 className="select-text text-lg font-semibold text-foreground">
            {TEXT.title}
          </h1>
          <p className="mt-1 select-text text-sm text-muted-foreground">
            {TEXT.description}
          </p>
          {showNav ? (
            <nav className="mt-4 flex items-center gap-2 text-xs text-muted-foreground">
              {[
                { to: '/', label: TEXT.nav.interview },
                { to: '/settings', label: TEXT.nav.settings },
                { to: '/about', label: TEXT.nav.about },
              ].map(item => (
                <Link
                  key={item.to}
                  to={item.to}
                  className="rounded-md border border-border/60 bg-muted/30 px-2 py-1 transition hover:bg-muted/50"
                >
                  <span className="select-text">{item.label}</span>
                </Link>
              ))}
            </nav>
          ) : null}
        </header>

        <section className="rounded-lg border border-border/60 bg-card/70 p-4">
          <h2 className="select-text text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {TEXT.sections.about}
          </h2>
          <div className="mt-3 grid gap-3 text-sm text-foreground">
            <div className="flex items-center justify-between">
              <span className="select-text text-muted-foreground">
                {TEXT.labels.version}
              </span>
              <span className="select-text">{appVersion}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="select-text text-muted-foreground">
                {TEXT.labels.build}
              </span>
              <span className="select-text">{buildLabel}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="select-text text-muted-foreground">
                {TEXT.labels.environment}
              </span>
              <span className="select-text">{environmentLabel}</span>
            </div>
          </div>
        </section>

        <DiagnosticsProviderSection
          title={TEXT.sections.providers}
          emptyLabel={TEXT.empty.providers}
          providers={providers}
          statusToneMap={statusToneMap}
          statusLabelMap={statusLabelMap}
        />

        <DiagnosticsStorageSection
          title={TEXT.sections.memory}
          emptyLabel={TEXT.empty.memory}
          memoryStatus={memoryStatus}
          statusToneMap={statusToneMap}
          statusLabelMap={statusLabelMap}
        />

        <DiagnosticsConnectivitySection
          title={TEXT.sections.connectivity}
          emptyLabel={TEXT.empty.connectivity}
          actionLabel={TEXT.actions.runConnectivity}
          lastCheckedPrefix={TEXT.labels.lastCheckedPrefix}
          checks={connectivityChecks}
          statusToneMap={statusToneMap}
          statusLabelMap={statusLabelMap}
          onRunConnectivityCheck={onRunConnectivityCheck}
        />
      </div>
    </main>
  );
}
