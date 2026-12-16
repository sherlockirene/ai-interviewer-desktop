// Domain-agnostic capability cleanup utilities.
import type { ProviderSource } from 'shared/providers/types';

/** 中文：清理阶段使用的来源联合；local 代表不依赖账户的本地能力。 */
export type CleanupProviderSource = ProviderSource | 'local';

export type DomainCleanupConfig<
  T extends string,
  TSource extends CleanupProviderSource = CleanupProviderSource,
> = {
  domain: 'ai' | 'stt' | 'embedding';

  // Current available providers
  availableProviders: T[];

  // Server-managed providers before cleanup
  serverManagedProviders: T[];

  // Source by provider before cleanup
  sourceByProvider: Partial<Record<T, TSource>>;

  // Currently selected provider
  selectedProvider: T | null;

  // Last validated timestamp by provider
  lastValidatedAt: Partial<Record<T, number | null>>;

  // Model by provider (for ai and embedding domains)
  modelByProvider?: Partial<Record<T, string>>;

  // Check if provider has BYOK credentials (for dual-capability providers like tencent-asr)
  hasByokCredentials?: (provider: T) => boolean;
};

export type DomainCleanupResult<
  T extends string,
  TSource extends CleanupProviderSource = CleanupProviderSource,
> = {
  nextProviders: T[];
  nextLastValidatedAt: Partial<Record<T, number | null>>;
  shouldKeepSelection: boolean;
  selectionSource: TSource | null;
};

/**
 * Computes the next state for a domain after server-managed capabilities are cleared.
 *
 * Rules for regular domains (AI/Embedding without hasByokCredentials):
 * 1. Remove providers with source === 'server' completely
 * 2. Keep providers with source === 'byok'
 *
 * Rules for dual-capability domains (STT with hasByokCredentials):
 * 1. Remove providers without BYOK credentials
 * 2. Keep providers with BYOK credentials (regardless of source)
 * 3. For server-source providers, require BYOK validation to be kept
 *
 * Selection logic:
 * - BYOK source: keep selection
 * - Server source with regular domain: keep selection with 'byok' source
 * - Server source with dual-capability: do NOT auto-select (user must explicitly choose)
 */
export const computeDomainCleanup = <
  T extends string,
  TSource extends CleanupProviderSource = CleanupProviderSource,
>(
  config: DomainCleanupConfig<T, TSource>
): DomainCleanupResult<T, TSource> => {
  const {
    availableProviders,
    serverManagedProviders,
    sourceByProvider,
    selectedProvider,
    lastValidatedAt,
    modelByProvider,
    hasByokCredentials,
  } = config;

  // Default source is 'byok'
  const getSource = (provider: T): TSource =>
    sourceByProvider[provider] ?? ('byok' as TSource);

  // Check if a provider has valid BYOK state
  const hasValidByok = (provider: T): boolean => {
    const validated = lastValidatedAt[provider];
    if (validated === null || validated === undefined) {
      return false;
    }

    // For domains with model requirement (ai, embedding)
    if (modelByProvider) {
      const model = modelByProvider[provider];
      if (!model || model.trim().length === 0) {
        return false;
      }
    }

    // For dual-capability providers, check BYOK credentials
    if (hasByokCredentials && !hasByokCredentials(provider)) {
      return false;
    }

    return true;
  };

  // Filter available providers
  const nextProviders = availableProviders.filter(provider => {
    const source = getSource(provider);

    // For dual-capability domains (STT with hasByokCredentials)
    if (hasByokCredentials) {
      // 中文：local 是机器级能力，不需要 BYOK 凭据，必须独立保留。
      if (source === 'local') {
        return true;
      }
      // Remove providers without BYOK credentials
      if (!hasByokCredentials(provider)) {
        return false;
      }
      // Has credentials - keep if BYOK source or has validation
      if (source === 'server') {
        return hasValidByok(provider);
      }
      return true;
    }

    // For regular domains (AI/Embedding without hasByokCredentials)
    // Remove server-source providers completely
    if (source === 'server') {
      return false;
    }

    // BYOK source providers are kept
    return true;
  });

  // Compute next lastValidatedAt (clear for server-managed providers)
  const nextLastValidatedAt: Partial<Record<T, number | null>> = {
    ...lastValidatedAt,
  };
  for (const provider of serverManagedProviders) {
    nextLastValidatedAt[provider] = null;
  }

  // Determine if selection should be kept
  // Rule:
  // - BYOK source: keep selection (user explicitly chose BYOK)
  // - Server source with dual-capability domain (hasByokCredentials defined):
  //   Do NOT auto-select because user explicitly chose server mode
  // - Server source with regular domain and valid BYOK fallback:
  //   Auto-select with 'byok' source (seamless fallback)
  let shouldKeepSelection = false;
  let selectionSource: TSource | null = null;

  if (selectedProvider && nextProviders.includes(selectedProvider)) {
    const currentSource = getSource(selectedProvider);

    if (currentSource === 'local') {
      // 中文：本地能力不依赖登录或凭据，清理账户 Server 状态时继续保持原选择。
      shouldKeepSelection = true;
      selectionSource = 'local' as TSource;
    } else if (currentSource === 'byok') {
      // BYOK source selection can be kept (provider was already using BYOK)
      shouldKeepSelection = true;
      selectionSource = 'byok' as TSource;
    } else if (currentSource === 'server' && !hasByokCredentials) {
      // Server source for regular (non-dual-capability) domains:
      // Keep selection with BYOK source if provider remains available
      shouldKeepSelection = true;
      selectionSource = 'byok' as TSource;
    }
    // Server source for dual-capability domains: do NOT auto-select
    // The user should explicitly choose to use BYOK capability
  }

  return {
    nextProviders,
    nextLastValidatedAt,
    shouldKeepSelection,
    selectionSource,
  };
};
