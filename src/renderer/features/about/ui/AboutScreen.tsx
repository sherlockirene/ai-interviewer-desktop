// AboutScreen wires diagnostics data into the AboutDiagnosticsPage UI.
import type * as React from 'react';

import { version, displayName } from '~/package.json';

import {
  AboutDiagnosticsPage,
  type ConnectivityCheckItem,
  type MemoryStatusItem,
  type ProviderStatusItem,
} from 'renderer/shared/ui/AboutDiagnosticsPage/AboutDiagnosticsPage';

// Single source of truth for version comes from package.json.
// Build and environment remain hardcoded per-platform until a
// build-time injection mechanism is in place.
const BUILD_DATA = {
  build: 'macOS (arm64)',
  environment: 'Development',
};

const PROVIDER_STATUS: ProviderStatusItem[] = [
  {
    id: 'openai',
    name: 'OpenAI',
    status: 'ok',
    detail: 'Key verified and ready.',
  },
  {
    id: 'anthropic',
    name: 'Anthropic',
    status: 'warning',
    detail: 'Key saved, verification pending.',
  },
  {
    id: 'ollama',
    name: 'Custom Provider',
    status: 'error',
    detail: 'Verification failed. Update API key.',
  },
];

const MEMORY_STATUS: MemoryStatusItem[] = [
  {
    label: 'Vector Store',
    status: 'ok',
    detail: 'Local index loaded. 142 items.',
  },
  {
    label: 'Context Cache',
    status: 'warning',
    detail: 'Recent cache is nearing limit.',
  },
];

const CONNECTIVITY_CHECKS: ConnectivityCheckItem[] = [
  {
    id: 'provider-ping',
    label: 'Provider Ping',
    status: 'ok',
    detail: 'Last response within 120ms.',
    lastCheckedLabel: '2 min ago',
  },
  {
    id: 'vector-store',
    label: 'Vector Store Reachability',
    status: 'unknown',
    detail: 'No recent checks performed.',
    lastCheckedLabel: 'Not checked',
  },
];

export type AboutScreenProps = {
  showNav?: boolean;
  isEmbedded?: boolean;
};

export const AboutScreen: React.FC<AboutScreenProps> = ({
  showNav = true,
  isEmbedded = false,
}) => {
  return (
    <div className="flex flex-col">
      {/* Branding header: logo + product name + version */}
      <section className="mb-4 flex items-center gap-4 rounded-lg border border-border/60 bg-card/70 p-4">
        <img
          src="/logo.png"
          alt={`${displayName} logo`}
          className="h-12 w-12 rounded-lg object-contain"
        />
        <div>
          <h2 className="select-text text-base font-semibold text-foreground">
            {displayName}
          </h2>
          <p className="select-text text-xs text-muted-foreground">
            v{version}
          </p>
        </div>
      </section>

      <AboutDiagnosticsPage
        appVersion={version}
        buildLabel={BUILD_DATA.build}
        environmentLabel={BUILD_DATA.environment}
        providers={PROVIDER_STATUS}
        memoryStatus={MEMORY_STATUS}
        connectivityChecks={CONNECTIVITY_CHECKS}
        onRunConnectivityCheck={() => undefined}
        showNav={showNav}
        isEmbedded={isEmbedded}
      />
    </div>
  );
};
