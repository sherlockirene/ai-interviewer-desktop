// Shared types and pure factories for preload AI validation registry.
import type { AiProviderValidationConfig } from 'shared/ai/types';
import type { AppError } from 'shared/appError';
import type { AuthModelCapabilities } from 'shared/auth/types';
import type { ModelCatalogsByDomain } from 'shared/capabilities/modelCatalog';
import type { AiSettingsSnapshot } from './aiConfig';

export type ProviderValidationResult = {
  ok: boolean;
  models?: string[];
  /** 中文：同一次模型发现按能力域拆分的可选模型目录。 */
  modelCatalogsByDomain?: ModelCatalogsByDomain;
  modelCapabilities?: AuthModelCapabilities;
  error?: AppError;
};

export type ValidationAdapter = {
  validate: (
    snapshot: AiSettingsSnapshot,
    config?: AiProviderValidationConfig
  ) => Promise<ProviderValidationResult>;
  listModels?: (
    snapshot: AiSettingsSnapshot,
    config?: AiProviderValidationConfig
  ) => Promise<ProviderValidationResult>;
  validateModel?: (
    snapshot: AiSettingsSnapshot,
    config?: AiProviderValidationConfig
  ) => Promise<{
    ok: boolean;
    /** 中文：单模型验证阶段发现的能力；未知时不返回。 */
    modelCapabilities?: AuthModelCapabilities;
    error?: AppError;
  }>;
};

export type ProviderValidationRegistryEntry<TProviderId extends string> = {
  providerId: TProviderId;
  adapter: ValidationAdapter;
};

export type ProviderValidationRegistryMap<TProviderId extends string> = Record<
  TProviderId,
  ValidationAdapter
>;

/**
 * 中文注释：通用验证 registry 工厂，仅负责去重和映射。
 */
export const createProviderValidationRegistry = <TProviderId extends string>(
  entries: ProviderValidationRegistryEntry<TProviderId>[]
): ProviderValidationRegistryMap<TProviderId> => {
  const registry = {} as ProviderValidationRegistryMap<TProviderId>;
  for (const entry of entries) {
    if (entry.providerId in registry) {
      throw new Error(
        `duplicate_provider_validation_registry:${entry.providerId}`
      );
    }
    registry[entry.providerId] = entry.adapter;
  }
  return registry;
};

/**
 * 中文注释：按 provider 列表 + adapter factory 构建 registry，避免手写 entry 数组。
 */
export const createProviderValidationRegistryFromProviderIds = <
  TProviderId extends string,
>(
  providerIds: readonly TProviderId[],
  createAdapter: (providerId: TProviderId) => ValidationAdapter
): ProviderValidationRegistryMap<TProviderId> =>
  createProviderValidationRegistry(
    providerIds.map(providerId => ({
      providerId,
      adapter: createAdapter(providerId),
    }))
  );
