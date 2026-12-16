// Domain-aware provider merge/fallback orchestration helpers.
import type { ProviderSource } from 'renderer/store/settings/useSettingsStore';
import type {
  CapabilityDomain,
  DomainProviderSets,
  ProviderCapabilities,
} from './providerDomain';
import { EMPTY_DOMAIN_PROVIDER_SETS } from './providerDomain';
import { LOCAL_PROVIDER_IDS_BY_DOMAIN } from './providerDomainRegistry';

type DomainSelectionState = {
  selectedProvider: string | null;
  preferredSource: ProviderSource | null;
  rememberedProvider: string | null;
  rememberedSource: ProviderSource | null;
};

export type DomainSelectionResolution = {
  provider: string | null;
  source: ProviderSource | null;
  shouldShowFallbackHint: boolean;
};

const toSet = (items: string[]) => new Set(items);

export const mergeDomainProviders = (input: {
  current: DomainProviderSets;
  serverManaged: DomainProviderSets;
  byok: DomainProviderSets;
  resetToSnapshot?: boolean;
}): DomainProviderSets => {
  const merge = (domain: CapabilityDomain): string[] => {
    const next = new Set<string>();
    if (!input.resetToSnapshot) {
      for (const provider of input.current[domain]) {
        next.add(provider);
      }
    }
    // 中文：本地能力不在 Server/BYOK 快照中，重建可用集时仍必须保留。
    for (const provider of LOCAL_PROVIDER_IDS_BY_DOMAIN[domain] ?? []) {
      next.add(provider);
    }
    for (const provider of input.serverManaged[domain]) {
      next.add(provider);
    }
    for (const provider of input.byok[domain]) {
      next.add(provider);
    }
    return Array.from(next);
  };
  return {
    ai: merge('ai') as DomainProviderSets['ai'],
    embedding: merge('embedding') as DomainProviderSets['embedding'],
    stt: merge('stt') as DomainProviderSets['stt'],
    tts: [],
    ocr: merge('ocr'),
  };
};

export const deriveProviderCapabilities = (input: {
  domain: CapabilityDomain;
  providerId: string;
  byokProviders: DomainProviderSets;
  serverManagedProviders: DomainProviderSets;
}): ProviderCapabilities => {
  return {
    byok: input.byokProviders[input.domain].includes(input.providerId),
    server: input.serverManagedProviders[input.domain].includes(
      input.providerId
    ),
  };
};

export const resolveProviderOrigin = (input: {
  capabilities: ProviderCapabilities;
  preferredSource: ProviderSource;
}): ProviderSource | null => {
  if (input.preferredSource === 'server' && input.capabilities.server) {
    return 'server';
  }
  if (input.capabilities.byok) {
    return 'byok';
  }
  if (input.capabilities.server) {
    return 'server';
  }
  return null;
};

export const resolveDomainSelection = (input: {
  domain: CapabilityDomain;
  availableProviders: DomainProviderSets;
  byokProviders: DomainProviderSets;
  serverManagedProviders: DomainProviderSets;
  state: DomainSelectionState;
}): DomainSelectionResolution => {
  const availableSet = toSet(input.availableProviders[input.domain]);
  const byokSet = toSet(input.byokProviders[input.domain]);
  const serverSet = toSet(input.serverManagedProviders[input.domain]);

  const resolveCandidate = (
    provider: string | null,
    source: ProviderSource | null
  ): DomainSelectionResolution | null => {
    if (!provider || !source || !availableSet.has(provider)) {
      return null;
    }
    if (source === 'byok' && byokSet.has(provider)) {
      return {
        provider,
        source,
        shouldShowFallbackHint: false,
      };
    }
    if (source === 'server' && serverSet.has(provider)) {
      return {
        provider,
        source,
        shouldShowFallbackHint: false,
      };
    }
    return null;
  };

  const remembered = resolveCandidate(
    input.state.rememberedProvider,
    input.state.rememberedSource
  );
  if (remembered) {
    return remembered;
  }

  const selected = resolveCandidate(
    input.state.selectedProvider,
    input.state.preferredSource
  );
  if (selected) {
    return selected;
  }

  const firstServer = input.serverManagedProviders[input.domain][0] ?? null;
  if (firstServer && availableSet.has(firstServer)) {
    return {
      provider: firstServer,
      source: 'server',
      shouldShowFallbackHint: false,
    };
  }

  const firstByok = input.byokProviders[input.domain][0] ?? null;
  if (firstByok && availableSet.has(firstByok)) {
    return {
      provider: firstByok,
      source: 'byok',
      shouldShowFallbackHint: false,
    };
  }

  return {
    provider: null,
    source: null,
    shouldShowFallbackHint: true,
  };
};

export const emptyDomainProviderSets = (): DomainProviderSets => {
  return {
    ai: [...EMPTY_DOMAIN_PROVIDER_SETS.ai],
    embedding: [...EMPTY_DOMAIN_PROVIDER_SETS.embedding],
    stt: [...EMPTY_DOMAIN_PROVIDER_SETS.stt],
    tts: [],
    ocr: [...EMPTY_DOMAIN_PROVIDER_SETS.ocr],
  };
};
