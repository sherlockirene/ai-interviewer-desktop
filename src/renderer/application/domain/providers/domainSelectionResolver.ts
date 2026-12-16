import type { ProviderSource } from 'renderer/store/settings/useSettingsStore';
import type { SttProviderSource } from 'renderer/store/settings/useSettingsStore';
import { isSttSourceSupported } from 'shared/stt/providerCapabilities';

/** 中文：选择清理阶段允许的来源；local 只会被 STT 能力使用。 */
export type CapabilityProviderSource = ProviderSource | 'local';

/** 中文：设置/账户选择层交给领域策略的候选结果。 */
export type CapabilitySelection<
  TProvider extends string = string,
  TSource extends CapabilityProviderSource = CapabilityProviderSource,
> = Readonly<{
  /** 中文：候选 Provider 的稳定标识。 */
  provider: TProvider;
  /** 中文：候选 Provider 的 BYOK、Server 或 local 来源。 */
  source: TSource;
}>;

/**
 * 中文：统一“首选有效，否则按领域策略顺序取候选”的选择边界。
 *
 * AI、Embedding、STT 的回退顺序不同，因此顺序由领域策略预先组装，
 * 本公共函数只负责首选判断和候选收口，不读取设置或执行 Provider。
 */
export const resolvePreferredCapabilitySelection = <
  TProvider extends string,
  TSource extends CapabilityProviderSource,
>(input: {
  /** 中文：账户记忆或当前设置中的首选 Provider。 */
  preferredProvider: TProvider;
  /** 中文：首选 Provider 记录的来源。 */
  preferredSource: TSource;
  /** 中文：领域策略判断首选配置是否仍然有效。 */
  preferredValid: boolean;
  /** 中文：按当前领域规则排列的候选结果；null 表示该候选不可用。 */
  fallbackCandidates: readonly (CapabilitySelection<TProvider, TSource> | null)[];
}): CapabilitySelection<TProvider, TSource> | null => {
  if (input.preferredValid) {
    return {
      provider: input.preferredProvider,
      source: input.preferredSource,
    };
  }
  return input.fallbackCandidates.find(
    (candidate): candidate is CapabilitySelection<TProvider, TSource> =>
      candidate !== null
  ) ?? null;
};

type ResolveProviderSelectionInput<
  TSource extends CapabilityProviderSource = CapabilityProviderSource,
> = {
  availableProviders: string[];
  selectedProvider: string | null;
  sourceByProvider: Partial<Record<string, TSource>>;
  sourcePriority: TSource[];
  isValid: (providerId: string, source: TSource) => boolean;
};

export const resolveProviderSelection = <
  TSource extends CapabilityProviderSource,
>(
  input: ResolveProviderSelectionInput<TSource>
): { provider: string | null; source: TSource | null } => {
  const resolveSource = (providerId: string): TSource | null => {
    for (const source of input.sourcePriority) {
      const sourceMatches =
        (input.sourceByProvider[providerId] ?? 'byok') === source;
      if (!sourceMatches) {
        continue;
      }
      if (input.isValid(providerId, source)) {
        return source;
      }
    }
    return null;
  };

  if (
    input.selectedProvider &&
    input.availableProviders.includes(input.selectedProvider)
  ) {
    const selectedSource = resolveSource(input.selectedProvider);
    if (selectedSource) {
      return {
        provider: input.selectedProvider,
        source: selectedSource,
      };
    }
  }

  for (const source of input.sourcePriority) {
    for (const providerId of input.availableProviders) {
      if ((input.sourceByProvider[providerId] ?? 'byok') !== source) {
        continue;
      }
      if (!input.isValid(providerId, source)) {
        continue;
      }
      return {
        provider: providerId,
        source,
      };
    }
  }

  return {
    provider: null,
    source: null,
  };
};

export const isValidAiProviderBySource = (input: {
  providerId: string;
  source: CapabilityProviderSource;
  lastValidatedAtByProvider: Partial<Record<string, number | null>>;
  selectedModelByProvider: Partial<Record<string, string>>;
  runtimeModelByProvider: Partial<Record<string, string>>;
  serverManagedProviders: string[];
}): boolean => {
  if (input.source === 'local') {
    return false;
  }
  const model = (
    input.selectedModelByProvider[input.providerId] ??
    input.runtimeModelByProvider[input.providerId] ??
    ''
  ).trim();
  if (model.length === 0) {
    return false;
  }
  if (input.source === 'server') {
    return input.serverManagedProviders.includes(input.providerId);
  }
  return input.lastValidatedAtByProvider[input.providerId] !== null;
};

export const isValidEmbeddingProviderBySource = (input: {
  providerId: string;
  source: CapabilityProviderSource;
  lastValidatedAtByProvider: Partial<Record<string, number | null>>;
  selectedModelByProvider: Partial<Record<string, string>>;
  serverManagedProviders: string[];
}): boolean => {
  if (input.source === 'local') {
    return false;
  }
  const model = (input.selectedModelByProvider[input.providerId] ?? '').trim();
  if (model.length === 0) {
    return false;
  }
  if (input.source === 'server') {
    return input.serverManagedProviders.includes(input.providerId);
  }
  return input.lastValidatedAtByProvider[input.providerId] !== null;
};

export const isValidSttProviderBySource = (input: {
  providerId: string;
  source: SttProviderSource;
  /** 中文：设置层已独立验证通过的 STT Provider；由有效 Binding 派生。 */
  validByokProviders: readonly string[];
  serverManagedProviders: string[];
}): boolean => {
  if (input.source === 'local') {
    return isSttSourceSupported(input.providerId, 'local');
  }
  if (input.source === 'server') {
    return input.serverManagedProviders.includes(input.providerId);
  }
  // 中文：远程 BYOK 候选必须由共享能力矩阵明确声明。
  if (!isSttSourceSupported(input.providerId, 'byok')) {
    return false;
  }
  // 中文：所有 BYOK Provider 都必须由设置页发布有效 Binding，不能由 Provider 名称或时间戳绕过。
  return input.validByokProviders.includes(input.providerId);
};
