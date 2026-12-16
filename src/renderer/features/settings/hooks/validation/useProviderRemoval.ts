import type { SettingsApplicationService } from 'renderer/application/domain/settings/SettingsApplicationService';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
// useProviderRemoval hook for provider removal orchestration.
import type { AiProviderId } from 'shared/ai/types';
import { resolveCapabilitySelectionBinding } from 'shared/capabilities/capabilitySelection';
import { resolveProviderRemoveResetPolicy } from './provider/providerValidationPolicies';
import {
  resolveProviderRemoveBehavior,
  resolveSelectedProviderAfterRemoval,
} from './providerRemoveBehavior';

export type UseProviderRemovalInput = {
  aiProviderSourceCapabilities: Partial<
    Record<AiProviderId, { byok: boolean; server: boolean }>
  >;
  providerService: SettingsApplicationService;
  /** 中文：删除 Provider 时只重置非敏感的持久配置字段。 */
  setProviderRuntimeConfigField: (
    providerId: AiProviderId,
    field: 'baseUrl' | 'model',
    value: string
  ) => void;
  syncProviderAvailableModels: (
    providerId: AiProviderId,
    models: string[]
  ) => void;
};

export type UseProviderRemovalResult = {
  onAvailableProviderRemove: (providerId: AiProviderId) => void;
};

/**
 * Hook for provider removal orchestration.
 * Handles the complex logic of removing a provider including:
 * - Marking provider as stale
 * - Resolving removal behavior (keep as server-managed or remove completely)
 * - Resetting provider config fields
 * - Updating available providers list
 * - Handling selected provider change
 */
export const useProviderRemoval = (
  input: UseProviderRemovalInput
): UseProviderRemovalResult => {
  const {
    aiProviderSourceCapabilities,
    providerService,
    setProviderRuntimeConfigField,
    syncProviderAvailableModels,
  } = input;

  const onAvailableProviderRemove = (providerId: AiProviderId): void => {
    providerService.markProviderStale(providerId);
    const settings = useSettingsStore.getState();
    const removeResult = resolveProviderRemoveBehavior({
      providerId,
      aiAvailableProviders: settings.aiAvailableProviders,
      sourceCapabilities: aiProviderSourceCapabilities,
    });

    settings.setAiAvailableProviders(removeResult.nextAvailableProviders);

    const resetPolicy = resolveProviderRemoveResetPolicy({
      providerId,
      keepAsServerManaged: removeResult.keepAsServerManaged,
    });

    if (resetPolicy) {
      for (const { field, value } of resetPolicy.resetFields) {
        setProviderRuntimeConfigField(providerId, field, value);
      }
      if (!removeResult.keepAsServerManaged) {
        if (resetPolicy.clearModelWhenByokOnly) {
          setProviderRuntimeConfigField(providerId, 'model', '');
        }
        if (resetPolicy.clearAvailableModelsWhenByokOnly) {
          syncProviderAvailableModels(providerId, []);
        }
      }
    }

    if (removeResult.keepAsServerManaged) {
      settings.setDomainProviderSource('ai', providerId, 'server');
    }

    const currentSettings = useSettingsStore.getState();
    /** 中文：删除后的活动 Provider 必须从正式 AI Selection/Binding 得出。 */
    const activeBinding = resolveCapabilitySelectionBinding(
      currentSettings.capabilitySelectionByDomain.ai,
      Object.values(currentSettings.capabilityBindingsById)
    );
    const activeProvider =
      activeBinding?.domain === 'ai'
        ? (activeBinding.providerId as AiProviderId)
        : null;
    const nextSelectedProvider = resolveSelectedProviderAfterRemoval({
      selectedProvider: activeProvider,
      removedProvider: providerId,
      keepSelectedProvider: removeResult.keepAsServerManaged,
    });

    if (nextSelectedProvider === null && activeProvider !== null) {
      currentSettings.clearCapabilitySelection('ai');
    }
  };

  return { onAvailableProviderRemove };
};
