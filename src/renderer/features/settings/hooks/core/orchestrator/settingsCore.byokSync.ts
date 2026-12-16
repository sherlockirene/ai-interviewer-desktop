// BYOK profile/key synchronization for settings core orchestrator.
import { useCallback, useEffect, useRef } from 'react';
import type { DomainProviderSets } from 'renderer/features/settings/model/providerDomain';
import { SETTINGS_PAGE_TEXT } from 'renderer/features/settings/ui/SettingsPage/text/settingsPageText';
import type {
  EmbeddingProviderId,
  ProviderSource,
} from 'renderer/store/settings/useSettingsStore';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import type { AiProviderId } from 'shared/ai/types';
import {
  type CapabilityBinding,
  createCapabilityBinding,
} from 'shared/capabilities/capabilitySelection';
import {
  buildAiProviderRecord,
  listProviderIdsByDomain,
  resolveBuiltinAiProviderManifest,
} from 'shared/providers';
import {
  type ByokSelectedKeyIds,
  type ByokSelectedKeyIdsByDomain,
  useByokKeysSummary,
} from '../../useByokKeysSummary';
import { useByokProfileSwitcher } from '../../useByokProfileSwitcher';
import { createAvailableProviderRemovalHandler } from './byokProviderStateFns';
import {
  projectFormalBindingCredentialSelection,
  resolveEmbeddingCapabilityRouteDecision,
} from './settingsCore.capabilityRouteSelection';
import {
  resolveAiProviderSourceState,
  resolveEmbeddingByokInitialSelections,
  resolveEmbeddingProviderSourceState,
  syncAiProvidersFromByok,
  syncDomainProvidersFromByok,
} from './settingsCore.providerSync';

const DEFAULT_AI_SOURCE_MAP = Object.fromEntries(
  Object.keys(buildAiProviderRecord(() => true))
    .filter(
      providerId =>
        resolveBuiltinAiProviderManifest(providerId)?.sourceCapabilities
          .byok === true
    )
    .map(providerId => [providerId, 'byok'])
) as Partial<Record<AiProviderId, ProviderSource>>;

const EMBEDDING_PROVIDER_IDS = listProviderIdsByDomain(
  'embedding'
) as EmbeddingProviderId[];

const DEFAULT_EMBEDDING_SOURCE_MAP = Object.fromEntries(
  EMBEDDING_PROVIDER_IDS.map(providerId => [providerId, 'byok'])
) as Partial<Record<EmbeddingProviderId, ProviderSource>>;

type ProviderValidationPort = {
  aiProviderSourceCapabilities: Partial<
    Record<AiProviderId, { byok: boolean; server: boolean }>
  >;
  onAvailableProviderRemove: (providerId: AiProviderId) => void;
  /** 中文：凭据被选中时按能力域补齐缺失模型目录，不改变正式路由。 */
  refreshByokModelCatalog?: (
    /** 中文：模型目录所属 Provider。 */
    providerId: AiProviderId,
    /** 中文：精确的安全凭据 ID。 */
    credentialId: string,
    /** 中文：精确的安全凭据档案 ID。 */
    secretsProfileId: string,
    /** 中文：本次凭据选择所属的能力域。 */
    domain: 'ai' | 'embedding'
  ) => Promise<void>;
};

export const useSettingCoreByokSync = (input: {
  persistedActiveProfileId: string;
  onPersistActiveProfileIdChange: (profileId: string) => void;
  byokKeysRefreshNonce: number;
  onByokKeysRefresh: () => void;
  availableProvidersByDomain: DomainProviderSets;
  serverManagedProvidersByDomain: DomainProviderSets;
  embeddingProvider: EmbeddingProviderId | null;
  aiProviderSourceByDomain: Partial<Record<AiProviderId, ProviderSource>>;
  embeddingProviderSourceByDomain: Partial<
    Record<EmbeddingProviderId, ProviderSource>
  >;
  setDomainAvailableProviders: (
    domain: 'embedding' | 'stt' | 'ocr',
    providers: string[]
  ) => void;
  setEmbeddingModel: (model: string) => void;
  /** 中文：必须提供正式路由原子写入口，避免档案切换只改投影。 */
  setCapabilityRoute: (binding: CapabilityBinding) => void;
  providerValidation: ProviderValidationPort;
}) => {
  const byokProfileSwitcher = useByokProfileSwitcher({
    persistedActiveProfileId: input.persistedActiveProfileId,
    onPersistActiveProfileIdChange: input.onPersistActiveProfileIdChange,
  });

  const aiSourceByProfileRef = useRef<
    Record<string, Record<AiProviderId, ProviderSource>>
  >({});
  const embeddingSourceByProfileRef = useRef<
    Record<string, Record<EmbeddingProviderId, ProviderSource>>
  >({});
  const aiSourceEffectProfileRef = useRef(byokProfileSwitcher.activeProfileId);
  const embeddingSourceEffectProfileRef = useRef(
    byokProfileSwitcher.activeProfileId
  );
  const lastByokProfileRef = useRef(byokProfileSwitcher.activeProfileId);
  const lastByokDomainProfileRef = useRef(byokProfileSwitcher.activeProfileId);

  useEffect(() => {
    const activeProfileId = byokProfileSwitcher.activeProfileId;
    if (aiSourceEffectProfileRef.current !== activeProfileId) {
      aiSourceEffectProfileRef.current = activeProfileId;
      return;
    }
    const settings = useSettingsStore.getState();
    const aiSourceByDomain = settings.providerSourceByDomain.ai as Partial<
      Record<AiProviderId, ProviderSource>
    >;
    aiSourceByProfileRef.current[byokProfileSwitcher.activeProfileId] =
      Object.fromEntries(
        (Object.keys(DEFAULT_AI_SOURCE_MAP) as AiProviderId[]).map(
          providerId => [providerId, aiSourceByDomain[providerId] ?? 'byok']
        )
      ) as Record<AiProviderId, ProviderSource>;
  }, [byokProfileSwitcher.activeProfileId, input.aiProviderSourceByDomain]);

  useEffect(() => {
    const activeProfileId = byokProfileSwitcher.activeProfileId;
    if (embeddingSourceEffectProfileRef.current !== activeProfileId) {
      embeddingSourceEffectProfileRef.current = activeProfileId;
      return;
    }
    const settings = useSettingsStore.getState();
    const embeddingSourceByDomain = settings.providerSourceByDomain
      .embedding as Partial<Record<EmbeddingProviderId, ProviderSource>>;
    embeddingSourceByProfileRef.current[byokProfileSwitcher.activeProfileId] =
      Object.fromEntries(
        EMBEDDING_PROVIDER_IDS.map(providerId => [
          providerId,
          embeddingSourceByDomain[providerId] ?? 'byok',
        ])
      ) as Record<EmbeddingProviderId, ProviderSource>;
  }, [
    byokProfileSwitcher.activeProfileId,
    input.embeddingProviderSourceByDomain,
  ]);

  const handleByokProvidersChange = useCallback(
    (providers: AiProviderId[], selectedKeyIds: ByokSelectedKeyIds) => {
      const settings = useSettingsStore.getState();
      const profileChanged =
        lastByokProfileRef.current !== byokProfileSwitcher.activeProfileId;
      lastByokProfileRef.current = byokProfileSwitcher.activeProfileId;
      const profileAiSourceMap =
        aiSourceByProfileRef.current[byokProfileSwitcher.activeProfileId] ??
        DEFAULT_AI_SOURCE_MAP;
      const currentSelection = settings.capabilitySelectionByDomain?.ai;
      const currentBinding = currentSelection
        ? settings.capabilityBindingsById?.[currentSelection.bindingId]
        : undefined;
      const resolved = syncAiProvidersFromByok({
        currentAvailableProviders: settings.aiAvailableProviders,
        serverManagedProviders: settings.aiServerManagedProviders,
        byokProviders: providers,
        profileChanged,
        sourceMap: profileChanged
          ? profileAiSourceMap
          : settings.providerSourceByDomain.ai,
        profileSourceMap: profileAiSourceMap,
        // 中文：档案切换以正式 Binding 为准；旧 Provider 镜像不能决定当前路由。
        activeProvider:
          currentBinding?.domain === 'ai'
            ? (currentBinding.providerId as AiProviderId)
            : null,
      });
      const currentAvailableProviders = settings.aiAvailableProviders;
      const hasChanged =
        resolved.nextAvailableProviders.length !==
          currentAvailableProviders.length ||
        resolved.nextAvailableProviders.some(
          provider => !currentAvailableProviders.includes(provider)
        );
      if (hasChanged) {
        settings.setAiAvailableProviders(resolved.nextAvailableProviders);
      }
      if (profileChanged) {
        for (const providerId of Object.keys(
          resolved.nextSourceMap
        ) as AiProviderId[]) {
          if (
            resolved.nextSourceMap[providerId] !==
            settings.providerSourceByDomain.ai[providerId]
          ) {
            settings.setDomainProviderSource(
              'ai',
              providerId,
              resolved.nextSourceMap[providerId] as ProviderSource
            );
          }
        }
        // 中文：账户切换时不能只改 Provider 镜像；正式选择必须带上
        // 新档案对应的完整 Binding，避免旧凭据继续被运行时使用。
        if (resolved.nextActiveProvider) {
          const previousSelection = currentSelection;
          const previousBinding = currentBinding;
          const source =
            resolved.nextSourceMap[resolved.nextActiveProvider] ??
            (settings.serverManagedProvidersByDomain.ai.includes(
              resolved.nextActiveProvider
            )
              ? 'server'
              : 'byok');
          const credentialId =
            source === 'byok'
              ? selectedKeyIds[resolved.nextActiveProvider]?.trim()
              : undefined;
          if (source === 'byok' && !credentialId) {
            // 中文：新档案没有对应 key 时清除旧路由，禁止继续使用旧档案凭据。
            settings.clearCapabilitySelection('ai');
          } else {
            input.setCapabilityRoute(
              createCapabilityBinding({
                domain: 'ai',
                providerId: resolved.nextActiveProvider,
                serviceId:
                  previousBinding?.providerId === resolved.nextActiveProvider
                    ? previousBinding.serviceId
                    : 'llm',
                source,
                secretsProfileId:
                  source === 'byok'
                    ? byokProfileSwitcher.activeProfileId.trim() || 'default'
                    : undefined,
                credentialId,
                modelId:
                  previousBinding?.modelId ??
                  previousSelection?.modelId ??
                  settings.selectedModelByDomain?.ai?.[
                    resolved.nextActiveProvider
                  ] ??
                  settings.providerConfigs?.[resolved.nextActiveProvider]
                    ?.model,
                validation: 'valid',
              })
            );
          }
        } else {
          settings.clearCapabilitySelection('ai');
        }
      }
      aiSourceByProfileRef.current[byokProfileSwitcher.activeProfileId] = {
        ...resolved.nextSourceMap,
      } as Record<AiProviderId, ProviderSource>;
    },
    [byokProfileSwitcher.activeProfileId, input.setCapabilityRoute]
  );

  const handleByokProvidersByDomainChange = useCallback(
    (
      providersByDomain: DomainProviderSets,
      selectedKeyIdsByDomain: ByokSelectedKeyIdsByDomain
    ) => {
      const settings = useSettingsStore.getState();
      const profileChanged =
        lastByokDomainProfileRef.current !==
        byokProfileSwitcher.activeProfileId;
      lastByokDomainProfileRef.current = byokProfileSwitcher.activeProfileId;
      const currentAvailableProvidersByDomain =
        settings.availableProvidersByDomain as DomainProviderSets;
      const currentServerManagedProvidersByDomain =
        settings.serverManagedProvidersByDomain as DomainProviderSets;
      const currentEmbeddingSelection =
        settings.capabilitySelectionByDomain?.embedding;
      const currentEmbeddingBinding = currentEmbeddingSelection
        ? settings.capabilityBindingsById?.[currentEmbeddingSelection.bindingId]
        : undefined;
      const currentEmbeddingProvider =
        currentEmbeddingBinding?.domain === 'embedding'
          ? (currentEmbeddingBinding.providerId as EmbeddingProviderId)
          : null;
      const currentEmbeddingSourceByDomain = settings.providerSourceByDomain
        .embedding as Partial<Record<EmbeddingProviderId, ProviderSource>>;
      const next = syncDomainProvidersFromByok({
        current: currentAvailableProvidersByDomain,
        serverManaged: currentServerManagedProvidersByDomain,
        byok: providersByDomain,
        profileChanged,
        currentEmbeddingProvider,
      });
      input.setDomainAvailableProviders('embedding', next.next.embedding);
      input.setDomainAvailableProviders('stt', next.next.stt);
      input.setDomainAvailableProviders('ocr', next.next.ocr);
      if (profileChanged) {
        const profileEmbeddingSourceMap =
          embeddingSourceByProfileRef.current[
            byokProfileSwitcher.activeProfileId
          ] ?? DEFAULT_EMBEDDING_SOURCE_MAP;
        for (const providerId of EMBEDDING_PROVIDER_IDS) {
          const hasByok = providersByDomain.embedding.includes(providerId);
          const hasServer =
            currentServerManagedProvidersByDomain.embedding.includes(
              providerId
            );
          const nextSource =
            hasByok &&
            profileEmbeddingSourceMap[providerId] === 'server' &&
            hasServer
              ? 'server'
              : hasByok
                ? 'byok'
                : hasServer
                  ? 'server'
                  : profileEmbeddingSourceMap[providerId];
          if (nextSource !== currentEmbeddingSourceByDomain[providerId]) {
            settings.setDomainProviderSource(
              'embedding',
              providerId,
              nextSource
            );
          }
        }

        // 中文：Embedding 的正式路由也随档案切换；只更新当前仍可用的完整绑定，
        // 不用 Provider 镜像在请求时重新猜凭据。
        const selection = currentEmbeddingSelection;
        const binding = currentEmbeddingBinding;
        const selectedProvider =
          (binding?.providerId as EmbeddingProviderId | undefined) ??
          currentEmbeddingProvider;
        if (
          binding &&
          selectedProvider &&
          next.next.embedding.includes(selectedProvider)
        ) {
          const source =
            embeddingSourceByProfileRef.current[
              byokProfileSwitcher.activeProfileId
            ]?.[selectedProvider] ??
            currentEmbeddingSourceByDomain[selectedProvider] ??
            (currentServerManagedProvidersByDomain.embedding.includes(
              selectedProvider
            )
              ? 'server'
              : 'byok');
          const effectiveSource =
            source === 'server' &&
            !currentServerManagedProvidersByDomain.embedding.includes(
              selectedProvider
            )
              ? 'byok'
              : source;
          const credentialId =
            effectiveSource === 'byok'
              ? selectedKeyIdsByDomain.embedding[selectedProvider]?.trim()
              : undefined;
          if (effectiveSource === 'byok' && !credentialId) {
            // 中文：新档案没有对应 key 时清除旧路由，禁止继续使用旧档案凭据。
            settings.clearCapabilitySelection('embedding');
          } else {
            input.setCapabilityRoute(
              createCapabilityBinding({
                domain: 'embedding',
                providerId: selectedProvider,
                serviceId: binding.serviceId,
                source: effectiveSource,
                secretsProfileId:
                  effectiveSource === 'byok'
                    ? byokProfileSwitcher.activeProfileId.trim() || 'default'
                    : undefined,
                credentialId,
                modelId: selection?.modelId ?? binding.modelId,
                validation: 'valid',
              })
            );
          }
        }
      }
    },
    [
      byokProfileSwitcher.activeProfileId,
      input.setDomainAvailableProviders,
      input.setCapabilityRoute,
    ]
  );

  const byokKeysSummary = useByokKeysSummary({
    activeProfileId: byokProfileSwitcher.activeProfileId,
    refreshNonce: input.byokKeysRefreshNonce,
    onCredentialSelected: (providerId, credentialId, profileId, domain) =>
      input.providerValidation.refreshByokModelCatalog?.(
        providerId,
        credentialId,
        profileId,
        domain
      ),
    onByokProvidersChange: handleByokProvidersChange,
    onByokProvidersByDomainChange: handleByokProvidersByDomainChange,
    onByokKeysEmpty: input.providerValidation.onAvailableProviderRemove,
  });

  // 中文：目录发布可能晚于凭据摘要；设置父 Hook 订阅 Store，目录变化也要重新初始化。
  const embeddingCatalogs = useSettingsStore.getState().capabilityModelCatalogs;
  useEffect(() => {
    const settings = useSettingsStore.getState();
    for (const change of resolveEmbeddingByokInitialSelections({
      settings,
      profileId: byokProfileSwitcher.activeProfileId,
      selectedCredentialIds: byokKeysSummary.selectedKeyIdByEmbeddingProvider,
    })) {
      if (change.initializeSource) {
        settings.setDomainProviderSource(
          'embedding',
          change.providerId,
          'byok'
        );
      }
      if (change.modelId) {
        settings.setDomainSelectedModel(
          'embedding',
          change.providerId,
          change.modelId
        );
      }
      // 中文：默认模型与点击选择共用 Binding/Store 提交；后续候选不能覆盖已选路由。
      const current = useSettingsStore.getState();
      if (change.activate && !current.capabilitySelectionByDomain.embedding) {
        const decision = resolveEmbeddingCapabilityRouteDecision({
          settings: current,
          providerId: change.providerId,
          modelId:
            current.selectedModelByDomain.embedding[change.providerId] ?? '',
          credentialId:
            byokKeysSummary.selectedKeyIdByEmbeddingProvider[change.providerId],
        });
        if (decision.kind !== 'unavailable')
          input.setCapabilityRoute(decision.binding);
      }
    }
  }, [
    byokProfileSwitcher.activeProfileId,
    byokKeysSummary.selectedKeyIdByEmbeddingProvider,
    embeddingCatalogs,
    input.embeddingProviderSourceByDomain,
    input.setCapabilityRoute,
  ]);

  const projectBindingCredentialSelection = (
    /** 中文：需要投影凭据选择的模型能力域。 */
    domain: 'ai' | 'embedding',
    /** 中文：安全摘要 Hook 当前值；正式 Binding 存在时以它为准。 */
    selectedIds: Record<AiProviderId, string>
  ): Record<AiProviderId, string> => {
    const settings = useSettingsStore.getState();
    const selection = settings.capabilitySelectionByDomain?.[domain];
    const binding = selection
      ? settings.capabilityBindingsById?.[selection.bindingId]
      : undefined;
    const activeProfileId =
      byokProfileSwitcher.activeProfileId.trim() || 'default';
    return projectFormalBindingCredentialSelection({
      domain,
      selectedIds,
      activeProfileId,
      binding,
      credentialExists: (providerId, credentialId) =>
        (byokKeysSummary.summaries[providerId as AiProviderId] ?? []).some(
          summary => summary.credentialId === credentialId
        ),
    }) as Record<AiProviderId, string>;
  };
  const selectedKeyIdByAiProvider = projectBindingCredentialSelection(
    'ai',
    byokKeysSummary.selectedKeyIdByAiProvider
  );
  const selectedKeyIdByEmbeddingProvider = projectBindingCredentialSelection(
    'embedding',
    byokKeysSummary.selectedKeyIdByEmbeddingProvider
  );
  const byokKeysSummaryWithFormalSelection = {
    ...byokKeysSummary,
    selectedKeyIdByAiProvider,
    selectedKeyIdByEmbeddingProvider,
  };

  useEffect(() => {
    const settings = useSettingsStore.getState();
    const activeProfileId =
      byokProfileSwitcher.activeProfileId.trim() || 'default';
    const domains = [
      {
        domain: 'ai' as const,
        selectedCredentialIds: byokKeysSummary.selectedKeyIdByAiProvider,
      },
      {
        domain: 'embedding' as const,
        selectedCredentialIds: byokKeysSummary.selectedKeyIdByEmbeddingProvider,
      },
    ];
    for (const item of domains) {
      const selection = settings.capabilitySelectionByDomain?.[item.domain];
      const binding = selection
        ? settings.capabilityBindingsById?.[selection.bindingId]
        : undefined;
      if (
        binding?.domain !== item.domain ||
        binding.source !== 'byok' ||
        binding.secretsProfileId !== activeProfileId ||
        binding.credentialId
      ) {
        continue;
      }
      const credentialId =
        item.selectedCredentialIds[binding.providerId as AiProviderId]?.trim();
      if (!credentialId) {
        continue;
      }
      // 中文：旧 Binding 或档案切换后的 Binding 只在设置层从当前档案摘要补齐
      // 非敏感凭据 ID；请求执行期不再回读活动档案或最近使用的 key。
      input.setCapabilityRoute(
        createCapabilityBinding({
          domain: binding.domain,
          providerId: binding.providerId,
          serviceId: binding.serviceId,
          source: binding.source,
          secretsProfileId: activeProfileId,
          credentialId,
          modelId: binding.modelId,
          validation: binding.validation,
          validationReason: binding.validationReason,
        })
      );
    }
  }, [
    byokProfileSwitcher.activeProfileId,
    byokKeysSummary.selectedKeyIdByAiProvider,
    byokKeysSummary.selectedKeyIdByEmbeddingProvider,
    input.setCapabilityRoute,
  ]);

  // 中文：来源能力只用于设置页展示和凭据移除策略；异步摘要初始为空，不能据此改写正式路由。
  const aiSourceState = resolveAiProviderSourceState({
    byokSummaries: byokKeysSummary.summaries,
    serverManagedAiProviders: input.serverManagedProvidersByDomain
      .ai as AiProviderId[],
    preferredSource: input.aiProviderSourceByDomain,
  });

  const handleAvailableProviderRemove = useCallback(
    async (providerId: AiProviderId) => {
      const profileId = byokProfileSwitcher.activeProfileId;
      const removeProvider = createAvailableProviderRemovalHandler({
        sourceCapabilities: aiSourceState.capabilities,
        keySummaries: byokKeysSummary.summaries,
        profileId,
        byokSecretsApi:
          typeof window === 'undefined' ? undefined : window.App?.byokSecrets,
        confirmRemoval:
          typeof window !== 'undefined' && window.confirm
            ? () =>
                window.confirm(
                  SETTINGS_PAGE_TEXT.providerSettings.available
                    .removeByokConfirm
                )
            : undefined,
        onCredentialDeleted: (
          deletedProviderId,
          secretsProfileId,
          credentialId
        ) => {
          // 中文：安全存储确认删除后，统一清理该凭据的所有能力域引用。
          useSettingsStore
            .getState()
            .removeByokCredentialReferences(deletedProviderId, {
              secretsProfileId,
              credentialId,
            });
        },
        onAvailableProviderRemove:
          input.providerValidation.onAvailableProviderRemove,
        onByokKeysRefresh: input.onByokKeysRefresh,
      });
      await removeProvider(providerId);
    },
    [
      aiSourceState.capabilities,
      byokKeysSummary.summaries,
      byokProfileSwitcher.activeProfileId,
      input.providerValidation,
      input.onByokKeysRefresh,
    ]
  );

  const embeddingSourceState = resolveEmbeddingProviderSourceState({
    byokSummaries: byokKeysSummary.summaries,
    serverManagedEmbeddingProviders:
      input.serverManagedProvidersByDomain.embedding,
    preferredSource:
      embeddingSourceByProfileRef.current[
        byokProfileSwitcher.activeProfileId
      ] ?? input.embeddingProviderSourceByDomain,
  });

  return {
    byokProfileSwitcher,
    byokKeysSummary: byokKeysSummaryWithFormalSelection,
    aiProviderSourceCapabilities: aiSourceState.capabilities,
    aiProviderOrigins: aiSourceState.origins,
    handleAvailableProviderRemove,
    embeddingProviderSourceCapabilities: embeddingSourceState.capabilities,
    embeddingProviderOrigins: embeddingSourceState.origins,
  };
};
