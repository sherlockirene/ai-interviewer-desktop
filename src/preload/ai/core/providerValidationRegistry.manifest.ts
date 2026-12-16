// Manifest-driven validation adapter derivation for preload AI providers.
import type {
  AiProviderValidationConfig,
  AiRuntimeProviderId,
  BuiltinAiProviderId,
} from 'shared/ai/types';
import type { AppError } from 'shared/appError';
import {
  BUILTIN_AI_PROVIDER_IDS,
  BUILTIN_AI_PROVIDER_MANIFESTS,
  resolveBuiltinAiProviderManifest,
} from 'shared/providers';
import type { ProviderRuntimeAdapter } from 'shared/providers/adapter';
import { discoverProviderModelDomains } from './providerDomainDiscovery';

import { PROVIDER_MODULES } from 'lib/ai/providers/__registry__';
import {
  type ProviderModelListStrategy,
  type RuntimeProviderValidationConfig,
  listProviderModels,
  resolveDashScopeModels,
  resolveOllamaModels,
  resolveOpenAiStyleModels,
  validateProviderModelByList,
  withProviderModelOperation,
} from '../aiValidation';
import { resolveRuntimeProviderConfig } from './aiConfig';
import type { AiSettingsSnapshot } from './aiConfig';
import { createProviderError } from './providerError';
import {
  type ProviderValidationRegistryMap,
  type ValidationAdapter,
  createProviderValidationRegistryFromProviderIds,
} from './providerValidationRegistry.shared';

const resolveProviderOverride = (
  providerId: AiRuntimeProviderId,
  config?: AiProviderValidationConfig
) => ({
  apiKey: config?.providerConfigs?.[providerId]?.apiKey,
  baseUrl: config?.providerConfigs?.[providerId]?.baseUrl,
  model: config?.providerConfigs?.[providerId]?.model,
});

const resolveConfigByProvider = (
  providerId: AiRuntimeProviderId,
  snapshot: AiSettingsSnapshot,
  config?: AiProviderValidationConfig
) =>
  resolveRuntimeProviderConfig(
    snapshot,
    providerId,
    resolveProviderOverride(providerId, config)
  );

const toBuiltinProviderId = (
  providerId: AiRuntimeProviderId
): BuiltinAiProviderId => providerId as BuiltinAiProviderId;

const resolveOllamaHeaders = (
  apiKey: string
): Record<string, string> | undefined => {
  if (!apiKey) {
    return undefined;
  }
  return {
    Authorization: `Bearer ${apiKey}`,
  };
};

const resolveModelsByStrategy = (
  strategy: 'openai' | 'ollama' | 'dashscope' | undefined
): ((payload: unknown) => string[]) => {
  if (strategy === 'ollama') {
    return resolveOllamaModels;
  }
  if (strategy === 'dashscope') {
    return resolveDashScopeModels;
  }
  return resolveOpenAiStyleModels;
};

const buildResolveHeaders = (
  authScheme: 'bearer' | 'optional-bearer' | 'anthropic' | undefined
): ProviderModelListStrategy['resolveHeaders'] => {
  return (config: RuntimeProviderValidationConfig) => {
    if (authScheme === 'anthropic') {
      return {
        'x-api-key': config.apiKey,
        'anthropic-version': '2023-06-01',
      };
    }
    if (authScheme === 'optional-bearer') {
      return resolveOllamaHeaders(config.apiKey);
    }
    return {
      Authorization: `Bearer ${config.apiKey}`,
    };
  };
};

const buildManifestValidationErrorMapper = (
  providerId: AiRuntimeProviderId
): ((error: unknown) => AppError) => {
  const manifest = resolveBuiltinAiProviderManifest(
    toBuiltinProviderId(providerId)
  );
  // Handle missing manifest during migration
  if (!manifest) {
    return error => {
      if (error instanceof Error && error.name === 'AbortError') {
        return { code: 'retryable', reason: 'cancelled' };
      }
      return createProviderError('fatal');
    };
  }
  return error => {
    if (error instanceof Error && error.name === 'AbortError') {
      return { code: 'retryable', reason: 'cancelled' };
    }
    const status =
      typeof error === 'object' && error && 'status' in error
        ? (error as { status?: unknown }).status
        : undefined;
    if (typeof status !== 'number') {
      return createProviderError('retryable');
    }
    const errorCode =
      status === 401
        ? manifest.errorMapper[401]
        : status === 403
          ? manifest.errorMapper[403]
          : status === 429
            ? manifest.errorMapper[429]
            : manifest.errorMapper.default(status, null);
    return createProviderError(errorCode, status === 429 ? 'rate_limited' : undefined);
  };
};

const deriveModelListStrategyFromManifest = (
  providerId: AiRuntimeProviderId
): ProviderModelListStrategy => {
  const manifest = BUILTIN_AI_PROVIDER_MANIFESTS[providerId];
  if (!manifest) {
    throw new Error(`missing_manifest_for_provider:${providerId}`);
  }
  const listModelsConfig = manifest.validationAdapter.listModels;
  const endpointPath = listModelsConfig?.endpoint ?? '/models';
  const capabilityDiscovery = listModelsConfig?.capabilityDiscovery;
  const modelDomains = manifest.domains.filter(
    (domain): domain is 'ai' | 'embedding' | 'tts' =>
      domain === 'ai' || domain === 'embedding' || domain === 'tts'
  );
  if (modelDomains.length > 1 && !listModelsConfig?.modelCatalogResolver) {
    throw new Error(`missing_model_catalog_resolver:${providerId}`);
  }
  let capabilityDiscoveryAdapter: ProviderModelListStrategy['capabilityDiscoveryAdapter'];
  if (capabilityDiscovery === 'provider_adapter') {
    const providerModule = PROVIDER_MODULES[
      providerId as keyof typeof PROVIDER_MODULES
    ] as ProviderRuntimeAdapter | undefined;
    if (typeof providerModule?.discoverModelCapabilities !== 'function') {
      throw new Error(`missing_model_capability_adapter:${providerId}`);
    }
    capabilityDiscoveryAdapter = providerModule.discoverModelCapabilities;
  }

  return {
    endpointPath,
    mapError: buildManifestValidationErrorMapper(providerId),
    resolveHeaders: buildResolveHeaders(listModelsConfig?.authScheme),
    resolveModels: resolveModelsByStrategy(listModelsConfig?.modelResolver),
    modelResolver: listModelsConfig?.modelResolver,
    modelCatalogResolver: listModelsConfig?.modelCatalogResolver,
    pagination: listModelsConfig?.pagination,
    queryParams: listModelsConfig?.queryParams,
    queryParamsByDomain: listModelsConfig?.queryParamsByDomain,
    modelDomains,
    ttsServices: manifest.ttsServices,
    requireApiKey: manifest.requestPolicy.byokApiKeyRequired,
    capabilityDiscovery,
    capabilityDiscoveryAdapter,
  };
};

const createValidationAdapterByProviderId = (
  providerId: AiRuntimeProviderId
): ValidationAdapter => {
  const manifest = resolveBuiltinAiProviderManifest(
    toBuiltinProviderId(providerId)
  );
  if (!manifest) {
    throw new Error(`missing_manifest_for_provider:${providerId}`);
  }
  const listModelsConfig = manifest.validationAdapter.listModels;
  if (!listModelsConfig?.supported) {
    throw new Error(`missing_provider_validation_strategy:${providerId}`);
  }
  const strategy = deriveModelListStrategyFromManifest(providerId);
  return {
    validate: async (snapshot, config) => {
      const runtimeConfig = resolveConfigByProvider(
        providerId,
        snapshot,
        config
      );
      return withProviderModelOperation({
        operation: async signal => {
          const result = await discoverProviderModelDomains({
            domain: config?.modelDomain,
            strategy,
            list: scopedStrategy =>
              listProviderModels({
                config: runtimeConfig,
                strategy: scopedStrategy,
                signal,
              }),
          });
          return result.ok && !result.models?.length
            ? {
                ok: false,
                error: createProviderError('provider_not_configured'),
              }
            : result;
        },
      });
    },
    listModels: async (snapshot, config) => {
      const runtimeConfig = resolveConfigByProvider(
        providerId,
        snapshot,
        config
      );
      return withProviderModelOperation({
        operation: async signal => {
          return discoverProviderModelDomains({
            domain: config?.modelDomain,
            strategy,
            list: scopedStrategy =>
              listProviderModels({
                config: runtimeConfig,
                strategy: scopedStrategy,
                signal,
              }),
          });
        },
      });
    },
    validateModel:
      manifest.validationAdapter.validateModel?.supported &&
      manifest.validationAdapter.validateModel.strategy === 'model_list'
        ? async (snapshot, config) =>
            validateProviderModelByList({
              config: resolveConfigByProvider(providerId, snapshot, config),
              strategy,
            })
        : undefined,
  };
};

const PROVIDER_VALIDATION_REGISTRY =
  createProviderValidationRegistryFromProviderIds<AiRuntimeProviderId>(
    BUILTIN_AI_PROVIDER_IDS,
    providerId => createValidationAdapterByProviderId(providerId)
  );

export const resolveProviderValidationAdapter = (
  providerId: AiRuntimeProviderId
): ValidationAdapter => PROVIDER_VALIDATION_REGISTRY[providerId];

export const getBuiltinProviderValidationRegistry =
  (): ProviderValidationRegistryMap<AiRuntimeProviderId> =>
    PROVIDER_VALIDATION_REGISTRY;
