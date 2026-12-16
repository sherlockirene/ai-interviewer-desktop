// View-layer callback bindings for Settings core orchestrator.
import type { SettingsPageProps } from 'renderer/features/settings/ui';
import type {
  EmbeddingProviderId,
  ProviderSource,
} from 'renderer/store/settings/useSettingsStore';
import type { ByokAddFieldBindingKey } from 'renderer/features/settings/model/settingsProviderUiRegistry';
import {
  listByokAddProviderIds,
  getByokAddProviderFields,
} from 'renderer/features/settings/model/settingsProviderUiRegistry';
import { canSwitchEmbeddingSource } from './settingsCore.providerSync';

type ByokAddProvider = NonNullable<SettingsPageProps['byokAddProvider']>;
type ByokAddStatus = NonNullable<SettingsPageProps['byokAddStatus']>;

interface ProviderDefaultValues {
  baseUrl: string;
}

interface CreateByokAddBindingsInput {
  providerDefaults: Partial<Record<ByokAddProvider, ProviderDefaultValues>>;
  byokAddFieldValues: Partial<Record<ByokAddFieldBindingKey, string>>;
  setByokAddProvider: (value: ByokAddProvider) => void;
  setByokAddLabel: (value: string) => void;
  setByokAddFieldValue: (
    bindingKey: ByokAddFieldBindingKey,
    value: string
  ) => void;
  setByokAddStatus: (value: ByokAddStatus) => void;
  setByokAddErrorMessage: (value: string | null) => void;
}

interface CreateByokProfileBindingsInput {
  switchProfile: (profileId: string) => Promise<unknown>;
  createProfile: (profileId: string) => Promise<unknown>;
  renameProfile: (
    currentProfileId: string,
    nextProfileId: string
  ) => Promise<unknown>;
  deleteProfile: (profileId: string) => Promise<unknown>;
  bumpByokRefreshNonce: () => void;
}

interface CreateEmbeddingSourceBindingsInput {
  embeddingProviderSourceCapabilities: SettingsPageProps['embeddingProviderSourceCapabilities'];
  /** 中文：按 Provider 提供的当前选中凭据 ID，来源切换时冻结进 Binding。 */
  selectedKeyIdByEmbeddingProvider: Partial<
    Record<EmbeddingProviderId, string>
  >;
  setDomainProviderSource: (
    domain: 'embedding',
    providerId: string,
    source: ProviderSource,
    /** 中文：切换到 BYOK 时使用的凭据 ID，不包含密钥明文。 */
    credentialId?: string
  ) => void;
  onSourceChangeCommitted?: (
    providerId: EmbeddingProviderId,
    source: ProviderSource
  ) => void;
}

// 中文注释：BYOK 新增区回调统一放这里，避免 core 里混入大量 UI 细节。
export const createByokAddBindings = ({
  providerDefaults,
  byokAddFieldValues,
  setByokAddProvider,
  setByokAddLabel,
  setByokAddFieldValue,
  setByokAddStatus,
  setByokAddErrorMessage,
}: CreateByokAddBindingsInput) => {
  /**
   * Build draft sync handlers from manifest-derived provider list.
   * Each provider's handler syncs default values when switching to it.
   */
  const buildDraftSyncHandlers = (): Record<ByokAddProvider, () => void> => {
    const handlers: Record<ByokAddProvider, () => void> = {} as Record<
      ByokAddProvider,
      () => void
    >;

    for (const providerId of listByokAddProviderIds()) {
      const fields = getByokAddProviderFields(providerId);
      const defaults = providerDefaults[providerId];

      handlers[providerId] = () => {
        if (defaults) {
          // Sync baseUrl if field is required and value is empty
          if (
            fields.includes('baseUrl') &&
            !byokAddFieldValues[`${providerId}.baseUrl`]
          ) {
            setByokAddFieldValue(`${providerId}.baseUrl`, defaults.baseUrl);
          }
        }
      };
    }

    return handlers;
  };

  const draftSyncHandlers = buildDraftSyncHandlers();

  return {
    onByokAddProviderChange: (value: ByokAddProvider) => {
      setByokAddProvider(value);
      draftSyncHandlers[value]?.();
      setByokAddStatus('idle');
      setByokAddErrorMessage(null);
    },
    onByokAddLabelChange: (value: string) => {
      setByokAddLabel(value);
    },
  };
};

export const createByokProfileBindings = ({
  switchProfile,
  createProfile,
  renameProfile,
  deleteProfile,
  bumpByokRefreshNonce,
}: CreateByokProfileBindingsInput) => ({
  onByokActiveProfileChange: async (profileId: string) => {
    await switchProfile(profileId);
  },
  onByokProfileCreate: async (profileId: string) => {
    await createProfile(profileId);
    bumpByokRefreshNonce();
  },
  onByokProfileRename: async (
    currentProfileId: string,
    nextProfileId: string
  ) => {
    await renameProfile(currentProfileId, nextProfileId);
    bumpByokRefreshNonce();
  },
  onByokProfileDelete: async (profileId: string) => {
    await deleteProfile(profileId);
    bumpByokRefreshNonce();
  },
});

export const createEmbeddingSourceBindings = ({
  embeddingProviderSourceCapabilities,
  selectedKeyIdByEmbeddingProvider,
  setDomainProviderSource,
  onSourceChangeCommitted,
}: CreateEmbeddingSourceBindingsInput) => ({
  onEmbeddingProviderSourceChange: (
    providerId: EmbeddingProviderId,
    source: ProviderSource
  ) => {
    if (!embeddingProviderSourceCapabilities) {
      return;
    }
    if (
      !canSwitchEmbeddingSource({
        providerId,
        source,
        capabilities: embeddingProviderSourceCapabilities,
      })
    ) {
      return;
    }
    const credentialId =
      source === 'byok'
        ? selectedKeyIdByEmbeddingProvider[providerId]?.trim()
        : undefined;
    if (credentialId) {
      setDomainProviderSource('embedding', providerId, source, credentialId);
    } else {
      setDomainProviderSource('embedding', providerId, source);
    }
    onSourceChangeCommitted?.(providerId, source);
  },
});
