import type { SttProviderSource } from 'renderer/store/settings/useSettingsStore';
// Resolves post-login AI provider/source selection from server+BYOK states.
import { resolvePreferredCapabilitySelection } from 'renderer/application/domain/providers/domainSelectionResolver';
import type { AiProviderId } from 'shared/ai/types';
import {
  isCapabilityBindingUsable,
  type CapabilityBinding,
  type CapabilitySelection,
} from 'shared/capabilities/capabilitySelection';
import { supportsClientAiServerSource } from 'shared/providers';
import type { SttProviderId } from 'shared/stt/types';

/** Merges server-managed providers into existing provider list. */
export const mergeServerProviders = <T extends string>(input: {
  current: T[];
  incoming: T[];
}): T[] => {
  const next = new Set<T>(input.current);
  for (const provider of input.incoming) {
    next.add(provider);
  }
  return Array.from(next);
};

export type ProviderSelectionModelState = Partial<Record<AiProviderId, string>>;

export type ResolveProviderSelectionAfterLoginInput = {
  aiAvailableProviders: AiProviderId[];
  aiServerManagedProviders: AiProviderId[];
  aiLastValidatedAt: Partial<Record<string, number | null>>;
  aiProviderSource: Partial<Record<string, 'byok' | 'server'>>;
  activeProvider: AiProviderId | null;
  lastAuthenticatedProvider: AiProviderId | null;
  lastAuthenticatedProviderSource: 'byok' | 'server' | null;
  modelState: ProviderSelectionModelState;
};

export type ResolveProviderSelectionAfterLoginResult = {
  provider: AiProviderId | null;
  source: 'byok' | 'server' | null;
  requiresModelSelection: boolean;
  shouldShowNoProviderFallback: boolean;
};

const resolveModelValue = (
  provider: AiProviderId,
  modelState: ProviderSelectionModelState
): string => modelState[provider] ?? '';

const hasModelSelection = (
  provider: AiProviderId,
  modelState: ProviderSelectionModelState
): boolean => resolveModelValue(provider, modelState).trim().length > 0;

const isByokAvailable = (
  provider: AiProviderId,
  input: ResolveProviderSelectionAfterLoginInput
): boolean =>
  input.aiProviderSource[provider] === 'byok' &&
  input.aiAvailableProviders.includes(provider) &&
  typeof input.aiLastValidatedAt[provider] === 'number' &&
  Number.isFinite(input.aiLastValidatedAt[provider]) &&
  hasModelSelection(provider, input.modelState);

const isRememberedByokConfigured = (
  /** 中文：需要判断是否仍可作为最后保留候选的 Provider。 */
  provider: AiProviderId,
  /** 中文：登录恢复时用于判断来源、可用列表和模型配置的快照。 */
  input: ResolveProviderSelectionAfterLoginInput
): boolean =>
  input.aiProviderSource[provider] === 'byok' &&
  input.aiAvailableProviders.includes(provider) &&
  hasModelSelection(provider, input.modelState);

const resolveMostRecentByokProvider = (
  input: ResolveProviderSelectionAfterLoginInput
): AiProviderId | null => {
  let candidate: AiProviderId | null = null;
  let candidateAt = -1;
  for (const provider of input.aiAvailableProviders) {
    if (!isByokAvailable(provider, input)) {
      continue;
    }
    const validatedAt = input.aiLastValidatedAt[provider] ?? 0;
    if (validatedAt > candidateAt) {
      candidate = provider;
      candidateAt = validatedAt;
    }
  }
  return candidate;
};

/** 中文：登录后从正式 STT Binding/Selection 恢复能力的输入契约。 */
export type ResolveSttCapabilitySelectionAfterLoginInput = {
  /** 中文：设置单例中已经独立验证或由目录确认的 STT 能力绑定。 */
  bindings: readonly CapabilityBinding[];
  /** 中文：本次账户登录后当前可见的 STT Provider 列表。 */
  availableProviders: readonly SttProviderId[];
  /** 中文：当前账户实际开放的 STT Server Provider 列表。 */
  serverManagedProviders: readonly SttProviderId[];
  /** 中文：按 Provider 保存的最近验证时间，只用于 BYOK 候选排序。 */
  lastValidatedAt: Partial<Record<string, number | null>>;
  /** 中文：当前设置中冻结的完整 STT 选择；旧 Provider/source 字段不参与恢复。 */
  activeSelection: CapabilitySelection | null;
  /** 中文：账户记忆中的 Provider；记忆不保存具体 Service。 */
  rememberedProvider: SttProviderId | null;
  /** 中文：账户记忆中的来源；local 不写入账户记忆。 */
  rememberedSource: 'byok' | 'server' | null;
};

/** 中文：登录恢复后交给设置 Store 的完整 STT 选择。 */
export type ResolveSttCapabilitySelectionAfterLoginResult =
  CapabilitySelection | null;

/**
 * 中文：按账户记忆、正式当前选择和能力来源策略恢复 STT Binding。
 *
 * 该函数只做纯选择，不读取设置、不写 Store、不调用 Provider；返回值必须
 * 直接引用已验证 Binding，禁止再由 Provider/source 拼接 Service。
 */
export const resolveSttCapabilitySelectionAfterLogin = (
  /** 中文：设置目录、账户记忆和当前完整选择的只读快照。 */
  input: ResolveSttCapabilitySelectionAfterLoginInput
): ResolveSttCapabilitySelectionAfterLoginResult => {
  const bindings = input.bindings.filter(
    binding =>
      binding.domain === 'stt' && isCapabilityBindingUsable(binding)
  );
  const availableProviders = new Set(input.availableProviders);
  const serverProviders = new Set(input.serverManagedProviders);
  const selectBinding = (
    /** 中文：候选 Provider；空值表示在整个可用目录中寻找。 */
    provider: SttProviderId | null,
    /** 中文：候选来源；决定是否进入对应计费/本地分支。 */
    source: SttProviderSource,
    /** 中文：排除当前失效 Provider，避免同一失效 Server 被重复选回。 */
    excludedProvider?: SttProviderId | null
  ): CapabilityBinding | null => {
    const candidates = bindings.filter(
      binding =>
        binding.source === source &&
        (provider === null || binding.providerId === provider) &&
        binding.providerId !== excludedProvider &&
        availableProviders.has(binding.providerId as SttProviderId) &&
        (source !== 'server' ||
          serverProviders.has(binding.providerId as SttProviderId))
    );
    if (!candidates.length) {
      return null;
    }
    if (source !== 'byok') {
      return candidates[0] ?? null;
    }
    return [...candidates].sort(
      (left, right) =>
        (input.lastValidatedAt[right.providerId] ?? 0) -
        (input.lastValidatedAt[left.providerId] ?? 0)
    )[0] ?? null;
  };
  const toSelection = (
    /** 中文：已验证的完整 Binding，不能替换成 Provider/source 元组。 */
    binding: CapabilityBinding | null
  ): CapabilitySelection | null =>
    binding
      ? {
          domain: 'stt',
          bindingId: binding.bindingId,
        }
      : null;
  const resolvePreferred = (
    /** 中文：账户记忆或旧正式选择中的首选 Provider。 */
    preferredProvider: SttProviderId,
    /** 中文：首选路由来源，用于决定降级顺序。 */
    preferredSource: SttProviderSource
  ): CapabilitySelection | null => {
    const preferred = selectBinding(preferredProvider, preferredSource);
    if (preferred) {
      return toSelection(preferred);
    }
    // 中文：BYOK 记忆失效后先尝试其他 BYOK，再尝试 Server，最后才回落本地能力。
    const fallbackSources: SttProviderSource[] =
      preferredSource === 'server'
        ? ['server', 'byok', 'local']
        : preferredSource === 'byok'
          ? ['byok', 'server', 'local']
          : ['local', 'byok', 'server'];
    for (const source of fallbackSources) {
      const binding = selectBinding(
        null,
        source,
        source === preferredSource ? preferredProvider : null
      );
      if (binding) {
        return toSelection(binding);
      }
    }
    return null;
  };

  if (input.rememberedProvider && input.rememberedSource) {
    return resolvePreferred(
      input.rememberedProvider,
      input.rememberedSource
    );
  }

  const activeBinding = input.activeSelection
    ? bindings.find(
        binding =>
          binding.bindingId === input.activeSelection?.bindingId &&
          binding.domain === input.activeSelection?.domain
      ) ?? null
    : null;
  if (activeBinding) {
    const activeSelection = resolvePreferred(
      activeBinding.providerId as SttProviderId,
      activeBinding.source
    );
    if (activeSelection) {
      return activeSelection;
    }
  }

  return (
    toSelection(selectBinding(null, 'server')) ??
    toSelection(selectBinding(null, 'byok')) ??
    toSelection(selectBinding(null, 'local'))
  );
};

export const resolveProviderSelectionAfterLogin = (
  input: ResolveProviderSelectionAfterLoginInput
): ResolveProviderSelectionAfterLoginResult => {
  const noSelection = (): ResolveProviderSelectionAfterLoginResult => ({
    provider: null,
    source: null,
    requiresModelSelection: false,
    shouldShowNoProviderFallback: true,
  });
  const createSelection = (
    /** 中文：选择层最终交给执行层的 Provider。 */
    provider: AiProviderId,
    /** 中文：该 Provider 本次使用的 BYOK 或 Server 来源。 */
    source: 'byok' | 'server'
  ): ResolveProviderSelectionAfterLoginResult => ({
    provider,
    source,
    requiresModelSelection:
      resolveModelValue(provider, input.modelState).trim().length === 0,
    shouldShowNoProviderFallback: false,
  });
  const resolveServerProvider = (
    /** 中文：恢复失败的 Provider，避免立刻再次选择同一失效路由。 */
    excludedProvider?: AiProviderId | null
  ): AiProviderId | null =>
    input.aiServerManagedProviders.find(
      provider =>
        provider !== excludedProvider && supportsClientAiServerSource(provider)
    ) ?? null;
  const resolveByokProvider = (): AiProviderId | null => {
    const candidate = resolveMostRecentByokProvider(input);
    // 中文：Server 失效后，同一 Provider 的已验证 BYOK 仍可能是合法降级目标。
    return candidate ?? null;
  };
  const resolvePreferredWithFallback = (
    /** 中文：设置/账户记忆中的首选 Provider。 */
    preferredProvider: AiProviderId,
    /** 中文：首选路由记录的来源，决定失效后的候选来源顺序。 */
    preferredSource: 'byok' | 'server'
  ): ResolveProviderSelectionAfterLoginResult | null => {
    const modelSelected = hasModelSelection(
      preferredProvider,
      input.modelState
    );
    const preferredIsServer =
      preferredSource === 'server' &&
      input.aiServerManagedProviders.includes(preferredProvider) &&
      supportsClientAiServerSource(preferredProvider);
    const preferredIsByok =
      preferredSource === 'byok' &&
      isRememberedByokConfigured(preferredProvider, input) &&
      modelSelected;
    const fallbackCandidates =
      preferredSource === 'server'
        ? [
            resolveServerProvider(preferredProvider),
            resolveByokProvider(),
          ].map((provider, index) =>
            provider
              ? {
                  provider,
                  source: index === 0 ? ('server' as const) : ('byok' as const),
                }
              : null
          )
        : [
            resolveByokProvider(),
            isRememberedByokConfigured(preferredProvider, input)
              ? preferredProvider
              : null,
            resolveServerProvider(preferredProvider),
          ].map((provider, index) =>
            provider
              ? {
                  provider,
                  source: index === 2 ? ('server' as const) : ('byok' as const),
                }
              : null
          );
    const selection = resolvePreferredCapabilitySelection<
      AiProviderId,
      'byok' | 'server'
    >({
      preferredProvider,
      preferredSource,
      preferredValid: preferredIsServer || preferredIsByok,
      fallbackCandidates,
    });
    return selection ? createSelection(selection.provider, selection.source) : null;
  };

  // 中文：账户记忆存在时，即使失效也要按记忆来源的降级顺序恢复，不能被旧 active 状态抢先覆盖。
  if (
    input.lastAuthenticatedProvider &&
    input.lastAuthenticatedProviderSource
  ) {
    return (
      resolvePreferredWithFallback(
        input.lastAuthenticatedProvider,
        input.lastAuthenticatedProviderSource
      ) ?? noSelection()
    );
  }

  if (input.activeProvider) {
    const activeSource = input.aiProviderSource[input.activeProvider];
    if (activeSource === 'byok' || activeSource === 'server') {
      const activeSelection = resolvePreferredWithFallback(
        input.activeProvider,
        activeSource
      );
      if (activeSelection) {
        return activeSelection;
      }
    }
  }

  const serverProvider = resolveServerProvider();
  if (serverProvider) {
    return createSelection(serverProvider, 'server');
  }
  const recentByokProvider = resolveByokProvider();
  return recentByokProvider
    ? createSelection(recentByokProvider, 'byok')
    : noSelection();
};

export type ResolveEmbeddingSelectionAfterLoginInput = {
  availableProviders: string[];
  serverManagedProviders: string[];
  lastValidatedAt: Partial<Record<string, number | null>>;
  providerSource: Partial<Record<string, 'byok' | 'server'>>;
  selectedModelByProvider: Partial<Record<string, string>>;
  activeProvider: string | null;
  lastAuthenticatedProvider: string | null;
  lastAuthenticatedProviderSource: 'byok' | 'server' | null;
};

export type ResolveEmbeddingSelectionAfterLoginResult = {
  provider: string | null;
  source: 'byok' | 'server' | null;
};

export const resolveEmbeddingSelectionAfterLogin = (
  input: ResolveEmbeddingSelectionAfterLoginInput
): ResolveEmbeddingSelectionAfterLoginResult => {
  const hasModel = (providerId: string): boolean =>
    (input.selectedModelByProvider[providerId] ?? '').trim().length > 0;
  const isByokValid = (providerId: string): boolean =>
    input.availableProviders.includes(providerId) &&
    input.providerSource[providerId] === 'byok' &&
    typeof input.lastValidatedAt[providerId] === 'number' &&
    Number.isFinite(input.lastValidatedAt[providerId]) &&
    hasModel(providerId);
  const isRememberedByokConfigured = (
    /** 中文：需要判断是否仍可作为最后保留候选的 Embedding Provider。 */
    providerId: string
  ): boolean =>
    input.availableProviders.includes(providerId) &&
    input.providerSource[providerId] === 'byok' &&
    hasModel(providerId);
  const resolveServerProvider = (
    /** 中文：恢复失败的 Provider，避免继续使用已经撤回的 Server 能力。 */
    excludedProvider?: string | null
  ): string | null =>
    input.serverManagedProviders.find(
      providerId =>
        providerId !== excludedProvider &&
        input.availableProviders.includes(providerId) &&
        hasModel(providerId)
    ) ?? null;
  const resolveByokProvider = (): string | null => {
    let candidate: string | null = null;
    let candidateAt = -1;
    for (const providerId of input.availableProviders) {
      if (!isByokValid(providerId)) {
        continue;
      }
      const validatedAt = input.lastValidatedAt[providerId] as number;
      if (validatedAt > candidateAt) {
        candidate = providerId;
        candidateAt = validatedAt;
      }
    }
    return candidate;
  };
  const resolvePreferredWithFallback = (
    /** 中文：设置/账户记忆中的首选 Embedding Provider。 */
    preferredProvider: string,
    /** 中文：首选路由来源，决定失效后的候选来源顺序。 */
    preferredSource: 'byok' | 'server'
  ): ResolveEmbeddingSelectionAfterLoginResult | null => {
    const serverValid =
      preferredSource === 'server' &&
      input.serverManagedProviders.includes(preferredProvider) &&
      input.availableProviders.includes(preferredProvider) &&
      hasModel(preferredProvider);
    const byokValid =
      preferredSource === 'byok' &&
      isRememberedByokConfigured(preferredProvider);
    const fallbackCandidates =
      preferredSource === 'server'
        ? [
            resolveServerProvider(preferredProvider),
            resolveByokProvider(),
          ].map((provider, index) =>
            provider
              ? {
                  provider,
                  source: index === 0 ? ('server' as const) : ('byok' as const),
                }
              : null
          )
        : [
            resolveByokProvider(),
            // 中文：没有其他已验证 BYOK 时，保留仍有模型配置的记忆路由。
            isRememberedByokConfigured(preferredProvider)
              ? preferredProvider
              : null,
            resolveServerProvider(preferredProvider),
          ].map((provider, index) =>
            provider
              ? {
                  provider,
                  source: index === 2 ? ('server' as const) : ('byok' as const),
                }
              : null
          );
    return resolvePreferredCapabilitySelection<string, 'byok' | 'server'>({
      preferredProvider,
      preferredSource,
      preferredValid: serverValid || byokValid,
      fallbackCandidates,
    });
  };

  // 中文：账户记忆即使失效，也必须按其来源的降级顺序恢复，不能被旧 active 状态覆盖。
  if (
    input.lastAuthenticatedProvider &&
    input.lastAuthenticatedProviderSource
  ) {
    return (
      resolvePreferredWithFallback(
        input.lastAuthenticatedProvider,
        input.lastAuthenticatedProviderSource
      ) ?? { provider: null, source: null }
    );
  }

  if (input.activeProvider) {
    const activeSource = input.providerSource[input.activeProvider];
    if (activeSource) {
      const activeSelection = resolvePreferredWithFallback(
        input.activeProvider,
        activeSource
      );
      if (activeSelection) {
        return activeSelection;
      }
    }
  }

  const serverProvider = resolveServerProvider();
  if (serverProvider) {
    return { provider: serverProvider, source: 'server' };
  }
  const byokProvider = resolveByokProvider();
  return byokProvider
    ? { provider: byokProvider, source: 'byok' }
    : { provider: null, source: null };
};
