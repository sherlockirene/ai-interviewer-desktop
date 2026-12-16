import type { DomainProviderSets } from 'renderer/features/settings/model/providerDomain';
import { mergeDomainProviders } from 'renderer/features/settings/model/providerDomainOrchestrator';
import type { SettingsSnapshot } from 'renderer/store/settings/settingsStoreDefaults';
import type {
  EmbeddingProviderId,
  ProviderSource,
} from 'renderer/store/settings/useSettingsStore';
// Provider sync helpers for settings core orchestrator.
import type { AiProviderId } from 'shared/ai/types';
import { getCapabilityModelCatalog } from 'shared/capabilities/modelCatalog';
import {
  buildAiProviderRecord,
  listProviderIdsByDomain,
  resolveBuiltinAiProviderManifest,
} from 'shared/providers';
import { mergeAvailableAiProviders } from './byokProviderStateFns';

const isByokCapableAiProvider = (providerId: string): boolean =>
  resolveBuiltinAiProviderManifest(providerId)?.sourceCapabilities.byok === true;

const DEFAULT_AI_SOURCE_MAP = Object.fromEntries(
  Object.keys(buildAiProviderRecord(() => true))
    .filter(isByokCapableAiProvider)
    .map(providerId => [providerId, 'byok'])
) as Partial<Record<string, ProviderSource>>;

const EMBEDDING_PROVIDER_IDS = listProviderIdsByDomain('embedding') as
  EmbeddingProviderId[];

/** 中文：补齐 BYOK 初始偏好；仅无正式选择时允许提交目录内模型，不切换已有路由。 */
export const resolveEmbeddingByokInitialSelections = (input: {
  /** 中文：设置唯一真相源的来源、目录、模型及正式路由快照。 */
  settings: Pick<
    SettingsSnapshot,
    | 'providerSourceByDomain'
    | 'capabilityModelCatalogs'
    | 'selectedModelByDomain'
    | 'capabilitySelectionByDomain'
    | 'capabilityBindingsById'
  >;
  /** 中文：当前安全档案标识，不含任何密钥。 */
  profileId: string;
  /** 中文：安全摘要在 Embedding 域明确选中的凭据标识。 */
  selectedCredentialIds: Readonly<Record<string, string | undefined>>;
}): Array<{
  /** 中文：需要初始化的 Embedding Provider。 */
  providerId: EmbeddingProviderId;
  /** 中文：是否需要为尚无来源的卡片保存 BYOK 来源。 */
  initializeSource: boolean;
  /** 中文：尚无模型偏好时，从精确凭据目录取出的默认模型。 */
  modelId?: string;
  /** 中文：无正式选择且模型属于精确凭据目录时，允许复用公共动作提交。 */
  activate: boolean;
}> => {
  const selection = input.settings.capabilitySelectionByDomain.embedding;
  const binding = selection
    ? input.settings.capabilityBindingsById[selection.bindingId]
    : undefined;
  return EMBEDDING_PROVIDER_IDS.flatMap(providerId => {
    // 中文：正式路由已有模型和来源，不允许初始偏好补齐改写它。
    if (binding?.providerId === providerId) return [];
    const credentialId = input.selectedCredentialIds[providerId]?.trim();
    if (!credentialId || !input.profileId.trim()) return [];
    const source = input.settings.providerSourceByDomain.embedding[providerId];
    if (source !== undefined && source !== 'byok') return [];
    const models = getCapabilityModelCatalog({
      catalogs: input.settings.capabilityModelCatalogs,
      domain: 'embedding',
      providerId,
      source: 'byok',
      credential: { secretsProfileId: input.profileId, credentialId },
    });
    const modelId = input.settings.selectedModelByDomain.embedding[
      providerId
    ]?.trim()
      ? undefined
      : models?.find(model => model.trim())?.trim();
    const selectedModel =
      input.settings.selectedModelByDomain.embedding[providerId]?.trim() ||
      modelId;
    const activate =
      !selection && Boolean(selectedModel && models?.includes(selectedModel));
    return source === undefined || modelId || activate
      ? [
          {
            providerId,
            initializeSource: source === undefined,
            modelId,
            activate,
          },
        ]
      : [];
  });
};

export const syncAiProvidersFromByok = (input: {
  currentAvailableProviders: AiProviderId[];
  serverManagedProviders: AiProviderId[];
  byokProviders: AiProviderId[];
  profileChanged: boolean;
  sourceMap: Partial<Record<string, ProviderSource>>;
  profileSourceMap?: Partial<Record<string, ProviderSource>>;
  activeProvider: AiProviderId | null;
}): {
  nextAvailableProviders: AiProviderId[];
  nextSourceMap: Partial<Record<string, ProviderSource>>;
  nextActiveProvider: AiProviderId | null;
} => {
  const byokProviderSet = new Set<AiProviderId>(
    input.byokProviders.filter(isByokCapableAiProvider)
  );
  const serverProviderSet = new Set<AiProviderId>(input.serverManagedProviders);
  const hasRemovedByokProvider = input.currentAvailableProviders.some(
    providerId =>
      !serverProviderSet.has(providerId) && !byokProviderSet.has(providerId)
  );
  // 基于当前 profile 的 BYOK 快照重建 AI 域可用集，并做 source 纠偏。
  const nextAvailableProviders = mergeAvailableAiProviders({
    currentAvailableProviders: input.currentAvailableProviders,
    serverManagedProviders: input.serverManagedProviders,
    byokProviders: input.byokProviders,
    resetToSnapshot: input.profileChanged || hasRemovedByokProvider,
  });

  const nextSourceMap = Object.fromEntries(
    Object.entries(input.sourceMap).filter(
      ([providerId, source]) =>
        source !== 'byok' ||
        isByokCapableAiProvider(providerId) ||
        serverProviderSet.has(providerId as AiProviderId)
    )
  ) as Partial<Record<string, ProviderSource>>;
  let nextActiveProvider = input.activeProvider;

  for (const providerId of nextAvailableProviders) {
    if (nextSourceMap[providerId] === undefined && byokProviderSet.has(providerId)) {
      nextSourceMap[providerId] = 'byok';
    }
  }

  if (input.profileChanged) {
    const profileSourceMap = input.profileSourceMap ?? DEFAULT_AI_SOURCE_MAP;
    const sourceTrackedProviderIds = new Set<AiProviderId>([
      ...Object.keys(DEFAULT_AI_SOURCE_MAP),
      ...Object.keys(input.sourceMap),
      ...Object.keys(profileSourceMap),
      ...input.serverManagedProviders,
      ...input.byokProviders,
    ] as AiProviderId[]);
    for (const providerId of sourceTrackedProviderIds) {
      if (
        !isByokCapableAiProvider(providerId) &&
        !serverProviderSet.has(providerId)
      ) {
        delete nextSourceMap[providerId];
        continue;
      }
      if (byokProviderSet.has(providerId)) {
        nextSourceMap[providerId] =
          profileSourceMap[providerId] === 'server' &&
          serverProviderSet.has(providerId)
            ? 'server'
            : 'byok';
        continue;
      }
      if (serverProviderSet.has(providerId)) {
        nextSourceMap[providerId] = 'server';
      }
    }
    if (nextActiveProvider && !nextAvailableProviders.includes(nextActiveProvider)) {
      nextActiveProvider = nextAvailableProviders[0] ?? null;
    }
  }
  if (!nextActiveProvider && nextAvailableProviders.length > 0) {
    nextActiveProvider = nextAvailableProviders[0] ?? null;
  }

  return {
    nextAvailableProviders,
    nextSourceMap,
    nextActiveProvider,
  };
};

export const syncDomainProvidersFromByok = (input: {
  current: DomainProviderSets;
  serverManaged: DomainProviderSets;
  byok: DomainProviderSets;
  profileChanged: boolean;
  currentEmbeddingProvider: EmbeddingProviderId | null;
}): {
  next: DomainProviderSets;
  shouldResetEmbeddingProvider: boolean;
} => {
  const hasRemovedByokProvider = (['ai', 'embedding', 'stt', 'ocr'] as const).some(
    domain => {
      const byokProviderSet = new Set(input.byok[domain]);
      const serverProviderSet = new Set(input.serverManaged[domain]);
      return input.current[domain].some(
        providerId =>
          !serverProviderSet.has(providerId) && !byokProviderSet.has(providerId)
      );
    }
  );
  // 四域统一可用集重建，profile 切换时走 reset 快照避免残留。
  const next = mergeDomainProviders({
    current: input.current,
    serverManaged: input.serverManaged,
    byok: input.byok,
    resetToSnapshot: input.profileChanged || hasRemovedByokProvider,
  });

  const shouldResetEmbeddingProvider =
    (Boolean(input.currentEmbeddingProvider) &&
      !next.embedding.includes(input.currentEmbeddingProvider as string)) ||
    (!input.currentEmbeddingProvider && next.embedding.length > 0);

  return {
    next,
    shouldResetEmbeddingProvider,
  };
};

export const resolveEmbeddingProviderSourceState = (input: {
  byokSummaries: Record<AiProviderId, Array<unknown>>;
  serverManagedEmbeddingProviders: string[];
  preferredSource: Record<EmbeddingProviderId, ProviderSource>;
}): {
  capabilities: Record<EmbeddingProviderId, { byok: boolean; server: boolean }>;
  origins: Record<EmbeddingProviderId, 'byok' | 'server' | null>;
} => {
  // Embedding 域来源只依赖自身 key 快照 + server 能力，不再借道 AI 域推导。
  const capabilities = {} as Record<
    EmbeddingProviderId,
    { byok: boolean; server: boolean }
  >;
  for (const providerId of EMBEDDING_PROVIDER_IDS) {
    capabilities[providerId] = {
      byok: (input.byokSummaries[providerId] ?? []).length > 0,
      server: input.serverManagedEmbeddingProviders.includes(providerId),
    };
  }

  const resolveOrigin = (
    providerId: EmbeddingProviderId
  ): 'byok' | 'server' | null => {
    const providerCapabilities = capabilities[providerId];
    const preferred = input.preferredSource[providerId];
    if (providerCapabilities.byok) {
      if (preferred === 'server' && providerCapabilities.server) {
        return 'server';
      }
      return 'byok';
    }
    return providerCapabilities.server ? 'server' : null;
  };

  return {
    capabilities,
    origins: Object.fromEntries(
      EMBEDDING_PROVIDER_IDS.map(providerId => [
        providerId,
        resolveOrigin(providerId),
      ])
    ) as Record<EmbeddingProviderId, 'byok' | 'server' | null>,
  };
};

export const resolveAiProviderSourceState = (input: {
  byokSummaries: Partial<Record<AiProviderId, Array<unknown>>>;
  serverManagedAiProviders: AiProviderId[];
  preferredSource: Partial<Record<AiProviderId, ProviderSource>>;
}): {
  capabilities: Partial<Record<AiProviderId, { byok: boolean; server: boolean }>>;
  origins: Partial<Record<AiProviderId, 'byok' | 'server' | null>>;
} => {
  const capabilities: Partial<Record<AiProviderId, { byok: boolean; server: boolean }>> =
    {};
  for (const providerId of input.serverManagedAiProviders) {
    capabilities[providerId] = {
      byok: (input.byokSummaries[providerId] ?? []).length > 0,
      server: true,
    };
  }
  for (const providerId of Object.keys(input.byokSummaries)) {
    const pid = providerId as AiProviderId;
    if (!capabilities[pid]) {
      capabilities[pid] = {
        byok: (input.byokSummaries[pid] ?? []).length > 0,
        server: false,
      };
    } else {
      capabilities[pid].byok = (input.byokSummaries[pid] ?? []).length > 0;
    }
  }

  const resolveOrigin = (providerId: AiProviderId): 'byok' | 'server' | null => {
    const providerCapabilities = capabilities[providerId];
    if (!providerCapabilities) return null;
    const preferred = input.preferredSource[providerId] ?? 'byok';
    if (providerCapabilities.byok) {
      if (preferred === 'server' && providerCapabilities.server) {
        return 'server';
      }
      return 'byok';
    }
    return providerCapabilities.server ? 'server' : null;
  };

  const origins: Partial<Record<AiProviderId, 'byok' | 'server' | null>> = {};
  for (const providerId of Object.keys(capabilities)) {
    origins[providerId] = resolveOrigin(providerId);
  }

  return {
    capabilities,
    origins,
  };
};

export const canSwitchEmbeddingSource = (input: {
  providerId: EmbeddingProviderId;
  source: ProviderSource;
  capabilities: Partial<Record<EmbeddingProviderId, { byok: boolean; server: boolean }>>;
}): boolean => {
  const capability = input.capabilities[input.providerId];
  if (!capability) return false;
  if (input.source === 'byok') {
    return capability.byok;
  }
  return capability.server;
};
