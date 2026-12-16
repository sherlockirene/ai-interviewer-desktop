import type { DomainProviderSets } from 'renderer/features/settings/model/providerDomain';
import type { ByokAddFieldBindingKey } from 'renderer/features/settings/model/settingsProviderUiRegistry';
import type {
  EmbeddingProviderId,
  ProviderSource,
} from 'renderer/store/settings/useSettingsStore';
// Capability binding composition for settings core (BYOK/source/errors/callbacks).
import type { AiProviderId } from 'shared/ai/types';
import type {
  CapabilityBinding,
  CapabilitySelection,
} from 'shared/capabilities/capabilitySelection';
import { normalizeDashScopeNativeBaseUrl } from 'shared/providers/dashScopeBaseUrl';
import type { ProviderValidationResult } from '../../validation/useProviderValidation';
import { buildByokAddFieldValues } from './settingsCore.byokFieldValue';
import { useSettingCoreByokSync } from './settingsCore.byokSync';
import { createSttSelectionBindings } from './settingsCore.sttBindings';
import {
  createByokAddBindings,
  createByokProfileBindings,
  createEmbeddingSourceBindings,
} from './settingsCore.viewBindings';
import { mapSelectedAiModelErrors } from './useSettingScreenState.mappers';

type UseSettingCoreCapabilityBindingsInput = {
  persistedActiveProfileId: string;
  onPersistActiveProfileIdChange: (value: string) => void;
  byokKeysRefreshNonce: number;
  bumpByokKeysRefreshNonce: () => void;
  availableProvidersByDomain: DomainProviderSets;
  serverManagedProvidersByDomain: DomainProviderSets;
  activeEmbeddingProvider: EmbeddingProviderId | null;
  /** 中文：设置 Store 中 AI 与 Embedding 的来源偏好快照。 */
  providerSourceByDomain: {
    ai: Partial<Record<AiProviderId, ProviderSource>>;
    embedding: Partial<Record<EmbeddingProviderId, ProviderSource>>;
  };
  setDomainAvailableProviders: (
    domain: keyof DomainProviderSets,
    providers: string[]
  ) => void;
  setEmbeddingModel: (value: string) => void;
  setDomainProviderSource: (
    domain: 'embedding',
    providerId: string,
    source: ProviderSource,
    /** 中文：切换到 BYOK 时使用的当前选中凭据 ID。 */
    credentialId?: string
  ) => void;
  providerValidation: Pick<
    ProviderValidationResult,
    | 'aiProviderSourceCapabilities'
    | 'onAvailableProviderRemove'
    | 'refreshByokModelCatalog'
  >;
  currentOpenAiBaseUrl: string;
  currentOllamaBaseUrl: string;
  providerConfigs: {
    volcengine?: { baseUrl?: string };
    aliyun?: { baseUrl?: string };
  } & Partial<Record<AiProviderId, { model?: string }>>;
  byokAddDraftFieldValues: Partial<Record<ByokAddFieldBindingKey, string>>;
  setByokAddProvider: Parameters<
    typeof createByokAddBindings
  >[0]['setByokAddProvider'];
  setByokAddLabel: Parameters<
    typeof createByokAddBindings
  >[0]['setByokAddLabel'];
  setByokAddFieldValue: Parameters<
    typeof createByokAddBindings
  >[0]['setByokAddFieldValue'];
  setByokAddStatus: Parameters<
    typeof createByokAddBindings
  >[0]['setByokAddStatus'];
  setByokAddErrorMessage: Parameters<
    typeof createByokAddBindings
  >[0]['setByokAddErrorMessage'];
  persistEmbeddingSelection: (providerId: EmbeddingProviderId) => Promise<void>;
  /** 中文：完整 STT 选择已经由 Store 原子写入，持久化层只读取当前选择。 */
  persistSttSelection: () => Promise<void>;
  aiAvailableProviders: AiProviderId[];
  activeAiProvider: AiProviderId | null;
  selectedAiModels: Partial<Record<AiProviderId, string>>;
  /** 中文：每个 Provider 当前设置来源对应的 AI 模型目录。 */
  sourceModelCatalogsByProvider: Partial<Record<AiProviderId, string[]>>;
  /** 中文：设置中已经独立验证的能力绑定索引。 */
  capabilityBindingsById: Record<string, CapabilityBinding>;
  /** 中文：一次性提交完整能力选择，禁止 Provider/Service 双写。 */
  setCapabilitySelection: (selection: CapabilitySelection) => void;
  /** 中文：一次性提交已验证的 Provider/Service/Source/凭据完整路由。 */
  setCapabilityRoute: (binding: CapabilityBinding) => void;
};

export const useSettingCoreCapabilityBindings = (
  input: UseSettingCoreCapabilityBindingsInput
) => {
  const byokSync = useSettingCoreByokSync({
    persistedActiveProfileId: input.persistedActiveProfileId,
    onPersistActiveProfileIdChange: input.onPersistActiveProfileIdChange,
    byokKeysRefreshNonce: input.byokKeysRefreshNonce,
    onByokKeysRefresh: input.bumpByokKeysRefreshNonce,
    availableProvidersByDomain: input.availableProvidersByDomain,
    serverManagedProvidersByDomain: input.serverManagedProvidersByDomain,
    embeddingProvider: input.activeEmbeddingProvider,
    aiProviderSourceByDomain: input.providerSourceByDomain.ai,
    embeddingProviderSourceByDomain: input.providerSourceByDomain.embedding,
    setDomainAvailableProviders: input.setDomainAvailableProviders,
    setEmbeddingModel: input.setEmbeddingModel,
    setCapabilityRoute: input.setCapabilityRoute,
    providerValidation: {
      aiProviderSourceCapabilities:
        input.providerValidation.aiProviderSourceCapabilities,
      onAvailableProviderRemove:
        input.providerValidation.onAvailableProviderRemove,
      refreshByokModelCatalog: input.providerValidation.refreshByokModelCatalog,
    },
  });

  const byokAddBindings = createByokAddBindings({
    providerDefaults: {
      ollama: {
        baseUrl: input.currentOllamaBaseUrl,
      },
      volcengine: {
        baseUrl:
          input.providerConfigs.volcengine?.baseUrl ??
          'https://ark.cn-beijing.volces.com/api/v3',
      },
      aliyun: {
        baseUrl: normalizeDashScopeNativeBaseUrl(
          input.providerConfigs.aliyun?.baseUrl ??
            'https://dashscope.aliyuncs.com/api/v1'
        ),
      },
    },
    byokAddFieldValues: input.byokAddDraftFieldValues,
    setByokAddProvider: input.setByokAddProvider,
    setByokAddLabel: input.setByokAddLabel,
    setByokAddFieldValue: input.setByokAddFieldValue,
    setByokAddStatus: input.setByokAddStatus,
    setByokAddErrorMessage: input.setByokAddErrorMessage,
  });

  const byokAddFieldValues = buildByokAddFieldValues({
    currentOpenAiBaseUrl: input.currentOpenAiBaseUrl,
    byokAddDraftFieldValues: input.byokAddDraftFieldValues,
    providerConfigs: {
      volcengine: input.providerConfigs.volcengine,
      aliyun: input.providerConfigs.aliyun,
    },
  });

  const byokProfileBindings = createByokProfileBindings({
    switchProfile: byokSync.byokProfileSwitcher.switchProfile,
    createProfile: byokSync.byokProfileSwitcher.createProfile,
    renameProfile: byokSync.byokProfileSwitcher.renameProfile,
    deleteProfile: byokSync.byokProfileSwitcher.deleteProfile,
    bumpByokRefreshNonce: input.bumpByokKeysRefreshNonce,
  });

  const embeddingSourceBindings = createEmbeddingSourceBindings({
    embeddingProviderSourceCapabilities:
      byokSync.embeddingProviderSourceCapabilities,
    selectedKeyIdByEmbeddingProvider:
      byokSync.byokKeysSummary.selectedKeyIdByEmbeddingProvider,
    setDomainProviderSource: input.setDomainProviderSource,
    onSourceChangeCommitted: providerId => {
      void input.persistEmbeddingSelection(providerId);
    },
  });

  const sttSelectionBindings = createSttSelectionBindings({
    persistSttSelection: input.persistSttSelection,
    capabilityBindingsById: input.capabilityBindingsById,
    setCapabilitySelection: input.setCapabilitySelection,
  });

  const aiRuntimeModelByProvider = Object.fromEntries(
    input.aiAvailableProviders.map(providerId => [
      providerId,
      input.providerConfigs[providerId]?.model,
    ])
  );
  const selectedAiModelErrors = mapSelectedAiModelErrors({
    selectedProvider: input.activeAiProvider,
    selectedModelByProvider: input.selectedAiModels,
    runtimeModelByProvider: aiRuntimeModelByProvider,
    availableModelsByProvider: input.sourceModelCatalogsByProvider,
    providerOrigins: input.providerSourceByDomain.ai,
  });

  return {
    ...byokSync,
    byokAddBindings,
    byokAddFieldValues,
    setByokAddFieldValue: input.setByokAddFieldValue,
    byokProfileBindings,
    embeddingSourceBindings,
    sttSelectionBindings,
    selectedAiModelErrors,
  };
};
