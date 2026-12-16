import {
  type CapabilityProviderSource,
  isValidSttProviderBySource,
  resolveProviderSelection,
} from 'renderer/application/domain/providers/domainSelectionResolver';
import {
  applyProviderHealth,
  reconcileSelectedModelValidation,
  resolveAiProviderHealth,
  resolveEmbeddingProviderHealth,
  resolveSttProviderHealth,
  shouldKeepSelectedProviderVisible,
} from 'renderer/application/domain/providers/providerHealthState';
// Server-managed capabilities cleanup for AuthSessionService.
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import type {
  ProviderSource,
  SttProviderSource,
} from 'renderer/store/settings/useSettingsStore';
import {
  type CapabilityBinding,
  findUsableCapabilityBinding,
  isCapabilityBindingUsable,
} from 'shared/capabilities/capabilitySelection';
import { getCapabilityModelCatalogForBinding } from 'shared/capabilities/modelCatalog';
import { isSttSourceSupported } from 'shared/stt/providerCapabilities';
import type { SttProviderId } from 'shared/stt/types';
import { syncTtsProviderCatalog } from './catalogSync/ttsCatalogSync';
import { computeDomainCleanup } from './domainCapabilityCleanup';

type SettingsStore = ReturnType<typeof useSettingsStore.getState>;

/** 中文：AI/Embedding 的模型路由只允许 BYOK 或 Server 来源。 */
type RemoteModelCapabilityBinding = CapabilityBinding & {
  source: 'byok' | 'server';
};

/** 中文：在通用 Binding 类型中收窄模型能力域允许的非本地来源。 */
const isRemoteModelCapabilityBinding = (
  binding: CapabilityBinding | null
): binding is RemoteModelCapabilityBinding =>
  binding?.source === 'byok' || binding?.source === 'server';

/** 中文：只承认同时具有有效 Binding 与非空模型的 AI/Embedding BYOK 回退路由。 */
const hasUsableModelBinding = (input: {
  /** 中文：需要检查的模型能力域。 */
  domain: 'ai' | 'embedding';
  /** 中文：候选 Binding 所属的 Provider。 */
  providerId: string;
  /** 中文：候选回退路由必须来自 BYOK。 */
  source: 'byok';
  /** 中文：AI 与 Embedding 各自固定使用的 Service。 */
  serviceId: 'llm' | 'embedding';
  /** 中文：设置单例当前保存的全部能力绑定。 */
  bindings: readonly CapabilityBinding[];
}): boolean => {
  const binding = findUsableCapabilityBinding({
    bindings: input.bindings,
    domain: input.domain,
    providerId: input.providerId,
    source: input.source,
    preferredServiceId: input.serviceId,
  });
  return Boolean(binding?.modelId?.trim());
};

/** 中文：Server 撤权只清除 Server-only 时间戳，不能擦掉有效 BYOK Binding 的验证时间。 */
const preserveByokValidationTimestamps = (input: {
  /** 中文：当前能力域已验证的完整 Binding。 */
  bindings: readonly CapabilityBinding[];
  /** 中文：需要保留 BYOK 验证事实的模型能力域。 */
  domain: 'ai' | 'embedding';
  /** 中文：该能力域唯一对应的 Service。 */
  serviceId: 'llm' | 'embedding';
  /** 中文：清理前按 Provider 保存的验证时间。 */
  lastValidatedAt: Partial<Record<string, number | null>>;
  /** 中文：领域清理初步计算出的验证时间，需要按有效 BYOK Binding 修正。 */
  nextLastValidatedAt: Partial<Record<string, number | null>>;
}): Partial<Record<string, number | null>> => {
  const nextLastValidatedAt = { ...input.nextLastValidatedAt };
  for (const binding of input.bindings) {
    if (
      binding.domain !== input.domain ||
      binding.serviceId !== input.serviceId ||
      binding.source !== 'byok' ||
      !binding.modelId?.trim() ||
      !isCapabilityBindingUsable(binding)
    ) {
      continue;
    }
    const validatedAt = input.lastValidatedAt[binding.providerId];
    if (typeof validatedAt === 'number' && Number.isFinite(validatedAt)) {
      nextLastValidatedAt[binding.providerId] = validatedAt;
    }
  }
  return nextLastValidatedAt;
};

export type ClearServerManagedCapabilitiesInput = {
  captureAuthenticatedSelection: boolean;
  authenticatedUserId: string | null;
};

export const clearServerManagedCapabilities = (
  input: ClearServerManagedCapabilitiesInput
): void => {
  reconcileSelectedModelValidation(useSettingsStore.getState());
  const settings = useSettingsStore.getState();
  syncTtsProviderCatalog({
    catalog: { aiProviders: [], sttProviders: [] },
    settings,
    getLatestSettings: useSettingsStore.getState,
  });
  const aiSourceBeforeCleanup = {
    ...settings.providerSourceByDomain.ai,
  };
  const embeddingSourceBeforeCleanup = {
    ...settings.providerSourceByDomain.embedding,
  };
  /** 中文：AI/Embedding 的账户记忆和清理判断必须从正式 Binding 派生。 */
  const capabilityBindings = Object.values(
    settings.capabilityBindingsById ?? {}
  );
  // 中文：清理读取用户选择身份，而非可执行性；失效的 BYOK 仍必须保留。
  const aiSelectionId = settings.capabilitySelectionByDomain?.ai?.bindingId;
  const resolvedAiBinding = aiSelectionId
    ? settings.capabilityBindingsById?.[aiSelectionId]
    : undefined;
  /** 中文：AI 的正式可执行来源仅允许 BYOK/Server，不接受其他域的本地能力绑定。 */
  const formalAiBinding =
    resolvedAiBinding?.domain === 'ai' &&
    isRemoteModelCapabilityBinding(resolvedAiBinding)
      ? resolvedAiBinding
      : null;
  const embeddingSelectionId =
    settings.capabilitySelectionByDomain?.embedding?.bindingId;
  const resolvedEmbeddingBinding = embeddingSelectionId
    ? settings.capabilityBindingsById?.[embeddingSelectionId]
    : undefined;
  /** 中文：Embedding 的正式可执行来源仅允许 BYOK/Server。 */
  const formalEmbeddingBinding =
    resolvedEmbeddingBinding?.domain === 'embedding' &&
    isRemoteModelCapabilityBinding(resolvedEmbeddingBinding)
      ? resolvedEmbeddingBinding
      : null;
  if (formalAiBinding) {
    aiSourceBeforeCleanup[formalAiBinding.providerId] = formalAiBinding.source;
  }
  if (formalEmbeddingBinding) {
    embeddingSourceBeforeCleanup[formalEmbeddingBinding.providerId] =
      formalEmbeddingBinding.source;
  }
  /** 中文：STT 的可执行选择和来源只从正式 Binding/Selection 派生。 */
  const usableSttBindings = capabilityBindings.filter(
    binding => binding.domain === 'stt' && isCapabilityBindingUsable(binding)
  );
  const formalSttSelection = settings.capabilitySelectionByDomain?.stt;
  const formalSttBinding = formalSttSelection
    ? (usableSttBindings.find(
        binding => binding.bindingId === formalSttSelection.bindingId
      ) ?? null)
    : null;
  /** 中文：登出清理前冻结运行时目录中的 STT Server Provider，不能使用生产静态名单。 */
  const sttServerManagedProvidersBeforeCleanup = [
    ...(settings.serverManagedProvidersByDomain.stt ?? []),
  ];
  /** 中文：Embedding 的 Server 列表也要在清空设置前保存，避免后续逐项清理失效。 */
  const embeddingServerManagedProvidersBeforeCleanup = [
    ...(settings.serverManagedProvidersByDomain.embedding ?? []),
  ];
  const resolveAiModel = (providerId: string): string | null => {
    const model =
      settings.selectedModelByDomain.ai[providerId] ??
      settings.providerConfigs[providerId]?.model ??
      '';
    return model.trim() ? model : null;
  };
  const resolveEmbeddingModel = (providerId: string): string | null => {
    const model = settings.selectedModelByDomain.embedding[providerId] ?? '';
    return model.trim() ? model : null;
  };
  const shouldCaptureAuthenticatedSelection =
    input.captureAuthenticatedSelection ?? false;
  if (shouldCaptureAuthenticatedSelection) {
    if (input.authenticatedUserId) {
      const aiBinding = formalAiBinding;
      settings.setDomainLastAuthenticatedSelectionForUser(
        input.authenticatedUserId,
        'ai',
        {
          provider: aiBinding?.providerId ?? null,
          source: aiBinding?.source ?? null,
          model: aiBinding?.modelId?.trim() || null,
        }
      );
      const sttProvider = (formalSttBinding?.providerId ??
        null) as SttProviderId | null;
      const sttSource = formalSttBinding?.source ?? null;
      // 中文：local 是机器级能力，不写入账户记忆，避免跨设备恢复错误来源。
      if (sttSource !== 'local') {
        settings.setDomainLastAuthenticatedSelectionForUser(
          input.authenticatedUserId,
          'stt',
          {
            provider: sttProvider,
            source: sttSource,
            model: null,
          }
        );
      }
      const embeddingBinding = formalEmbeddingBinding;
      settings.setDomainLastAuthenticatedSelectionForUser(
        input.authenticatedUserId,
        'embedding',
        {
          provider: embeddingBinding?.providerId ?? null,
          source: embeddingBinding?.source ?? null,
          model: embeddingBinding?.modelId?.trim() || null,
        }
      );
    }
  }
  // ========== AI Domain Cleanup ==========
  const aiModelByProvider = Object.fromEntries(
    settings.aiAvailableProviders.map(providerId => [
      providerId,
      resolveAiModel(providerId) ?? '',
    ])
  );
  if (formalAiBinding?.modelId?.trim()) {
    aiModelByProvider[formalAiBinding.providerId] = formalAiBinding.modelId;
  }
  const aiCleanup = computeDomainCleanup<string, ProviderSource>({
    domain: 'ai',
    availableProviders: settings.aiAvailableProviders,
    serverManagedProviders: settings.aiServerManagedProviders,
    sourceByProvider: aiSourceBeforeCleanup,
    selectedProvider: formalAiBinding?.providerId ?? null,
    lastValidatedAt: settings.aiLastValidatedAt,
    modelByProvider: aiModelByProvider,
  });
  const aiProviderToKeepVisible =
    formalAiBinding?.source === 'byok' ||
    (formalAiBinding?.source === 'server' &&
      hasUsableModelBinding({
        bindings: capabilityBindings,
        domain: 'ai',
        providerId: formalAiBinding.providerId,
        source: 'byok',
        serviceId: 'llm',
      }))
      ? formalAiBinding.providerId
      : null;
  const nextAiProvidersWithSelection = shouldKeepSelectedProviderVisible({
    selectedProvider: aiProviderToKeepVisible,
    availableProviders: aiCleanup.nextProviders,
  });
  // ========== STT Domain Cleanup ==========
  const sttSourceBeforeCleanup: Partial<
    Record<SttProviderId, SttProviderSource>
  > = {};
  for (const providerId of settings.availableProvidersByDomain
    .stt as SttProviderId[]) {
    const providerBindings = usableSttBindings.filter(
      binding => binding.providerId === providerId
    );
    const selectedBindingSource =
      formalSttBinding?.providerId === providerId
        ? formalSttBinding.source
        : null;
    const source =
      selectedBindingSource ??
      (providerBindings.some(binding => binding.source === 'local')
        ? 'local'
        : providerBindings.some(binding => binding.source === 'byok')
          ? 'byok'
          : sttServerManagedProvidersBeforeCleanup.includes(providerId)
            ? 'server'
            : null);
    if (source) {
      sttSourceBeforeCleanup[providerId] = source;
    }
  }
  const hasUsableSttBinding = (providerId: SttProviderId): boolean =>
    usableSttBindings.some(binding => binding.providerId === providerId);
  const hasValidSttByokBinding = (providerId: SttProviderId): boolean => {
    if (!isSttSourceSupported(providerId, 'byok')) {
      return false;
    }
    const hasBinding = usableSttBindings.some(
      binding => binding.providerId === providerId && binding.source === 'byok'
    );
    // 中文：时间戳只能用于展示/诊断，不能在正式 Binding 缺失时重新证明凭据有效。
    return hasBinding;
  };
  const sttCleanup = computeDomainCleanup<SttProviderId, SttProviderSource>({
    domain: 'stt',
    availableProviders: settings.availableProvidersByDomain
      .stt as SttProviderId[],
    serverManagedProviders:
      sttServerManagedProvidersBeforeCleanup as SttProviderId[],
    sourceByProvider: sttSourceBeforeCleanup,
    selectedProvider: (formalSttBinding?.providerId ??
      null) as SttProviderId | null,
    lastValidatedAt: settings.sttLastValidatedAt,
    /** 中文：双能力清理只把已验证的 BYOK Binding 当作 BYOK 凭据，不能把 Server Binding 算进去。 */
    hasByokCredentials: provider =>
      usableSttBindings.some(
        binding => binding.providerId === provider && binding.source === 'byok'
      ),
  });
  const validSttByokProviders = usableSttBindings
    .filter(binding => binding.source === 'byok')
    .map(binding => binding.providerId);
  // 中文：本地或 BYOK 的 STT 选择在登出后仍可见；Server-only 选择不能伪装成可用。
  const selectedSttProvider = (formalSttBinding?.providerId ??
    null) as SttProviderId | null;
  const selectedSttSource = formalSttBinding?.source ?? null;
  const shouldKeepSttVisible =
    selectedSttProvider &&
    (selectedSttSource === 'local' || sttCleanup.shouldKeepSelection);
  const nextSttProvidersWithSelection: SttProviderId[] = shouldKeepSttVisible
    ? (shouldKeepSelectedProviderVisible({
        selectedProvider: selectedSttProvider,
        availableProviders: sttCleanup.nextProviders,
      }) as SttProviderId[])
    : (sttCleanup.nextProviders as SttProviderId[]);
  // ========== Embedding Domain Cleanup ==========
  const embeddingModelByProvider = Object.fromEntries(
    settings.availableProvidersByDomain.embedding.map(providerId => [
      providerId,
      resolveEmbeddingModel(providerId) ?? '',
    ])
  );
  if (formalEmbeddingBinding?.modelId?.trim()) {
    embeddingModelByProvider[formalEmbeddingBinding.providerId] =
      formalEmbeddingBinding.modelId;
  }
  const embeddingCleanup = computeDomainCleanup<string, ProviderSource>({
    domain: 'embedding',
    availableProviders: settings.availableProvidersByDomain.embedding,
    serverManagedProviders: settings.serverManagedProvidersByDomain.embedding,
    sourceByProvider: embeddingSourceBeforeCleanup,
    selectedProvider: formalEmbeddingBinding?.providerId ?? null,
    lastValidatedAt: settings.lastValidatedAtByDomain.embedding,
    modelByProvider: embeddingModelByProvider,
  });
  // 中文：登出后只保留原本就是 BYOK 的 Embedding 选择；Server 选择不能靠“保留选中项”
  // 伪装成可用 Provider，否则执行层会看到一个已经失效的 Server 路由。
  const embeddingProviderToKeepVisible =
    formalEmbeddingBinding?.source === 'byok' ||
    (formalEmbeddingBinding?.source === 'server' &&
      hasUsableModelBinding({
        bindings: capabilityBindings,
        domain: 'embedding',
        providerId: formalEmbeddingBinding.providerId,
        source: 'byok',
        serviceId: 'embedding',
      }))
      ? formalEmbeddingBinding.providerId
      : null;
  const nextEmbeddingProvidersWithSelection = shouldKeepSelectedProviderVisible(
    {
      selectedProvider: embeddingProviderToKeepVisible,
      availableProviders: embeddingCleanup.nextProviders,
    }
  );
  for (const provider of settings.aiServerManagedProviders) {
    settings.setDomainProviderSource('ai', provider, 'byok');
    settings.setCapabilityModelCatalog('ai', provider, 'server', []);
  }
  for (const provider of embeddingServerManagedProvidersBeforeCleanup) {
    settings.setDomainProviderSource('embedding', provider, 'byok');
    settings.setCapabilityModelCatalog('embedding', provider, 'server', []);
  }
  const nextAiLastValidatedAt = preserveByokValidationTimestamps({
    bindings: capabilityBindings,
    domain: 'ai',
    serviceId: 'llm',
    lastValidatedAt: settings.aiLastValidatedAt,
    nextLastValidatedAt: aiCleanup.nextLastValidatedAt,
  });
  const nextEmbeddingLastValidatedAt = preserveByokValidationTimestamps({
    bindings: capabilityBindings,
    domain: 'embedding',
    serviceId: 'embedding',
    lastValidatedAt: settings.lastValidatedAtByDomain.embedding,
    nextLastValidatedAt: embeddingCleanup.nextLastValidatedAt,
  });
  const nextSttLastValidatedAt = { ...sttCleanup.nextLastValidatedAt };
  for (const binding of usableSttBindings) {
    if (binding.source !== 'byok') {
      continue;
    }
    const validatedAt =
      settings.sttLastValidatedAt[binding.providerId as SttProviderId];
    if (typeof validatedAt === 'number' && Number.isFinite(validatedAt)) {
      // 中文：Server 与 BYOK 同 Provider 时，登出只能清 Server 状态，不能抹掉 BYOK 验证事实。
      nextSttLastValidatedAt[binding.providerId as SttProviderId] = validatedAt;
    }
  }
  settings.setAiServerManagedProviders([]);
  settings.setDomainServerManagedProviders('ai', []);
  settings.setDomainServerManagedProviders('embedding', []);
  settings.setDomainServerManagedProviders('stt', []);
  settings.setDomainServerManagedProviders('ocr', []);
  if (settings.setAiLastValidatedAt) {
    settings.setAiLastValidatedAt(nextAiLastValidatedAt);
  }
  for (const provider of embeddingServerManagedProvidersBeforeCleanup) {
    settings.setDomainLastValidatedAt?.(
      'embedding',
      provider,
      nextEmbeddingLastValidatedAt[provider] ?? null
    );
  }
  // 中文：注销时从正式目录移除所有 Server Binding，避免同 Provider 的 BYOK 卡片仍暴露 Server 切换入口。
  settings.removeCapabilityBindingsBySource('server');
  if (settings.setSttLastValidatedAt) {
    settings.setSttLastValidatedAt(nextSttLastValidatedAt);
  }
  settings.setOllamaServerBaseUrl('');
  settings.setAiServerDualChannelPricingProviders([]);
  settings.setAiServerReserveEstimates({});
  settings.setAiAvailableProviders(nextAiProvidersWithSelection);
  settings.setDomainAvailableProviders(
    'embedding',
    nextEmbeddingProvidersWithSelection
  );
  settings.setDomainAvailableProviders('stt', nextSttProvidersWithSelection);

  // ========== AI Selection ==========
  const aiSelection =
    formalAiBinding?.source === 'byok'
      ? { provider: formalAiBinding.providerId, source: 'byok' as const }
      : aiCleanup.shouldKeepSelection && aiCleanup.selectionSource
        ? {
            provider: formalAiBinding?.providerId ?? null,
            source: aiCleanup.selectionSource,
          }
        : resolveProviderSelection<'byok'>({
            availableProviders: nextAiProvidersWithSelection,
            selectedProvider: formalAiBinding?.providerId ?? null,
            sourceByProvider: Object.fromEntries(
              nextAiProvidersWithSelection.map(providerId => [
                providerId,
                'byok',
              ])
            ),
            sourcePriority: ['byok'],
            isValid: (providerId, source) =>
              hasUsableModelBinding({
                bindings: capabilityBindings,
                domain: 'ai',
                providerId,
                source,
                serviceId: 'llm',
              }),
          });
  const selectedAiBinding =
    aiSelection.provider && aiSelection.source
      ? formalAiBinding?.providerId === aiSelection.provider &&
        formalAiBinding.source === aiSelection.source
        ? formalAiBinding
        : findUsableCapabilityBinding({
            bindings: capabilityBindings,
            domain: 'ai',
            providerId: aiSelection.provider,
            source: aiSelection.source,
            preferredServiceId: 'llm',
          })
      : null;
  if (selectedAiBinding) {
    settings.setCapabilitySelection?.({
      domain: 'ai',
      bindingId: selectedAiBinding.bindingId,
    });
  } else {
    settings.clearCapabilitySelection?.('ai');
  }
  applyProviderHealth({
    settings,
    domain: 'ai',
    providerId: selectedAiBinding?.providerId ?? null,
    health: selectedAiBinding
      ? resolveAiProviderHealth({
          binding: selectedAiBinding,
          credentialBindings: capabilityBindings,
          providerId: selectedAiBinding.providerId,
          source:
            selectedAiBinding.source === 'byok' ||
            selectedAiBinding.source === 'server'
              ? selectedAiBinding.source
              : null,
          lastValidatedAt: nextAiLastValidatedAt[selectedAiBinding.providerId],
          selectedModel: selectedAiBinding.modelId ?? '',
          availableModels:
            selectedAiBinding.source === 'byok' ||
            selectedAiBinding.source === 'server'
              ? getCapabilityModelCatalogForBinding({
                  catalogs: settings.capabilityModelCatalogs,
                  binding: selectedAiBinding,
                })
              : undefined,
          serverManagedProviders: [],
        })
      : null,
  });

  // ========== STT Selection ==========
  const sttSelection =
    sttCleanup.shouldKeepSelection && sttCleanup.selectionSource
      ? {
          provider: selectedSttProvider,
          source: sttCleanup.selectionSource,
        }
      : resolveProviderSelection<CapabilityProviderSource>({
          availableProviders: nextSttProvidersWithSelection,
          /**
           * 中文：当前冻结来源失效时，不再把旧 Provider 当作首选，避免
           * Server 选择在清理阶段静默改成同 Provider 的 BYOK。
           */
          selectedProvider: null,
          sourceByProvider: Object.fromEntries(
            nextSttProvidersWithSelection.map(providerId => [
              providerId,
              isSttSourceSupported(providerId, 'local') ? 'local' : 'byok',
            ])
          ),
          sourcePriority: ['local', 'byok'],
          isValid: (providerId, source) =>
            isValidSttProviderBySource({
              providerId,
              source,
              validByokProviders: validSttByokProviders,
              serverManagedProviders: [],
            }),
        });
  const selectedSttBinding =
    formalSttBinding &&
    formalSttBinding.providerId === sttSelection.provider &&
    formalSttBinding.source === sttSelection.source
      ? formalSttBinding
      : sttSelection.provider && sttSelection.source
        ? findUsableCapabilityBinding({
            bindings: Object.values(settings.capabilityBindingsById ?? {}),
            domain: 'stt',
            providerId: sttSelection.provider,
            source: sttSelection.source,
          })
        : null;
  if (selectedSttBinding) {
    // 中文：登出清理后的 STT 路由必须同步到完整 Binding，不能留下失效 Server Selection。
    settings.setCapabilitySelection?.({
      domain: 'stt',
      bindingId: selectedSttBinding.bindingId,
    });
  } else {
    settings.clearCapabilitySelection?.('stt');
  }
  applyProviderHealth({
    settings,
    domain: 'stt',
    providerId: sttSelection.provider,
    health: sttSelection.provider
      ? resolveSttProviderHealth({
          providerId: sttSelection.provider,
          source: sttSelection.source,
          lastValidatedAt:
            nextSttLastValidatedAt[sttSelection.provider as SttProviderId],
          serverManagedProviders: [],
          hasCredentials:
            sttSelection.source !== 'byok' ||
            hasValidSttByokBinding(sttSelection.provider as SttProviderId),
        })
      : null,
  });

  // ========== Embedding Selection ==========
  const embeddingSelection =
    formalEmbeddingBinding?.source === 'byok'
      ? { provider: formalEmbeddingBinding.providerId, source: 'byok' as const }
      : embeddingCleanup.shouldKeepSelection && embeddingCleanup.selectionSource
        ? {
            provider: formalEmbeddingBinding?.providerId ?? null,
            source: embeddingCleanup.selectionSource,
          }
        : resolveProviderSelection<'byok'>({
            availableProviders: nextEmbeddingProvidersWithSelection,
            selectedProvider: formalEmbeddingBinding?.providerId ?? null,
            sourceByProvider: Object.fromEntries(
              nextEmbeddingProvidersWithSelection.map(providerId => [
                providerId,
                'byok',
              ])
            ),
            sourcePriority: ['byok'],
            isValid: (providerId, source) =>
              hasUsableModelBinding({
                bindings: capabilityBindings,
                domain: 'embedding',
                providerId,
                source,
                serviceId: 'embedding',
              }),
          });
  const selectedEmbeddingBinding =
    embeddingSelection.provider && embeddingSelection.source
      ? formalEmbeddingBinding?.providerId === embeddingSelection.provider &&
        formalEmbeddingBinding.source === embeddingSelection.source
        ? formalEmbeddingBinding
        : findUsableCapabilityBinding({
            bindings: capabilityBindings,
            domain: 'embedding',
            providerId: embeddingSelection.provider,
            source: embeddingSelection.source,
            preferredServiceId: 'embedding',
          })
      : null;
  if (selectedEmbeddingBinding) {
    settings.setCapabilitySelection?.({
      domain: 'embedding',
      bindingId: selectedEmbeddingBinding.bindingId,
    });
  } else {
    settings.clearCapabilitySelection?.('embedding');
    settings.setEmbeddingModel('');
  }
  applyProviderHealth({
    settings,
    domain: 'embedding',
    providerId: selectedEmbeddingBinding?.providerId ?? null,
    health: selectedEmbeddingBinding
      ? resolveEmbeddingProviderHealth({
          binding: selectedEmbeddingBinding,
          credentialBindings: capabilityBindings,
          providerId: selectedEmbeddingBinding.providerId,
          source:
            selectedEmbeddingBinding.source === 'byok' ||
            selectedEmbeddingBinding.source === 'server'
              ? selectedEmbeddingBinding.source
              : null,
          lastValidatedAt:
            nextEmbeddingLastValidatedAt[selectedEmbeddingBinding.providerId],
          selectedModel: selectedEmbeddingBinding.modelId ?? '',
          availableModels:
            selectedEmbeddingBinding.source === 'byok' ||
            selectedEmbeddingBinding.source === 'server'
              ? getCapabilityModelCatalogForBinding({
                  catalogs: settings.capabilityModelCatalogs,
                  binding: selectedEmbeddingBinding,
                })
              : undefined,
          serverManagedProviders: [],
        })
      : null,
  });
};
