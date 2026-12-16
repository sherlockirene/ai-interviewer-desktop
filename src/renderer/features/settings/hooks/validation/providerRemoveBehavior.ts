// providerRemoveBehavior decides provider removal behavior.
import type { AiProviderId } from 'shared/ai/types';

type ProviderRemoveBehaviorInput = {
  providerId: AiProviderId;
  aiAvailableProviders: AiProviderId[];
  sourceCapabilities: Partial<Record<AiProviderId, { byok: boolean; server: boolean }>>;
};

type ProviderRemoveBehaviorResult = {
  nextAvailableProviders: AiProviderId[];
  keepAsServerManaged: boolean;
};

type ResolveSelectedProviderAfterRemovalInput<TProviderId extends string> = {
  selectedProvider: TProviderId | null;
  removedProvider: TProviderId;
  keepSelectedProvider: boolean;
};

/**
 * Resolves provider removal behavior - whether to keep as server-managed.
 */
export const resolveProviderRemoveBehavior = (
  input: ProviderRemoveBehaviorInput
): ProviderRemoveBehaviorResult => {
  const next = new Set<AiProviderId>(input.aiAvailableProviders);
  next.delete(input.providerId);
  const keepAsServerManaged =
    input.sourceCapabilities[input.providerId]?.server ?? false;
  if (keepAsServerManaged) {
    next.add(input.providerId);
  }
  return {
    nextAvailableProviders: Array.from(next),
    keepAsServerManaged,
  };
};

export const resolveSelectedProviderAfterRemoval = <
  TProviderId extends string,
>(
  input: ResolveSelectedProviderAfterRemovalInput<TProviderId>
): TProviderId | null => {
  if (input.selectedProvider !== input.removedProvider) {
    return input.selectedProvider;
  }
  if (input.keepSelectedProvider) {
    return input.selectedProvider;
  }
  return null;
};
