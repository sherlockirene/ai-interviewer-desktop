// Resolve the same provider-specific health identity used by the runtime probe.
import { normalizeAiProviderId } from 'shared/ai/providerId';
import type { CapabilityBinding } from 'shared/capabilities/capabilitySelection';
import { resolveBuiltinAiProviderManifest } from 'shared/providers';

/** Compute a safe observation key for the currently selected binding. */
export function capabilityRuntimeHealthKey(
  binding: CapabilityBinding | undefined,
  model: string | undefined,
  configs: Readonly<Record<string, { baseUrl?: string } | undefined>>
): string {
  const provider = binding && normalizeAiProviderId(binding.providerId);
  const baseUrl =
    provider &&
    (configs[provider]?.baseUrl ??
      resolveBuiltinAiProviderManifest(provider)?.runtimeDefaults?.baseUrl);
  return binding && model && baseUrl
    ? JSON.stringify([binding.bindingId, model, baseUrl])
    : '';
}
