// Unified settings validation hook combining AI and STT validation.
import { useMemo, useState } from 'react';
import { getRuntimeCapabilityAvailabilitySnapshot } from 'renderer/application/runtime/factories/capabilityAvailability';
import type { ProviderSource } from 'renderer/store/settings/useSettingsStore';
import type { AiProviderId } from 'shared/ai/types';
import { STT_PROVIDER_CAPABILITIES } from 'shared/stt/providerCapabilities';
import type { SttProviderId } from 'shared/stt/types';
import { useProviderValidation } from '../../validation/useProviderValidation';
import { useSttValidation } from '../../validation/useSttValidation';
import { useSettingsSelectors } from '../selectors/useSettingsSelectors';

type ProviderRuntimeConfigs = Partial<
  Record<AiProviderId, { baseUrl: string; model: string }>
>;

type ValidationWiringResult = {
  providerValidation: ReturnType<typeof useProviderValidation>;
  sttValidation: ReturnType<typeof useSttValidation>;
};

const buildSttLastValidatedAtSnapshot = (
  /** 中文：设置页保存的各 Provider 最近验证时间；未验证统一为 null。 */
  lastValidatedAt: Partial<Record<string, number | null>>
): Record<SttProviderId, number | null> =>
  Object.fromEntries(
    (Object.keys(STT_PROVIDER_CAPABILITIES) as SttProviderId[]).map(
      providerId => [providerId, lastValidatedAt[providerId] ?? null]
    )
  ) as Record<SttProviderId, number | null>;

/**
 * Unified hook for settings validation combining AI provider and STT validation.
 * Automatically derives validation inputs from settings selectors.
 */
export const useSettingsValidation = (): ValidationWiringResult => {
  /** 中文：OpenAI STT 验证临时恢复出的密钥，只在 Hook 内存中保留。 */
  const [openAiSttApiKey, setOpenAiSttApiKey] = useState('');
  const {
    aiAvailableProviders,
    aiServerManagedProviders,
    aiLastValidatedAt,
    ollamaServerBaseUrl,
    providerSourceByDomain,
    capabilityModelCatalogs,
    aiModelCapabilitiesBySource,
    setProviderRuntimeConfigField,
    setCapabilityModelCatalog,
    setAiModelCapabilitiesBySource,
    setDomainProviderSource,
    setDomainProviderHealth,
    setAiLastValidatedAt,
    activeSttProvider,
    activeSttSource,
    capabilitySelectionByDomain,
    availableProvidersByDomain,
    sttLastValidatedAt,
    tencentAsrAppId,
    tencentAsrSecretId,
    tencentAsrSecretKey,
    setDomainAvailableProviders,
    clearCapabilitySelection,
    setSttLastValidatedAt,
    upsertCapabilityBinding,
    removeCapabilityBindingsById,
    capabilityBindingsById,
    setTencentAsrAppId,
    setTencentAsrSecretId,
    setTencentAsrSecretKey,
    currentOpenAiBaseUrl,
    currentOpenAiModel,
    currentClaudeModel,
    currentOllamaBaseUrl,
    currentOllamaModel,
  } = useSettingsSelectors();

  // 中文：校验只接收能力域快照；Store 不再暴露 STT 顶层 Provider 镜像。
  const sttAvailableProviders =
    availableProvidersByDomain.stt as SttProviderId[];
  const selectedSttBinding = capabilitySelectionByDomain.stt
    ? capabilityBindingsById[capabilitySelectionByDomain.stt.bindingId]
    : undefined;

  const runtimeCapabilitySnapshot = getRuntimeCapabilityAvailabilitySnapshot();
  const runtimeSttServiceKeysSignature =
    runtimeCapabilitySnapshot?.sttServiceKeys.join('\u0000') ?? '';
  const runtimeSttServiceKeys = useMemo(
    () => runtimeCapabilitySnapshot?.sttServiceKeys ?? [],
    [runtimeSttServiceKeysSignature]
  );

  // Build provider runtime configs from derived state
  const providerRuntimeConfigs: ProviderRuntimeConfigs = useMemo(
    () => ({
      openai: {
        baseUrl: currentOpenAiBaseUrl,
        model: currentOpenAiModel,
      },
      ollama: {
        baseUrl: currentOllamaBaseUrl,
        model: currentOllamaModel,
      },
      claude: {
        baseUrl: '',
        model: currentClaudeModel,
      },
    }),
    [
      currentOpenAiBaseUrl,
      currentOpenAiModel,
      currentOllamaBaseUrl,
      currentOllamaModel,
      currentClaudeModel,
    ]
  );

  // Build provider server base URLs
  const providerServerBaseUrls = useMemo(
    () => ({
      ollama: ollamaServerBaseUrl,
    }),
    [ollamaServerBaseUrl]
  );

  // 中文：按能力目录生成 STT 验证时间快照，Server/local Provider 不需要伪造验证记录。
  const sttLastValidatedAtRecord = useMemo(
    () => buildSttLastValidatedAtSnapshot(sttLastValidatedAt),
    [sttLastValidatedAt]
  );

  const sttCredentialsByProvider = useMemo(
    () => ({
      /** 中文：OpenAI STT 复用 AI Provider 已保存的 API Key。 */
      openai: { apiKey: openAiSttApiKey },
      /** 中文：Tencent 两个 Service 共享一次输入的凭据表单。 */
      'tencent-asr': {
        appId: tencentAsrAppId,
        secretId: tencentAsrSecretId,
        secretKey: tencentAsrSecretKey,
      },
    }),
    [tencentAsrAppId, tencentAsrSecretId, tencentAsrSecretKey, openAiSttApiKey]
  );

  const providerValidation = useProviderValidation({
    aiAvailableProviders,
    aiServerManagedProviders,
    aiLastValidatedAt,
    providerRuntimeConfigs,
    providerServerBaseUrls,
    aiProviderSourceByDomain: providerSourceByDomain.ai as Partial<
      Record<AiProviderId, ProviderSource>
    >,
    capabilityModelCatalogs,
    aiModelCapabilitiesBySource,
    setProviderRuntimeConfigField,
    setCapabilityModelCatalog,
    setAiModelCapabilitiesBySource,
    setDomainProviderSource: (
      domain: 'ai',
      providerId: AiProviderId,
      source: ProviderSource,
      /** 中文：BYOK 来源切换时冻结设置页当前选中的已验证凭据 ID。 */
      credentialId?: string
    ) => setDomainProviderSource(domain, providerId, source, credentialId),
    setAiLastValidatedAt,
  });

  const sttValidation = useSttValidation({
    sttProvider: activeSttProvider,
    sttAvailableProviders,
    sttLastValidatedAt: sttLastValidatedAtRecord,
    credentialsByProvider: sttCredentialsByProvider,
    setRestoredCredentialsByProvider: (providerId, credentials) => {
      const setters: Record<string, Record<string, (value: string) => void>> = {
        /** 中文：OpenAI STT 只在 Hook 内存中暂存安全存储恢复的 API Key。 */
        openai: {
          apiKey: setOpenAiSttApiKey,
        },
        /** 中文：当前 Tencent 表单的三个字段共享同一安全凭据档案。 */
        'tencent-asr': {
          appId: setTencentAsrAppId,
          secretId: setTencentAsrSecretId,
          secretKey: setTencentAsrSecretKey,
        },
      };
      for (const [field, value] of Object.entries(credentials)) {
        const setter = setters[providerId]?.[field];
        if (setter && typeof value === 'string') {
          setter(value);
        }
      }
    },
    /** 中文：当前 STT 来源只从正式 Binding 派生，不按 Provider 猜测。 */
    selectedSttSource: activeSttSource,
    /** 中文：从设置唯一真相源传递选中档案，恢复时不猜 default。 */
    selectedSttSecretsProfileId:
      selectedSttBinding?.source === 'byok'
        ? (selectedSttBinding.secretsProfileId ?? null)
        : null,
    /** 中文：从正式 Binding 传递具体凭据 ID，重验不读取最近使用项。 */
    selectedSttCredentialId:
      selectedSttBinding?.source === 'byok'
        ? (selectedSttBinding.credentialId ?? null)
        : null,
    /** 中文：从正式 Binding 传递具体 Service，按其声明恢复必需字段。 */
    selectedSttServiceId: selectedSttBinding?.serviceId ?? null,
    /** 中文：凭据恢复信任具体 Service Binding，不依赖 Provider 级时间戳镜像。 */
    selectedSttBindingValidation: selectedSttBinding?.validation ?? null,
    capabilityBindingsById,
    removeCapabilityBindingsById,
    runtimeSttServiceKeys,
    tencentAppId: tencentAsrAppId,
    tencentSecretId: tencentAsrSecretId,
    tencentSecretKey: tencentAsrSecretKey,
    setAvailableProviders: providers =>
      setDomainAvailableProviders('stt', providers),
    clearCapabilitySelection: () => clearCapabilitySelection('stt'),
    setDomainProviderHealth: (
      domain: 'stt',
      providerId: SttProviderId,
      value
    ) => setDomainProviderHealth(domain, providerId, value),
    upsertCapabilityBinding,
    setSttLastValidatedAt,
    setTencentAppId: setTencentAsrAppId,
    setTencentSecretId: setTencentAsrSecretId,
    setTencentSecretKey: setTencentAsrSecretKey,
  });

  return {
    providerValidation,
    sttValidation,
  };
};

/**
 * Legacy hook name for backward compatibility.
 * @deprecated Use useSettingsValidation instead.
 */
export const useSettingCoreValidationWiring = useSettingsValidation;
