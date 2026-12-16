// Ollama-specific validation logic for settings.
import { useCallback } from 'react';
import type { PreloadSettingsValidationFacade } from 'renderer/facade/domain/SettingsFacade';
import type { AiProviderId } from 'shared/ai/types';
import type { AppErrorCode } from 'shared/appError';
import type { AuthModelCapability } from 'shared/auth/types';
import { resolveProviderServerCatalogConfig } from '../provider/providerValidationPolicies';
import {
  type ByokPersistMeta,
  type OllamaModelValidationOptions,
  createValidateOllamaModelRunner,
} from '../provider/validateRunner';

type UseOllamaValidationInput = {
  // Validation dependencies
  validateProvider: (
    id: string,
    options?: {
      persistMeta?: ByokPersistMeta;
      persistByok?: boolean;
      configOverride?: Partial<
        Record<
          AiProviderId,
          Partial<{ apiKey: string; baseUrl: string; model: string }>
        >
      >;
      secretPayloadOverride?: Record<string, string>;
    }
  ) => Promise<{ ok: boolean; errorCode?: AppErrorCode }>;
  validationFacade: PreloadSettingsValidationFacade;
  providerRuntimeConfigs: Partial<
    Record<AiProviderId, { apiKey: string; baseUrl: string; model: string }>
  >;
  providerServerBaseUrls: Partial<Record<AiProviderId, string>>;
  aiProviderSourceByDomain: Partial<Record<AiProviderId, 'byok' | 'server'>>;
  aiServerManagedProviders: AiProviderId[];
  /** 中文：接收单模型验证发现的能力，并由上层按 Provider/来源保存。 */
  onModelCapability?: (model: string, capability: AuthModelCapability) => void;
  /** 中文：冻结单模型验证结果所属的凭据回写入口。 */
  captureModelCapabilitySink?: () => (
    model: string,
    capability: AuthModelCapability
  ) => void;
};

type UseOllamaValidationResult = {
  handleValidateOllama: (options?: {
    persistMeta?: ByokPersistMeta;
    configOverride?: Partial<
      Record<
        AiProviderId,
        Partial<{ apiKey: string; baseUrl: string; model: string }>
      >
    >;
    secretPayloadOverride?: Record<string, string>;
  }) => Promise<{ ok: boolean; errorCode?: AppErrorCode }>;
  validateOllamaModel: (
    model: string,
    options?: OllamaModelValidationOptions
  ) => Promise<{ ok: boolean; errorCode?: AppErrorCode }>;
};

/**
 * Hook for Ollama model capability validation.
 */
export const useOllamaValidation = (
  input: UseOllamaValidationInput
): UseOllamaValidationResult => {
  const resolveOllamaValidationConfig = useCallback(
    () =>
      resolveProviderServerCatalogConfig({
        providerId: 'ollama',
        providerRuntimeConfigs: input.providerRuntimeConfigs,
        providerServerBaseUrls: input.providerServerBaseUrls,
        aiProviderSource: input.aiProviderSourceByDomain,
        aiServerManagedProviders: input.aiServerManagedProviders,
      }),
    [
      input.providerRuntimeConfigs,
      input.providerServerBaseUrls,
      input.aiProviderSourceByDomain,
      input.aiServerManagedProviders,
    ]
  );

  const handleValidateOllama = useCallback(
    (options?: Parameters<typeof input.validateProvider>[1]) =>
      input.validateProvider('ollama', options),
    [input.validateProvider]
  );

  const validateOllamaModel = useCallback(
    createValidateOllamaModelRunner({
      validationFacade: input.validationFacade,
      resolveConfig: resolveOllamaValidationConfig,
      onModelCapability: input.onModelCapability,
      captureModelCapabilitySink: input.captureModelCapabilitySink,
    }),
    [
      input.validationFacade,
      resolveOllamaValidationConfig,
      input.onModelCapability,
      input.captureModelCapabilitySink,
    ]
  );

  return {
    handleValidateOllama,
    validateOllamaModel,
  };
};
