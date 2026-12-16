/** 中文：设置验证唯一公共编排入口，目录、能力、重验及 Server 同步由内部职责模块提供。 */
import { useEffect, useMemo, useState } from 'react';
import {
  SettingsApplicationService,
  type SettingsProviderState,
} from 'renderer/application/domain/settings/SettingsApplicationService';
import { PreloadSettingsValidationFacade } from 'renderer/facade/domain/SettingsFacade';
import { INITIAL_VALIDATION_STATE } from 'renderer/features/settings/utils/settingsProviderState';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import type { AiProviderId } from 'shared/ai/types';
import type { AppErrorCode } from 'shared/appError';
import {
  BUILTIN_AI_PROVIDER_MANIFESTS,
  buildAiProviderRecord,
} from 'shared/providers';
import { persistByokSecretAfterValidation } from './provider/byokSecretsPersistence';
import { buildProviderValidationPresentation } from './provider/presentation';
import {
  resolveProviderByokSecretPayload,
  resolveProviderRuntimeConfig,
} from './provider/providerValidationPolicies';
import { resolveValidationApiKey } from './provider/resolveValidationApiKey';
import { isAiProviderSourceAllowed } from './provider/rules';
import { resolveSelectedByokCredentialIdentity } from './provider/selectedByokCredentialIdentity';
import { useModelProviderRevalidation } from './provider/useModelProviderRevalidation';
import { useProviderModelCapabilities } from './provider/useProviderModelCapabilities';
import { useProviderModelCatalog } from './provider/useProviderModelCatalog';
import { useProviderServerCatalogSync } from './provider/useProviderServerCatalogSync';
import { useProviderValidationEffects } from './provider/useProviderValidation.effects';
import { createValidateProviderRunner } from './provider/validateRunner';
import { useOllamaValidation } from './providers/useOllamaValidation';
import { useProviderRemoval } from './useProviderRemoval';

export { mergeAiProvidersForCatalog } from './provider/catalogSync';

export type {
  UseProviderValidationInput,
  ProviderValidationResult,
  ModelProviderRevalidationResult,
} from './providerValidationTypes';
import type {
  ProviderValidationResult,
  UseProviderValidationInput,
} from './providerValidationTypes';
/**
 * Provides AI provider validation handlers and derived provider state.
 */
export const useProviderValidation = (
  input: UseProviderValidationInput
): ProviderValidationResult => {
  const {
    aiAvailableProviders,
    aiServerManagedProviders,
    aiLastValidatedAt,
    providerRuntimeConfigs,
    providerServerBaseUrls,
    aiProviderSourceByDomain,
    capabilityModelCatalogs,
    setProviderRuntimeConfigField,
    setDomainProviderSource,
    setAiLastValidatedAt,
  } = input;
  const [providerState, setProviderState] = useState<SettingsProviderState>({
    validation: INITIAL_VALIDATION_STATE,
    validatedModels: buildAiProviderRecord<string[]>(() => []),
    lastValidatedAt: aiLastValidatedAt,
    availableProviders: [],
  });
  const validationFacade = useMemo(
    () => new PreloadSettingsValidationFacade(),
    []
  );
  const providerRuntimeConfigById = useMemo(() => {
    const providerIds = Array.from(
      new Set<AiProviderId>([
        ...Object.keys(providerRuntimeConfigs),
        ...aiAvailableProviders,
        ...aiServerManagedProviders,
      ] as AiProviderId[])
    );
    return providerIds.reduce(
      (map, providerId) => {
        map[providerId] = {
          ...resolveProviderRuntimeConfig(providerId, providerRuntimeConfigs),
          apiKey: '',
        };
        return map;
      },
      {} as Partial<
        Record<AiProviderId, { apiKey: string; baseUrl: string; model: string }>
      >
    );
  }, [providerRuntimeConfigs, aiAvailableProviders, aiServerManagedProviders]);
  const { syncProviderModelCapabilities, captureOllamaModelCapability } =
    useProviderModelCapabilities(input);
  const { syncProviderModelCatalog, refreshByokModelCatalog } =
    useProviderModelCatalog(
      input,
      providerRuntimeConfigById,
      validationFacade,
      syncProviderModelCapabilities
    );
  const revalidateModelProvider = useModelProviderRevalidation({
    providerRuntimeConfigById,
    validationFacade,
    syncProviderModelCatalog,
    syncProviderModelCapabilities,
  });
  const providerService = useMemo(
    () =>
      new SettingsApplicationService({
        validateProvider:
          validationFacade.validateProvider.bind(validationFacade),
        getAvailableProviders: () =>
          useSettingsStore.getState().aiAvailableProviders,
        getLastValidatedAt: () =>
          useSettingsStore.getState().aiLastValidatedAt as Record<
            AiProviderId,
            number | null
          >,
        setAvailableProviders: providers =>
          useSettingsStore.getState().setAiAvailableProviders(providers),
      }),
    [validationFacade]
  );

  const runProviderValidation = createValidateProviderRunner({
    providerService,
    setDomainProviderSource,
    setProviderModelCatalog: (
      providerId,
      source,
      modelCatalogsByDomain,
      credential
    ) =>
      syncProviderModelCatalog(
        providerId,
        modelCatalogsByDomain,
        source,
        credential
      ),
    resolveProviderSource: providerId =>
      aiProviderSourceByDomain[providerId] ?? 'byok',
    resolveProviderCredentialIdentity: (providerId, source) =>
      source === 'byok'
        ? (resolveSelectedByokCredentialIdentity(providerId) ?? null)
        : null,
    setProviderModelCapabilities: (
      providerId,
      source,
      capabilities,
      credential
    ) =>
      syncProviderModelCapabilities(
        providerId,
        capabilities,
        source,
        credential
      ),
    resolveByokSecretPayload: providerId =>
      resolveProviderByokSecretPayload(providerId, providerRuntimeConfigById),
    persistByokSecret: (providerId, secretPayload, meta) =>
      persistByokSecretAfterValidation({
        providerId,
        secretPayload,
        credentialId: meta?.credentialId,
        credentialLabel: meta?.label,
        operation: meta?.operation,
        secretsProfileId: meta?.secretsProfileId,
      }),
    providerRuntimeConfigs: providerRuntimeConfigById,
  });

  const validateProvider = async (
    id: string,
    options?: Parameters<typeof runProviderValidation>[1]
  ): Promise<{ ok: boolean; errorCode?: AppErrorCode }> => {
    const providerId = id as AiProviderId;
    const settings = useSettingsStore.getState();
    const selection = settings.capabilitySelectionByDomain.ai;
    const binding = selection
      ? settings.capabilityBindingsById[selection.bindingId]
      : undefined;
    const selectedBinding = binding?.domain === 'ai' ? binding : undefined;
    const isSelectedProvider = selectedBinding?.providerId === providerId;
    const source = options?.persistByok
      ? 'byok'
      : isSelectedProvider
        ? selectedBinding.source === 'byok'
          ? 'byok'
          : 'server'
        : (aiProviderSourceByDomain[providerId] ?? 'byok');
    const override = options?.configOverride?.[providerId];
    const hasExplicitApiKey = Object.prototype.hasOwnProperty.call(
      override ?? {},
      'apiKey'
    );
    const resolution = await resolveValidationApiKey({
      providerId,
      source,
      required:
        BUILTIN_AI_PROVIDER_MANIFESTS[providerId]?.requestPolicy
          .byokApiKeyRequired ?? false,
      explicitApiKey: {
        present: hasExplicitApiKey,
        value: override?.apiKey,
      },
      selectedBinding,
      activeProfileId: settings.byokActiveProfileId,
      api: window.App?.byokSecrets,
    });
    const configOverride = {
      ...options?.configOverride,
      [providerId]: {
        ...override,
        apiKey: resolution.status === 'resolved' ? resolution.apiKey : '',
      },
    };
    return runProviderValidation(id, { ...options, configOverride });
  };

  // Ollama validation using dedicated hook
  const { handleValidateOllama, validateOllamaModel } = useOllamaValidation({
    validateProvider,
    validationFacade,
    providerRuntimeConfigs: providerRuntimeConfigById,
    providerServerBaseUrls,
    aiProviderSourceByDomain,
    aiServerManagedProviders,
    captureModelCapabilitySink: captureOllamaModelCapability,
  });

  useEffect(() => {
    const unsubscribe = providerService.subscribe(setProviderState);
    providerService.syncFromSettings();
    return unsubscribe;
  }, [providerService]);

  useEffect(() => {
    providerService.syncFromSettings();
  }, [providerService, aiAvailableProviders]);

  useProviderValidationEffects({
    setAiLastValidatedAt,
    providerLastValidatedAt: providerState.lastValidatedAt,
  });

  useProviderServerCatalogSync({
    input,
    providerRuntimeConfigById,
    validationFacade,
    syncProviderModelCatalog,
    syncProviderModelCapabilities,
  });

  const { aiProviderOrigins, aiProviderSourceCapabilities } =
    buildProviderValidationPresentation({
      aiAvailableProviders,
      serverManagedProviders: aiServerManagedProviders,
      customLastValidatedAt: providerState.lastValidatedAt.ollama ?? null,
      aiProviderSource: aiProviderSourceByDomain,
    });

  // Derive availableProviders directly from aiAvailableProviders prop to ensure
  // immediate sync when the store changes (e.g., during logout cleanup).
  // This avoids the render delay caused by useEffect-based syncing.
  const derivedProviderState = useMemo(
    () => ({
      ...providerState,
      availableProviders: aiAvailableProviders,
    }),
    [providerState, aiAvailableProviders]
  );

  // Use dedicated hook for provider removal orchestration
  const { onAvailableProviderRemove } = useProviderRemoval({
    aiProviderSourceCapabilities,
    providerService,
    setProviderRuntimeConfigField,
    syncProviderAvailableModels: providerId =>
      syncProviderModelCatalog(providerId, {}, 'byok'),
  });

  return {
    providerState: derivedProviderState,
    capabilityModelCatalogs,
    validateProvider,
    handleValidateOllama,
    validateOllamaModel,
    refreshByokModelCatalog,
    revalidateModelProvider,
    onAvailableProviderRemove,
    onAiProviderSourceChange: (providerId, source, credentialId) => {
      if (
        !isAiProviderSourceAllowed({
          providerId,
          source,
          capabilities: aiProviderSourceCapabilities,
        })
      ) {
        return;
      }
      setDomainProviderSource('ai', providerId, source, credentialId);
    },
    aiProviderOrigins,
    aiProviderSourceCapabilities,
  };
};
