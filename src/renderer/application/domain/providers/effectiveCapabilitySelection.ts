// Resolves execution identity independently from the saved preferred binding.
import {
  type CapabilityBinding,
  type CapabilityDomain,
  isCapabilityBindingUsable,
} from 'shared/capabilities/capabilitySelection';
import { resolveCapabilityFallback } from './capabilityFallbackPolicy';

/** Resolve a currently healthy fallback using explicit provider order and consent. */
export function resolveEffectiveCapabilitySelection(input: {
  domain: CapabilityDomain;
  preferred: CapabilityBinding;
  bindings: readonly CapabilityBinding[];
  providerOrder: readonly string[];
  automatic: boolean;
  cloudAllowed: boolean;
  health: (bindingId: string) => 'healthy' | 'unknown' | 'unavailable';
  location: (bindingId: string) => 'local' | 'remote';
  embeddingCompatible?: (binding: CapabilityBinding) => boolean;
}) {
  const start = input.providerOrder.indexOf(input.preferred.providerId);
  const orderedProviders =
    start < 0
      ? input.providerOrder
      : [
          ...input.providerOrder.slice(start + 1),
          ...input.providerOrder.slice(0, start + 1),
        ];
  const eligible = input.bindings
    .filter(
      binding =>
        binding.domain === input.domain &&
        isCapabilityBindingUsable(binding) &&
        input.providerOrder.includes(binding.providerId)
    )
    .sort(
      (a, b) =>
        orderedProviders.indexOf(a.providerId) -
        orderedProviders.indexOf(b.providerId)
    );
  const candidate = (binding: CapabilityBinding) => ({
    id: binding.bindingId,
    provider: binding.providerId,
    status: input.health(binding.bindingId),
    location: input.location(binding.bindingId),
    embeddingIndexCompatible: input.embeddingCompatible?.(binding) === true,
  });
  const result = resolveCapabilityFallback({
    domain: input.domain,
    preferred: candidate(input.preferred),
    candidates: eligible.map(candidate),
    automatic: input.automatic,
    cloudAllowed: input.cloudAllowed,
  });
  if (result.status !== 'available') return result;
  const binding =
    result.id === input.preferred.bindingId
      ? input.preferred
      : eligible.find(item => item.bindingId === result.id);
  return binding
    ? { status: 'available' as const, binding, fallback: result.fallback }
    : {
        status: 'unavailable' as const,
        reason: 'no_compatible_candidate' as const,
      };
}
