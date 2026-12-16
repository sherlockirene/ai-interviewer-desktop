// Embedding Provider catalog synchronization logic.
import type { AuthProviderCatalogSnapshot } from 'shared/auth/types';
import { filterProviderIdsByDomain } from 'shared/providers';
import { mergeServerProviders } from '../providerSelection';
import type { SettingsStore } from '../syncProviderCatalogTypes';

export type EmbeddingCatalogSyncInput = {
  catalog: AuthProviderCatalogSnapshot;
  settings: SettingsStore;
  rememberedProvider?: string | null;
  rememberedSource?: 'byok' | 'server' | null;
  rememberedModel?: string | null;
  aiServerProviders: string[];
};

export type EmbeddingCatalogSyncResult = {
  embeddingServerProviders: string[];
  nextEmbeddingProviders: string[];
  serverSyncedAt: number;
};

const includeRememberedByokProvider = (input: {
  providers: string[];
  rememberedProvider: string | null | undefined;
  rememberedSource: string | null | undefined;
  hasRequiredModel: boolean;
  domainProviders: string[] | undefined;
}): string[] => {
  if (input.rememberedSource !== 'byok') {
    return input.providers;
  }
  const provider = input.rememberedProvider?.trim();
  if (!provider || !input.hasRequiredModel) {
    return input.providers;
  }
  if (input.domainProviders && !input.domainProviders.includes(provider)) {
    return input.providers;
  }
  if (input.providers.includes(provider)) {
    return input.providers;
  }
  return [...input.providers, provider];
};

/**
 * Synchronizes Embedding provider catalog with settings.
 * Merges server-managed providers with current providers,
 * updates Embedding provider configurations and model lists.
 */
export const syncEmbeddingProviderCatalog = (
  input: EmbeddingCatalogSyncInput
): EmbeddingCatalogSyncResult => {
  const { catalog, settings, aiServerProviders } = input;
  const initialSettings = settings;

  const embeddingDomainCatalog = catalog.providersByDomain?.embedding;
  const embeddingServerCatalog = embeddingDomainCatalog?.serverManagedProviders;

  const embeddingServerProviders = filterProviderIdsByDomain(
    'embedding',
    embeddingServerCatalog ?? aiServerProviders
  );

  for (const provider of initialSettings.serverManagedProvidersByDomain
    .embedding) {
    if (!embeddingServerProviders.includes(provider)) {
      settings.setCapabilityModelCatalog('embedding', provider, 'server', []);
    }
  }

  const mergedEmbeddingProviders = mergeServerProviders({
    current: initialSettings.availableProvidersByDomain.embedding,
    incoming: embeddingServerProviders,
  });

  // Include remembered BYOK provider if applicable
  const nextEmbeddingProviders = includeRememberedByokProvider({
    providers: mergedEmbeddingProviders,
    rememberedProvider: input.rememberedProvider,
    rememberedSource: input.rememberedSource,
    hasRequiredModel: Boolean(input.rememberedModel?.trim()),
    domainProviders: embeddingDomainCatalog?.providers,
  });

  // Update Embedding provider settings
  settings.setDomainAvailableProviders('embedding', nextEmbeddingProviders);
  settings.setDomainServerManagedProviders(
    'embedding',
    embeddingServerProviders
  );

  // Process Embedding provider configs
  for (const provider of embeddingServerProviders) {
    const providerConfig = embeddingDomainCatalog?.providerConfigs?.[provider];
    // Sync provider URL to store
    const providerUrl = providerConfig?.url;
    if (providerUrl) {
      settings.setProviderRuntimeConfigField(provider, 'baseUrl', providerUrl);
    }
    if (Array.isArray(providerConfig?.allowedModels)) {
      settings.setCapabilityModelCatalog(
        'embedding',
        provider,
        'server',
        providerConfig.allowedModels
      );
    }
  }

  // Update last validated timestamps
  const serverSyncedAt = Date.now();
  if (embeddingServerProviders.length > 0) {
    for (const provider of embeddingServerProviders) {
      settings.setDomainLastValidatedAt('embedding', provider, serverSyncedAt);
    }
  }

  return {
    embeddingServerProviders,
    nextEmbeddingProviders,
    serverSyncedAt,
  };
};
