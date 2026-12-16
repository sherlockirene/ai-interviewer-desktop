// Records routing changes without credential identity or endpoint details.
import type { CapabilityBinding } from 'shared/capabilities/capabilitySelection';

export type CapabilitySelectionOrigin =
  | 'user'
  | 'account_restore'
  | 'unspecified';

/** Log a route change using non-secret provider and model metadata. */
export function logCapabilitySelectionChange(
  info: (message: string, data: Record<string, unknown>) => void,
  previous: CapabilityBinding | undefined,
  next: CapabilityBinding | undefined,
  origin: CapabilitySelectionOrigin
): void {
  if (previous?.bindingId === next?.bindingId) return;
  const describe = (binding: CapabilityBinding | undefined) =>
    binding
      ? {
          provider: binding.providerId,
          service: binding.serviceId,
          source: binding.source,
          model: binding.modelId ?? null,
        }
      : null;
  info('capability.selection.changed', {
    domain: next?.domain ?? previous?.domain,
    origin,
    previous: describe(previous),
    next: describe(next),
  });
}
