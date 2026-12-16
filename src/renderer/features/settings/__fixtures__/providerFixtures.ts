// Provider fixtures builders for test composition.
// Use these builders to avoid hardcoded provider objects in tests.
import { buildAiProviderRecord } from 'renderer/store/settings/settingsProviderCatalog';
import type { ProviderSource } from 'renderer/store/settings/useSettingsStore';
import type { AppErrorCode } from 'shared/appError';

/**
 * Creates empty AI model options record for tests.
 */
export const createEmptyAiModelOptions = () =>
  buildAiProviderRecord<string[]>(() => []);

/**
 * Creates AI provider origins record for tests.
 */
export const createEmptyAiProviderOrigins = () =>
  buildAiProviderRecord<ProviderSource | 'server' | null>(() => null);

/**
 * Creates AI provider source capabilities record for tests.
 */
export const createEmptyAiProviderSourceCapabilities = () =>
  buildAiProviderRecord<{ byok: boolean; server: boolean }>(() => ({
    byok: true,
    server: false,
  }));

/**
 * Creates AI provider selected models record for tests.
 */
export const createEmptyAiSelectedModels = () =>
  buildAiProviderRecord<string>(() => '');

/**
 * Creates AI provider last validated at record for tests.
 */
export const createEmptyAiLastValidatedAt = () =>
  buildAiProviderRecord<number | null>(() => null);

/**
 * Creates AI provider errors record for tests.
 */
export const createEmptyAiProviderErrors = () =>
  buildAiProviderRecord<AppErrorCode | null>(() => null);
