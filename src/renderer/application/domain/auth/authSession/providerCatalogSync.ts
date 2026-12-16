import type { Logger } from 'lib/logger/Logger';
import type { ResolveByokCredentialIdFn } from 'renderer/application/domain/providers/byokCredentialResolver';
import {
  applyProviderHealth,
  reconcileSelectedModelValidation,
  resolveAiProviderHealth,
  resolveEmbeddingProviderHealth,
  resolveSttProviderHealth,
} from 'renderer/application/domain/providers/providerHealthState';
import type {
  AuthenticatedDomainSelection,
  CapabilityDomain,
} from 'renderer/store/settings/settingsStoreDefaults';
import type { AiProviderId } from 'shared/ai/types';
// Provider catalog synchronization for AuthSessionService.
import type { AuthProviderCatalogSnapshot } from 'shared/auth/types';
import {
  createCapabilityBinding,
  isCapabilityBindingUsable,
  resolveCapabilitySelectionBinding,
} from 'shared/capabilities/capabilitySelection';
import {
  getCapabilityModelCatalog,
  getCapabilityModelCatalogForBinding,
} from 'shared/capabilities/modelCatalog';
import { BUILTIN_AI_PROVIDER_MANIFESTS } from 'shared/providers';
import { resolveProviderModelCatalogs } from 'shared/providers/modelCatalogResolver';
import type { SttProviderId } from 'shared/stt/types';
import type { NotificationCenter } from '../../notification/core/NotificationCenter';
import { mapErrorToNotification } from '../../notification/mappings/shared/notificationMappings';
import {
  type ListProviderModelsFn,
  type ResolveByokApiKeyFn,
  refreshByokModelCatalogs,
} from './byokModelCatalogSync';
import { syncAiProviderCatalog } from './catalogSync/aiCatalogSync';
import { syncEmbeddingProviderCatalog } from './catalogSync/embeddingCatalogSync';
import { syncTtsProviderCatalog } from './catalogSync/ttsCatalogSync';
import { syncSttProviderCatalog } from './catalogSync/sttCatalogSync';
import { resolveSttCapabilitySelectionAfterLogin } from './providerSelection';
import {
  resolveEmbeddingSelectionAfterLogin,
  resolveProviderSelectionAfterLogin,
} from './providerSelection';

const normalizeProviderSource = (
  value: string | null | undefined
): 'byok' | 'server' | null =>
  value === 'byok' || value === 'server' ? value : null;

/** 中文：按 Provider 清单声明的规则，从 Server 允许列表中提取 LLM 模型。 */
const resolveServerAiModels = (
  /** 中文：认证目录中发布 Server 能力的 Provider。 */
  providerId: AiProviderId,
  /** 中文：服务端返回、尚未按 AI/Embedding 分域的模型列表。 */
  allowedModels: readonly string[]
): string[] => {
  const listModelsConfig =
    BUILTIN_AI_PROVIDER_MANIFESTS[providerId]?.validationAdapter.listModels;
  const resolver =
    listModelsConfig?.serverModelCatalogResolver ??
    listModelsConfig?.modelCatalogResolver;
  if (!resolver) {
    return [...allowedModels];
  }
  return (
    resolveProviderModelCatalogs({
      resolver,
      payload: null,
      models: [...allowedModels],
    }).ai ?? []
  );
};

type SettingsStore = ReturnType<
  typeof import(
    'renderer/store/settings/useSettingsStore'
  ).useSettingsStore.getState
>;

type SyncProviderCatalogOnAuthenticatedInput = {
  /** 手动恢复目录时允许重新请求已有缓存。 */
  forceByokCatalogRefresh?: boolean;
  catalog: AuthProviderCatalogSnapshot;
  settings: SettingsStore;
  getLatestSettings?: () => SettingsStore;
  authenticatedUserId: string | null;
  /** 中文：当前应用实例已装配的 STT Provider:Service 运行时键。 */
  runtimeSttServiceKeys?: readonly string[];
  notificationCenter?: NotificationCenter;
  listProviderModels?: ListProviderModelsFn;
  /** 中文：从安全凭据仓库读取 BYOK API Key，不经设置快照传递。 */
  resolveByokApiKey?: ResolveByokApiKeyFn;
  /** 中文：按 Provider 与当前档案读取最近选择的非敏感凭据 ID。 */
  resolveByokCredentialId?: ResolveByokCredentialIdFn;
  /** 中文：同步阶段的安全诊断日志，不包含密钥或原始配置。 */
  logger?: Logger;
};

export const syncProviderCatalogOnAuthenticated = async (
  input: SyncProviderCatalogOnAuthenticatedInput
): Promise<void> => {
  reconcileSelectedModelValidation(
    input.getLatestSettings?.() ?? input.settings
  );
  const resolveSettings = (): SettingsStore =>
    input.getLatestSettings?.() ?? input.settings;
  // 中文：仅本次同步使用，不能写入持久化选择或凭据验证状态。
  let failedCatalogBindingIds: ReadonlySet<string> = new Set();
  /** 中文：恢复失败只描述对应能力，复用公共翻译和设置定位，禁止泛化为全部不可用。 */
  const notifyRestoreFailure = (
    /** 中文：无法恢复的具体能力域。 */
    domain: 'ai' | 'embedding',
    /** 中文：候选 Provider；不存在时只引导至能力域。 */
    providerId?: AiProviderId | null,
    /** 中文：候选来源，不能因此自动替换用户路由。 */
    source?: 'byok' | 'server' | null
  ): void => {
    const selection = resolveSettings().capabilitySelectionByDomain[domain];
    if (selection && failedCatalogBindingIds.has(selection.bindingId)) return;
    const notification = mapErrorToNotification({
      source: 'ai',
      error: { code: 'provider_not_configured' },
      capabilityContext: {
        domain,
        ...(providerId
          ? {
              providerId,
              providerDisplayName:
                BUILTIN_AI_PROVIDER_MANIFESTS[providerId]?.ui.displayName,
            }
          : {}),
        ...(source ? { source } : {}),
      },
    }).notification;
    if (notification)
      input.notificationCenter?.notify({
        ...notification,
        reason: 'no_available_provider_after_login',
      });
  };
  const initialSettings = resolveSettings();
  const rememberedSelectionsByDomain = input.authenticatedUserId
    ? (initialSettings.domainLastAuthenticatedSelectionByUser[
        input.authenticatedUserId
      ] ?? null)
    : null;
  const rememberedSelection = rememberedSelectionsByDomain?.ai ?? null;
  const rememberedSttSelection = rememberedSelectionsByDomain?.stt ?? null;
  const rememberedEmbeddingSelection =
    rememberedSelectionsByDomain?.embedding ?? null;
  const rememberedSttProvider = rememberedSttSelection?.provider ?? null;
  const rememberedEmbeddingProvider =
    rememberedEmbeddingSelection?.provider ?? null;
  const hasEmbeddingRememberedSelection = Boolean(
    rememberedEmbeddingSelection?.provider &&
      rememberedEmbeddingSelection?.source
  );
  const rememberSelectionIfMissing = (
    /** 中文：需要初始化账户记忆的能力域。 */
    domain: CapabilityDomain,
    /** 中文：本次登录已经解析出的有效选择，不覆盖已有账户记忆。 */
    selection: AuthenticatedDomainSelection
  ): void => {
    if (!input.authenticatedUserId) {
      return;
    }
    const userSelections =
      resolveSettings().domainLastAuthenticatedSelectionByUser[
        input.authenticatedUserId
      ];
    if (userSelections?.[domain]) {
      return;
    }
    if (!selection.provider || !selection.source) {
      return;
    }
    input.settings.setDomainLastAuthenticatedSelectionForUser(
      input.authenticatedUserId,
      domain,
      selection
    );
  };
  syncTtsProviderCatalog({
    catalog: input.catalog,
    settings: input.settings,
    getLatestSettings: resolveSettings,
  });

  // Sync AI provider catalog
  const { aiServerProviders, nextAiProviders } = syncAiProviderCatalog({
    catalog: input.catalog,
    settings: input.settings,
    getLatestSettings: resolveSettings,
    rememberedProvider: rememberedSelection?.provider,
    rememberedSource: rememberedSelection?.source,
    rememberedModel: rememberedSelection?.model,
  });

  for (const provider of initialSettings.serverManagedProvidersByDomain.ai) {
    if (!aiServerProviders.includes(provider)) {
      input.settings.setCapabilityModelCatalog('ai', provider, 'server', []);
    }
  }

  // Sync Embedding provider catalog
  const { embeddingServerProviders, nextEmbeddingProviders, serverSyncedAt } =
    syncEmbeddingProviderCatalog({
      catalog: input.catalog,
      settings: input.settings,
      rememberedProvider: rememberedEmbeddingSelection?.provider,
      rememberedSource: rememberedEmbeddingSelection?.source,
      rememberedModel: rememberedEmbeddingSelection?.model,
      aiServerProviders,
    });

  // Sync STT provider catalog
  const { sttServerProviders, nextSttProviders } = syncSttProviderCatalog({
    catalog: input.catalog,
    settings: input.settings,
    getLatestSettings: resolveSettings,
    rememberedProvider: rememberedSttSelection?.provider,
    rememberedSource: rememberedSttSelection?.source,
    serverSyncedAt,
    runtimeSttServiceKeys: input.runtimeSttServiceKeys,
  });

  if (input.listProviderModels) {
    failedCatalogBindingIds = await refreshByokModelCatalogs({
      settings: input.settings,
      providers: nextAiProviders,
      listProviderModels: input.listProviderModels,
      resolveByokApiKey: input.resolveByokApiKey,
      resolveByokCredentialId: input.resolveByokCredentialId,
      notificationCenter: input.notificationCenter,
      logger: input.logger,
      onlyMissing: !input.forceByokCatalogRefresh,
    });
  }

  // Process AI server provider model configs (after BYOK refresh)
  for (const provider of aiServerProviders) {
    const providerConfig =
      input.catalog.aiProviderConfigs?.[
        provider as keyof NonNullable<
          AuthProviderCatalogSnapshot['aiProviderConfigs']
        >
      ];
    if (Array.isArray(providerConfig?.allowedModels)) {
      input.settings.setCapabilityModelCatalog(
        'ai',
        provider,
        'server',
        resolveServerAiModels(provider, providerConfig.allowedModels)
      );
    }
    const defaultModel = providerConfig?.defaultModel?.trim() ?? '';
    if (!defaultModel) {
      continue;
    }
    const settings = resolveSettings();
    const activeModel =
      settings.selectedModelByDomain.ai[provider] ??
      settings.providerConfigs[provider]?.model ??
      '';
    if (!activeModel) {
      input.settings.setProviderRuntimeConfigField(
        provider,
        'model',
        defaultModel
      );
    }
  }

  const syncedSettings = resolveSettings();
  const activeAiSelection = syncedSettings.capabilitySelectionByDomain.ai;
  const activeAiBinding = activeAiSelection
    ? (syncedSettings.capabilityBindingsById[activeAiSelection.bindingId] ??
      null)
    : null;
  const aiProviderSources = {
    ...syncedSettings.providerSourceByDomain.ai,
  };
  if (
    activeAiBinding?.domain === 'ai' &&
    (activeAiBinding.source === 'byok' || activeAiBinding.source === 'server')
  ) {
    // 中文：当前 Provider 的有效来源只从正式 Binding 派生；镜像仅描述非活动偏好。
    aiProviderSources[activeAiBinding.providerId] = activeAiBinding.source;
  }
  if (
    rememberedSelection?.provider &&
    (rememberedSelection.source === 'byok' ||
      rememberedSelection.source === 'server')
  ) {
    // 中文：账户记忆属于当前登录用户，优先于上个用户留下的 Provider 来源镜像。
    aiProviderSources[rememberedSelection.provider as AiProviderId] =
      rememberedSelection.source;
  }
  const aiModelState: Partial<Record<AiProviderId, string>> = {
    ...syncedSettings.selectedModelByDomain.ai,
    openai:
      syncedSettings.selectedModelByDomain.ai.openai ??
      syncedSettings.providerConfigs.openai?.model,
    claude:
      syncedSettings.selectedModelByDomain.ai.claude ??
      syncedSettings.providerConfigs.claude?.model,
    aliyun:
      syncedSettings.selectedModelByDomain.ai.aliyun ??
      syncedSettings.providerConfigs.aliyun?.model,
    ollama:
      syncedSettings.selectedModelByDomain.ai.ollama ??
      syncedSettings.providerConfigs.ollama?.model,
  };
  if (activeAiBinding?.domain === 'ai' && activeAiBinding.modelId?.trim()) {
    aiModelState[activeAiBinding.providerId as AiProviderId] =
      activeAiBinding.modelId;
  }
  if (rememberedSelection?.provider && rememberedSelection.model?.trim()) {
    const rememberedProvider = rememberedSelection.provider as AiProviderId;
    if (!(aiModelState[rememberedProvider] ?? '').trim()) {
      aiModelState[rememberedProvider] = rememberedSelection.model.trim();
    }
  }

  const activeProfileId =
    syncedSettings.byokActiveProfileId.trim() || 'default';
  const byokCredentialIds: Partial<Record<AiProviderId, string>> = {};
  const possibleByokProviders = new Set<AiProviderId>(
    nextAiProviders.filter(provider => aiProviderSources[provider] === 'byok')
  );
  if (rememberedSelection?.source === 'byok' && rememberedSelection.provider) {
    possibleByokProviders.add(rememberedSelection.provider as AiProviderId);
  }
  if (activeAiBinding?.domain === 'ai' && activeAiBinding.source === 'byok') {
    possibleByokProviders.add(activeAiBinding.providerId as AiProviderId);
  }
  for (const providerId of possibleByokProviders) {
    const activeCredentialId =
      activeAiBinding?.domain === 'ai' &&
      activeAiBinding.providerId === providerId &&
      activeAiBinding.source === 'byok' &&
      activeAiBinding.secretsProfileId === activeProfileId
        ? activeAiBinding.credentialId?.trim()
        : undefined;
    const credentialId =
      activeCredentialId ||
      (
        await input.resolveByokCredentialId?.({
          providerId,
          profileId: activeProfileId,
        })
      )?.trim();
    if (credentialId) {
      byokCredentialIds[providerId] = credentialId;
    }
  }

  const modelStateWithAvailableCredentials = { ...aiModelState };
  for (const providerId of possibleByokProviders) {
    if (!byokCredentialIds[providerId]) {
      // 中文：缺少当前档案的具体凭据时，该 Provider 不得作为登录恢复的 BYOK 候选。
      modelStateWithAvailableCredentials[providerId] = '';
    }
  }
  const preserveActiveAi =
    activeAiBinding?.domain === 'ai' &&
    // 服务端目录已撤销该服务时，重新选择可用路由，不能继续沿用旧账户的选择。
    (activeAiBinding.source !== 'server' ||
      aiServerProviders.includes(activeAiBinding.providerId as AiProviderId)) &&
    (!rememberedSelection?.provider ||
      (rememberedSelection.provider === activeAiBinding.providerId &&
        rememberedSelection.source === activeAiBinding.source));
  const selection =
    preserveActiveAi &&
    (activeAiBinding.source === 'byok' || activeAiBinding.source === 'server')
      ? {
          provider: activeAiBinding.providerId as AiProviderId,
          source: activeAiBinding.source,
        }
      : resolveProviderSelectionAfterLogin({
          aiAvailableProviders: nextAiProviders,
          aiServerManagedProviders: aiServerProviders,
          aiLastValidatedAt: syncedSettings.aiLastValidatedAt,
          aiProviderSource: aiProviderSources,
          activeProvider:
            activeAiBinding?.domain === 'ai'
              ? (activeAiBinding.providerId as AiProviderId)
              : null,
          lastAuthenticatedProvider: rememberedSelection?.provider ?? null,
          lastAuthenticatedProviderSource: rememberedSelection?.source ?? null,
          modelState: modelStateWithAvailableCredentials,
        });

  let committedAiBinding: ReturnType<typeof createCapabilityBinding> | null =
    null;
  if (selection.provider && selection.source) {
    const rememberedRouteMatches =
      rememberedSelection?.provider === selection.provider &&
      rememberedSelection.source === selection.source;
    const activeRouteMatches =
      activeAiBinding?.providerId === selection.provider &&
      activeAiBinding.source === selection.source;
    const rememberedModel = rememberedRouteMatches
      ? rememberedSelection?.model?.trim()
      : undefined;
    const activeModel = activeRouteMatches
      ? activeAiBinding?.modelId?.trim()
      : undefined;
    const serverDefaultModel =
      selection.source === 'server'
        ? input.catalog.aiProviderConfigs?.[
            selection.provider
          ]?.defaultModel?.trim()
        : undefined;
    const configuredModel =
      resolveSettings().selectedModelByDomain.ai[selection.provider]?.trim() ||
      resolveSettings().providerConfigs[selection.provider]?.model?.trim();
    const modelId =
      (rememberedRouteMatches ? rememberedModel : undefined) ||
      activeModel ||
      serverDefaultModel ||
      configuredModel ||
      '';
    const credentialId =
      selection.source === 'byok'
        ? byokCredentialIds[selection.provider]
        : undefined;
    const sourceCatalog =
      selection.source === 'server'
        ? getCapabilityModelCatalog({
            catalogs: resolveSettings().capabilityModelCatalogs,
            domain: 'ai',
            providerId: selection.provider,
            source: 'server',
          })
        : credentialId
          ? getCapabilityModelCatalog({
              catalogs: resolveSettings().capabilityModelCatalogs,
              domain: 'ai',
              providerId: selection.provider,
              source: 'byok',
              credential: {
                secretsProfileId: activeProfileId,
                credentialId,
              },
            })
          : undefined;
    const modelIsAvailable =
      modelId.length > 0 &&
      (sourceCatalog === undefined || sourceCatalog.includes(modelId));

    if (
      activeAiBinding?.validation !== 'invalid' &&
      nextAiProviders.includes(selection.provider) &&
      modelIsAvailable &&
      (selection.source !== 'byok' || credentialId)
    ) {
      const nextBinding = createCapabilityBinding({
        domain: 'ai',
        providerId: selection.provider,
        serviceId: 'llm',
        source: selection.source,
        secretsProfileId:
          selection.source === 'byok' ? activeProfileId : undefined,
        credentialId,
        modelId,
        validation: 'valid',
      });
      // 中文：账户恢复只通过正式路由入口原子提交 Provider、来源、模型与凭据引用。
      input.settings.setCapabilityRoute(nextBinding, 'account_restore');
      const nextSelection = resolveSettings().capabilitySelectionByDomain.ai;
      const nextSelectedBinding = nextSelection
        ? resolveCapabilitySelectionBinding(
            nextSelection,
            Object.values(resolveSettings().capabilityBindingsById)
          )
        : null;
      if (nextSelectedBinding?.bindingId === nextBinding.bindingId) {
        committedAiBinding = nextSelectedBinding;
      }
    }

    if (
      committedAiBinding &&
      (committedAiBinding.source === 'byok' ||
        committedAiBinding.source === 'server')
    ) {
      rememberSelectionIfMissing('ai', {
        provider: committedAiBinding.providerId,
        source: committedAiBinding.source,
        model: committedAiBinding.modelId ?? null,
      });
    } else {
      notifyRestoreFailure('ai', selection.provider, selection.source);
    }
  } else {
    if (!activeAiBinding) input.settings.clearCapabilitySelection('ai');
    notifyRestoreFailure('ai');
  }
  const settingsForAiHealth = resolveSettings();
  const selectedAiIdentity = settingsForAiHealth.capabilitySelectionByDomain.ai;
  const selectedAiBinding = selectedAiIdentity
    ? settingsForAiHealth.capabilityBindingsById[selectedAiIdentity.bindingId]
    : null;
  const resolvedAiProvider =
    selectedAiBinding?.domain === 'ai'
      ? (selectedAiBinding.providerId as AiProviderId)
      : null;
  const selectedAiSource =
    selectedAiBinding?.source === 'byok' ||
    selectedAiBinding?.source === 'server'
      ? selectedAiBinding.source
      : undefined;
  applyProviderHealth({
    settings: input.settings,
    domain: 'ai',
    providerId: resolvedAiProvider,
    health:
      resolvedAiProvider &&
      selectedAiBinding?.domain === 'ai' &&
      selectedAiSource
        ? resolveAiProviderHealth({
            binding: selectedAiBinding,
            credentialBindings: Object.values(
              settingsForAiHealth.capabilityBindingsById
            ),
            providerId: resolvedAiProvider,
            source: selectedAiSource,
            selectedModel: selectedAiBinding.modelId ?? '',
            availableModels: selectedAiSource
              ? getCapabilityModelCatalogForBinding({
                  catalogs: settingsForAiHealth.capabilityModelCatalogs,
                  binding: selectedAiBinding,
                })
              : undefined,
            lastValidatedAt:
              resolveSettings().aiLastValidatedAt[resolvedAiProvider],
            serverManagedProviders: aiServerProviders,
          })
        : null,
  });

  const activeSttSelection = syncedSettings.capabilitySelectionByDomain.stt;
  const activeSttBinding = activeSttSelection
    ? resolveSettings().capabilityBindingsById[activeSttSelection.bindingId]
    : undefined;
  const preserveActiveStt =
    activeSttBinding?.domain === 'stt' &&
    (!rememberedSttSelection?.provider ||
      (rememberedSttSelection.provider === activeSttBinding.providerId &&
        rememberedSttSelection.source === activeSttBinding.source));
  const sttSelection = preserveActiveStt
    ? activeSttSelection
    : resolveSttCapabilitySelectionAfterLogin({
        bindings: Object.values(syncedSettings.capabilityBindingsById ?? {}),
        availableProviders: nextSttProviders,
        serverManagedProviders: sttServerProviders,
        lastValidatedAt: syncedSettings.sttLastValidatedAt,
        activeSelection: syncedSettings.capabilitySelectionByDomain.stt ?? null,
        rememberedProvider:
          rememberedSttProvider &&
          nextSttProviders.includes(rememberedSttProvider as SttProviderId)
            ? (rememberedSttProvider as SttProviderId)
            : null,
        rememberedSource:
          normalizeProviderSource(rememberedSttSelection?.source) ?? null,
      });
  const selectedSttBinding = sttSelection
    ? resolveSettings().capabilityBindingsById[sttSelection.bindingId]
    : null;
  if (
    sttSelection &&
    selectedSttBinding &&
    isCapabilityBindingUsable(selectedSttBinding)
  ) {
    // 中文：登录恢复直接发布完整 Binding，禁止由旧 Provider/source 字段重新拼 Service。
    input.settings.setCapabilitySelection(sttSelection, 'account_restore');
    if (selectedSttBinding.source !== 'local') {
      rememberSelectionIfMissing('stt', {
        provider: selectedSttBinding.providerId,
        source: selectedSttBinding.source,
        model: null,
      });
    }
  } else {
    // 中文：没有完整 Binding 就没有可执行路由；禁止用旧 Provider/source 字段猜默认 Service。
    if (!activeSttBinding)
      input.settings.clearCapabilitySelection?.('stt', 'account_restore');
  }
  const selectedSttProvider = selectedSttBinding
    ? (selectedSttBinding.providerId as SttProviderId)
    : null;
  const selectedSttSource = selectedSttBinding?.source ?? null;
  applyProviderHealth({
    settings: input.settings,
    domain: 'stt',
    providerId: selectedSttProvider,
    health: selectedSttProvider
      ? resolveSttProviderHealth({
          providerId: selectedSttProvider,
          source: selectedSttSource,
          lastValidatedAt:
            resolveSettings().sttLastValidatedAt[selectedSttProvider],
          serverManagedProviders: sttServerProviders,
          hasCredentials:
            selectedSttSource !== 'byok' && selectedSttSource !== null
              ? true
              : typeof resolveSettings().sttLastValidatedAt[
                  selectedSttProvider
                ] === 'number',
        })
      : null,
  });

  const embeddingSettings = resolveSettings();
  const activeEmbeddingSelection =
    embeddingSettings.capabilitySelectionByDomain.embedding;
  const activeEmbeddingBinding = activeEmbeddingSelection
    ? (embeddingSettings.capabilityBindingsById[
        activeEmbeddingSelection.bindingId
      ] ?? null)
    : null;
  const embeddingProviderSources = {
    ...embeddingSettings.providerSourceByDomain.embedding,
  };
  if (
    activeEmbeddingBinding?.domain === 'embedding' &&
    (activeEmbeddingBinding.source === 'byok' ||
      activeEmbeddingBinding.source === 'server')
  ) {
    // 中文：当前 Embedding 来源从正式 Binding 派生，不能被旧 Provider 镜像覆盖。
    embeddingProviderSources[activeEmbeddingBinding.providerId] =
      activeEmbeddingBinding.source;
  }
  if (
    rememberedEmbeddingSelection?.provider &&
    (rememberedEmbeddingSelection.source === 'byok' ||
      rememberedEmbeddingSelection.source === 'server')
  ) {
    // 中文：登录用户的账户记忆优先于前一账户留下的来源镜像。
    embeddingProviderSources[rememberedEmbeddingSelection.provider] =
      rememberedEmbeddingSelection.source;
  }

  const embeddingModelState: Partial<Record<string, string>> = {
    ...embeddingSettings.selectedModelByDomain.embedding,
  };
  for (const providerId of embeddingServerProviders) {
    const defaultModel =
      input.catalog.providersByDomain?.embedding?.providerConfigs?.[
        providerId
      ]?.defaultModel?.trim();
    if (defaultModel && !embeddingModelState[providerId]?.trim()) {
      // 中文：默认模型只供正式登录路由解析作候选；Binding 仍由下方唯一入口提交。
      embeddingModelState[providerId] = defaultModel;
    }
  }
  if (
    activeEmbeddingBinding?.domain === 'embedding' &&
    activeEmbeddingBinding.modelId?.trim()
  ) {
    embeddingModelState[activeEmbeddingBinding.providerId] =
      activeEmbeddingBinding.modelId;
  }
  if (
    rememberedEmbeddingSelection?.provider &&
    rememberedEmbeddingSelection.model?.trim() &&
    !(embeddingModelState[rememberedEmbeddingSelection.provider] ?? '').trim()
  ) {
    embeddingModelState[rememberedEmbeddingSelection.provider] =
      rememberedEmbeddingSelection.model.trim();
  }

  const embeddingActiveProfileId =
    embeddingSettings.byokActiveProfileId.trim() || 'default';
  const embeddingByokCredentialIds: Partial<Record<string, string>> = {};
  // 中文：共享 Server Provider 的 BYOK 只有正式 Binding/账户记忆能证明用户选择；
  // Server 目录刷新写入的 Provider 验证时间不能伪装成 BYOK 验证。
  const possibleEmbeddingByokProviders = new Set(
    nextEmbeddingProviders.filter(
      provider =>
        embeddingProviderSources[provider] === 'byok' &&
        !embeddingServerProviders.includes(provider) &&
        typeof embeddingSettings.lastValidatedAtByDomain.embedding[provider] ===
          'number' &&
        Number.isFinite(
          embeddingSettings.lastValidatedAtByDomain.embedding[provider]
        )
    )
  );
  if (
    rememberedEmbeddingSelection?.source === 'byok' &&
    rememberedEmbeddingSelection.provider
  ) {
    possibleEmbeddingByokProviders.add(rememberedEmbeddingSelection.provider);
  }
  if (
    activeEmbeddingBinding?.domain === 'embedding' &&
    activeEmbeddingBinding.source === 'byok'
  ) {
    possibleEmbeddingByokProviders.add(activeEmbeddingBinding.providerId);
  }
  for (const providerId of possibleEmbeddingByokProviders) {
    const activeCredentialId =
      activeEmbeddingBinding?.domain === 'embedding' &&
      activeEmbeddingBinding.providerId === providerId &&
      activeEmbeddingBinding.source === 'byok' &&
      activeEmbeddingBinding.secretsProfileId === embeddingActiveProfileId
        ? activeEmbeddingBinding.credentialId?.trim()
        : undefined;
    const credentialId =
      activeCredentialId ||
      (
        await input.resolveByokCredentialId?.({
          providerId,
          profileId: embeddingActiveProfileId,
        })
      )?.trim();
    if (credentialId) {
      embeddingByokCredentialIds[providerId] = credentialId;
    }
  }

  const embeddingModelStateWithCredentials = { ...embeddingModelState };
  for (const providerId of possibleEmbeddingByokProviders) {
    if (!embeddingByokCredentialIds[providerId]) {
      // 中文：没有当前档案的具体凭据时，不把 BYOK Provider 当成可恢复路由。
      embeddingModelStateWithCredentials[providerId] = '';
    }
  }
  const preserveActiveEmbedding =
    activeEmbeddingBinding?.domain === 'embedding' &&
    (!rememberedEmbeddingSelection?.provider ||
      (rememberedEmbeddingSelection.provider ===
        activeEmbeddingBinding.providerId &&
        rememberedEmbeddingSelection.source === activeEmbeddingBinding.source));
  const embeddingSelection =
    preserveActiveEmbedding &&
    (activeEmbeddingBinding.source === 'byok' ||
      activeEmbeddingBinding.source === 'server')
      ? {
          provider: activeEmbeddingBinding.providerId,
          source: activeEmbeddingBinding.source,
        }
      : resolveEmbeddingSelectionAfterLogin({
          availableProviders: nextEmbeddingProviders,
          serverManagedProviders: embeddingServerProviders,
          lastValidatedAt: embeddingSettings.lastValidatedAtByDomain.embedding,
          providerSource: embeddingProviderSources,
          selectedModelByProvider: embeddingModelStateWithCredentials,
          activeProvider:
            activeEmbeddingBinding?.domain === 'embedding'
              ? activeEmbeddingBinding.providerId
              : null,
          lastAuthenticatedProvider:
            hasEmbeddingRememberedSelection &&
            rememberedEmbeddingProvider &&
            nextEmbeddingProviders.includes(rememberedEmbeddingProvider)
              ? rememberedEmbeddingProvider
              : null,
          lastAuthenticatedProviderSource: hasEmbeddingRememberedSelection
            ? normalizeProviderSource(rememberedEmbeddingSelection?.source)
            : null,
        });

  let committedEmbeddingBinding: ReturnType<
    typeof createCapabilityBinding
  > | null = null;
  if (embeddingSelection.provider && embeddingSelection.source) {
    const rememberedRouteMatches =
      rememberedEmbeddingSelection?.provider === embeddingSelection.provider &&
      rememberedEmbeddingSelection.source === embeddingSelection.source;
    const activeRouteMatches =
      activeEmbeddingBinding?.providerId === embeddingSelection.provider &&
      activeEmbeddingBinding.source === embeddingSelection.source;
    const rememberedModel = rememberedRouteMatches
      ? rememberedEmbeddingSelection?.model?.trim()
      : undefined;
    const activeModel = activeRouteMatches
      ? activeEmbeddingBinding?.modelId?.trim()
      : undefined;
    const serverDefaultModel =
      embeddingSelection.source === 'server'
        ? input.catalog.providersByDomain?.embedding?.providerConfigs?.[
            embeddingSelection.provider
          ]?.defaultModel?.trim()
        : undefined;
    const modelId =
      rememberedModel ||
      activeModel ||
      embeddingModelState[embeddingSelection.provider]?.trim() ||
      serverDefaultModel ||
      '';
    const credentialId =
      embeddingSelection.source === 'byok'
        ? embeddingByokCredentialIds[embeddingSelection.provider]
        : undefined;
    const sourceCatalog =
      embeddingSelection.source === 'server'
        ? getCapabilityModelCatalog({
            catalogs: resolveSettings().capabilityModelCatalogs,
            domain: 'embedding',
            providerId: embeddingSelection.provider,
            source: 'server',
          })
        : credentialId
          ? getCapabilityModelCatalog({
              catalogs: resolveSettings().capabilityModelCatalogs,
              domain: 'embedding',
              providerId: embeddingSelection.provider,
              source: 'byok',
              credential: {
                secretsProfileId: embeddingActiveProfileId,
                credentialId,
              },
            })
          : undefined;
    const modelIsAvailable =
      modelId.length > 0 &&
      (sourceCatalog === undefined || sourceCatalog.includes(modelId));

    if (
      activeEmbeddingBinding?.validation !== 'invalid' &&
      nextEmbeddingProviders.includes(embeddingSelection.provider) &&
      modelIsAvailable &&
      (embeddingSelection.source !== 'byok' || credentialId)
    ) {
      const nextBinding = createCapabilityBinding({
        domain: 'embedding',
        providerId: embeddingSelection.provider,
        serviceId: 'embedding',
        source: embeddingSelection.source,
        secretsProfileId:
          embeddingSelection.source === 'byok'
            ? embeddingActiveProfileId
            : undefined,
        credentialId,
        modelId,
        validation: 'valid',
      });
      // 中文：Embedding 登录恢复通过唯一正式路由入口原子写入模型和凭据引用。
      input.settings.setCapabilityRoute(nextBinding, 'account_restore');
      const nextSelection =
        resolveSettings().capabilitySelectionByDomain.embedding;
      const nextSelectedBinding = nextSelection
        ? resolveCapabilitySelectionBinding(
            nextSelection,
            Object.values(resolveSettings().capabilityBindingsById)
          )
        : null;
      if (nextSelectedBinding?.bindingId === nextBinding.bindingId) {
        committedEmbeddingBinding = nextSelectedBinding;
      }
    }

    if (
      committedEmbeddingBinding &&
      (committedEmbeddingBinding.source === 'byok' ||
        committedEmbeddingBinding.source === 'server')
    ) {
      rememberSelectionIfMissing('embedding', {
        provider: committedEmbeddingBinding.providerId,
        source: committedEmbeddingBinding.source,
        model: committedEmbeddingBinding.modelId ?? null,
      });
    } else {
      notifyRestoreFailure(
        'embedding',
        embeddingSelection.provider,
        embeddingSelection.source
      );
    }
  } else {
    if (!activeEmbeddingBinding)
      input.settings.clearCapabilitySelection('embedding');
  }

  const settingsForEmbeddingHealth = resolveSettings();
  const selectedEmbeddingIdentity =
    settingsForEmbeddingHealth.capabilitySelectionByDomain.embedding;
  const selectedEmbeddingBinding = selectedEmbeddingIdentity
    ? settingsForEmbeddingHealth.capabilityBindingsById[
        selectedEmbeddingIdentity.bindingId
      ]
    : null;
  const selectedEmbeddingProvider =
    selectedEmbeddingBinding?.domain === 'embedding'
      ? selectedEmbeddingBinding.providerId
      : null;
  const selectedEmbeddingSource =
    selectedEmbeddingBinding?.domain === 'embedding' &&
    (selectedEmbeddingBinding.source === 'byok' ||
      selectedEmbeddingBinding.source === 'server')
      ? selectedEmbeddingBinding.source
      : null;
  applyProviderHealth({
    settings: input.settings,
    domain: 'embedding',
    providerId: selectedEmbeddingProvider,
    health:
      selectedEmbeddingProvider &&
      selectedEmbeddingSource &&
      selectedEmbeddingBinding?.domain === 'embedding'
        ? resolveEmbeddingProviderHealth({
            binding: selectedEmbeddingBinding,
            credentialBindings: Object.values(
              settingsForEmbeddingHealth.capabilityBindingsById
            ),
            providerId: selectedEmbeddingProvider,
            source: selectedEmbeddingSource,
            selectedModel: selectedEmbeddingBinding?.modelId ?? '',
            availableModels: getCapabilityModelCatalogForBinding({
              catalogs: settingsForEmbeddingHealth.capabilityModelCatalogs,
              binding: selectedEmbeddingBinding,
            }),
            lastValidatedAt:
              settingsForEmbeddingHealth.lastValidatedAtByDomain.embedding[
                selectedEmbeddingProvider
              ],
            serverManagedProviders: embeddingServerProviders,
          })
        : null,
  });
};
