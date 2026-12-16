// Provider catalog for dynamic state generation.
// Drives store initialization and test fixtures without hardcoded provider lists.
import { listProviderIdsByDomain } from 'shared/providers';

export type ProviderCatalog = {
  ai: string[];
  embedding: string[];
  stt: string[];
  tts: string[];
  ocr: string[];
};

/**
 * Builds provider catalog from manifests.
 * This is the single source of truth for available providers.
 */
export const buildProviderCatalog = (): ProviderCatalog => ({
  ai: listProviderIdsByDomain('ai'),
  embedding: listProviderIdsByDomain('embedding'),
  stt: listProviderIdsByDomain('stt'),
  tts: [],
  ocr: listProviderIdsByDomain('ocr'),
});

/**
 * Builds provider state from catalog.
 * Used for store initialization and test fixtures.
 */
export const buildProviderStateFromCatalog = <T>(
  catalog: ProviderCatalog,
  domain: keyof ProviderCatalog,
  valueFactory: (providerId: string) => T
): Record<string, T> => {
  const result: Record<string, T> = {};
  for (const providerId of catalog[domain]) {
    result[providerId] = valueFactory(providerId);
  }
  return result;
};

/**
 * Ensures provider state has all required keys.
 * Fills missing keys with default values.
 */
export const ensureProviderState = <T>(
  currentState: Partial<Record<string, T>> | undefined,
  providerIds: string[],
  defaultValueFactory: (providerId: string) => T
): Record<string, T> => {
  const result: Record<string, T> = {};
  for (const providerId of providerIds) {
    result[providerId] =
      currentState?.[providerId] ?? defaultValueFactory(providerId);
  }
  return result;
};

/**
 * Helper to build AI provider record from catalog.
 */
export const buildAiProviderRecord = <T>(
  valueFactory: (providerId: string) => T
): Record<string, T> => {
  const catalog = buildProviderCatalog();
  return buildProviderStateFromCatalog(catalog, 'ai', valueFactory);
};
