import {
  type AiModelCapabilitiesBySource,
  replaceModelCapabilitiesForSource,
} from 'shared/ai/modelCapabilities';
import type { AiProviderId } from 'shared/ai/types';
// AI Provider catalog synchronization logic.
import type { AuthProviderCatalogSnapshot } from 'shared/auth/types';
import { supportsClientAiServerSource } from 'shared/providers';
import { mergeServerProviders } from '../providerSelection';
import type { SettingsStore } from '../syncProviderCatalogTypes';

export type AiCatalogSyncInput = {
  catalog: AuthProviderCatalogSnapshot;
  settings: SettingsStore;
  getLatestSettings: () => SettingsStore;
  rememberedProvider?: string | null;
  rememberedSource?: 'byok' | 'server' | null;
  rememberedModel?: string | null;
};

export type AiCatalogSyncResult = {
  aiServerProviders: AiProviderId[];
  nextAiProviders: AiProviderId[];
  serverSyncedAt: number;
};

/**
 * Synchronizes AI provider catalog with settings.
 * Merges server-managed providers with current providers,
 * updates AI provider configurations and model lists.
 */
export const syncAiProviderCatalog = (
  input: AiCatalogSyncInput
): AiCatalogSyncResult => {
  const { catalog, settings, getLatestSettings } = input;
  const initialSettings = settings;

  const aiDomainCatalog = catalog.providersByDomain?.ai;
  const aiServerCatalog =
    aiDomainCatalog?.serverManagedProviders ?? catalog.aiProviders;

  const aiServerProviders = aiServerCatalog.filter(
    (provider): provider is AiProviderId =>
      supportsClientAiServerSource(provider)
  );

  const mergedAiProviders = mergeServerProviders({
    current: initialSettings.aiAvailableProviders,
    incoming: aiServerProviders,
  });

  // Include remembered BYOK provider if applicable
  const nextAiProviders = ((): AiProviderId[] => {
    if (input.rememberedSource !== 'byok') {
      return mergedAiProviders;
    }
    const provider = input.rememberedProvider?.trim();
    if (!provider || !input.rememberedModel?.trim()) {
      return mergedAiProviders;
    }
    if (
      aiDomainCatalog?.providers &&
      !aiDomainCatalog.providers.includes(provider)
    ) {
      return mergedAiProviders;
    }
    if (mergedAiProviders.includes(provider as AiProviderId)) {
      return mergedAiProviders;
    }
    return [...mergedAiProviders, provider as AiProviderId];
  })();

  // Update AI provider settings
  settings.setAiAvailableProviders(nextAiProviders);
  settings.setAiServerManagedProviders(aiServerProviders);
  settings.setDomainServerManagedProviders('ai', aiServerProviders);
  settings.setDomainServerManagedProviders('ocr', []);

  // Set server source for new AI providers (but don't overwrite existing byok source)
  for (const provider of aiServerProviders) {
    if (!initialSettings.aiAvailableProviders.includes(provider)) {
      const latestSettings = getLatestSettings();
      const existingSource = latestSettings.providerSourceByDomain.ai[provider];
      // Only set to server if there's no existing source (preserve byok)
      settings.setDomainProviderSource(
        'ai',
        provider,
        existingSource ?? 'server'
      );
    }
  }

  // Process Ollama server URL
  const ollamaServerUrl = catalog.aiProviderConfigs?.ollama?.url?.trim() ?? '';

  // Process reserve estimates
  const nextAiServerReserveEstimates = aiServerProviders.reduce<
    Partial<
      Record<
        AiProviderId,
        NonNullable<
          NonNullable<
            AuthProviderCatalogSnapshot['aiProviderConfigs']
          >['aliyun']
        >['reserveEstimate']
      >
    >
  >((nextState, providerId) => {
    const estimate =
      catalog.aiProviderConfigs?.[
        providerId as keyof NonNullable<
          AuthProviderCatalogSnapshot['aiProviderConfigs']
        >
      ]?.reserveEstimate;
    if (estimate) {
      nextState[providerId] = estimate;
    }
    return nextState;
  }, {});

  // Process reserve policies
  const nextAiServerReservePolicies = aiServerProviders.reduce<
    Partial<
      Record<
        AiProviderId,
        NonNullable<
          NonNullable<
            AuthProviderCatalogSnapshot['aiProviderConfigs']
          >['aliyun']
        >['reservePolicy']
      >
    >
  >((nextState, providerId) => {
    const reservePolicy =
      catalog.aiProviderConfigs?.[
        providerId as keyof NonNullable<
          AuthProviderCatalogSnapshot['aiProviderConfigs']
        >
      ]?.reservePolicy;
    if (reservePolicy) {
      nextState[providerId] = reservePolicy;
    }
    return nextState;
  }, {});

  // Process dual channel pricing providers
  const nextAiServerDualChannelPricingProviders = aiServerProviders.filter(
    providerId =>
      catalog.aiProviderConfigs?.[
        providerId as keyof NonNullable<
          AuthProviderCatalogSnapshot['aiProviderConfigs']
        >
      ]?.dualChannelPricing === true
  );

  settings.setOllamaServerBaseUrl(
    aiServerProviders.includes('ollama') ? ollamaServerUrl : ''
  );
  settings.setAiServerDualChannelPricingProviders(
    nextAiServerDualChannelPricingProviders
  );
  settings.setAiServerReserveEstimates(nextAiServerReserveEstimates);
  settings.setAiServerReservePolicies(nextAiServerReservePolicies);
  const previousServerProviders =
    initialSettings.aiServerManagedProviders ?? [];
  const serverProvidersToRefresh = Array.from(
    new Set([...previousServerProviders, ...aiServerProviders])
  );
  let nextModelCapabilities = (getLatestSettings()
    .aiModelCapabilitiesBySource ?? {}) as AiModelCapabilitiesBySource;
  for (const providerId of serverProvidersToRefresh) {
    const capabilities = aiServerProviders.includes(providerId)
      ? (aiDomainCatalog?.providerConfigs?.[providerId]?.modelCapabilities ??
        catalog.aiProviderConfigs?.[
          providerId as keyof NonNullable<
            AuthProviderCatalogSnapshot['aiProviderConfigs']
          >
        ]?.modelCapabilities)
      : undefined;
    nextModelCapabilities = replaceModelCapabilitiesForSource({
      current: nextModelCapabilities,
      providerId,
      source: 'server',
      capabilities: capabilities ?? null,
    });
  }
  settings.setAiModelCapabilitiesBySource(nextModelCapabilities);

  // Update last validated timestamps
  const serverSyncedAt = Date.now();
  if (aiServerProviders.length > 0) {
    const latestSettings = getLatestSettings();
    const nextAiLastValidatedAt = {
      ...latestSettings.aiLastValidatedAt,
    };
    for (const provider of aiServerProviders) {
      nextAiLastValidatedAt[provider] = serverSyncedAt;
    }
    settings.setAiLastValidatedAt(nextAiLastValidatedAt);
  }

  return {
    aiServerProviders,
    nextAiProviders,
    serverSyncedAt,
  };
};
