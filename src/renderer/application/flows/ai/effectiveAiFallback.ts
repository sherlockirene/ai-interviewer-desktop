// Resolve an AI execution binding without changing the saved user preference.
import type { AiTaskType } from 'lib/ai/types';
import { resolveEffectiveCapabilitySelection } from 'renderer/application/domain/providers/effectiveCapabilitySelection';
import type { SettingsSnapshot } from 'renderer/store/settings/settingsStoreDefaults';
import type { CapabilityBinding } from 'shared/capabilities/capabilitySelection';

/** Resolve the AI route for the next request using exact binding health. */
export function resolveEffectiveAiBinding(input: {
  snapshot: Partial<SettingsSnapshot>;
  taskType: AiTaskType;
  health: (binding: CapabilityBinding) => 'healthy' | 'unknown' | 'unavailable';
}) {
  const selection =
    input.snapshot.capabilitySelectionByTask?.[input.taskType] ??
    input.snapshot.capabilitySelectionByDomain?.ai;
  const preferred =
    selection && input.snapshot.capabilityBindingsById?.[selection.bindingId];
  if (!preferred || preferred.domain !== 'ai')
    return {
      status: 'unavailable' as const,
      reason: 'no_compatible_candidate' as const,
    };
  const bindings = Object.values(input.snapshot.capabilityBindingsById ?? {});
  const location = (id: string): 'local' | 'remote' => {
    const binding = bindings.find(item => item.bindingId === id);
    if (!binding) return 'remote';
    if (binding.source === 'local') return 'local';
    if (binding.providerId !== 'ollama' || binding.source !== 'byok')
      return 'remote';
    try {
      const hostname = new URL(
        input.snapshot.providerConfigs?.ollama?.baseUrl ?? ''
      ).hostname;
      return hostname === 'localhost' ||
        hostname === '127.0.0.1' ||
        hostname === '[::1]'
        ? 'local'
        : 'remote';
    } catch {
      return 'remote';
    }
  };
  return resolveEffectiveCapabilitySelection({
    domain: 'ai',
    preferred,
    bindings,
    providerOrder:
      input.snapshot.availableProvidersByDomain?.ai ??
      input.snapshot.aiAvailableProviders ??
      [],
    automatic: input.snapshot.capabilityFallbackEnabled !== false,
    cloudAllowed: input.snapshot.capabilityFallbackCloudAllowed === true,
    health: id => {
      const binding = bindings.find(item => item.bindingId === id);
      if (!binding) return 'unknown';
      if (binding.validation === 'invalid') return 'unavailable';
      const status = input.health(binding);
      return status === 'unknown' && binding.bindingId !== preferred.bindingId && binding.validation === 'valid'
        ? 'healthy'
        : status;
    },
    location,
  });
}
