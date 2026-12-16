// Coordinates current health probes without changing persisted capability selections.
import type { CapabilityDomain } from 'shared/capabilities/capabilitySelection';
import type { createCapabilityHealthRegistry } from './capabilityHealthRegistry';

export type HealthProbeTarget = { key: string; domain: CapabilityDomain };
export type HealthProbeResult =
  | 'ok'
  | 'service_unavailable'
  | 'model_missing'
  | 'unknown';

/** Probe current identities and ignore results for selections that have changed. */
export function createCapabilityHealthMonitor<
  T extends HealthProbeTarget,
>(deps: {
  registry: ReturnType<typeof createCapabilityHealthRegistry>;
  getTargets: () => T[];
  probe: (target: T) => Promise<HealthProbeResult>;
  notify: (
    target: T,
    reason: Exclude<HealthProbeResult, 'ok' | 'unknown'>
  ) => void;
  now: () => number;
}) {
  let disposed = false;
  const notified = new Map<string, string>();
  const lastAttempt = new Map<string, number>();
  return {
    async check() {
      if (disposed) return;
      await Promise.all(
        deps.getTargets().map(async target => {
          const startedAt = deps.now();
          const previousAttempt = lastAttempt.get(target.key);
          if (
            previousAttempt !== undefined &&
            startedAt - previousAttempt < 30_000
          )
            return;
          lastAttempt.set(target.key, startedAt);
          let result: HealthProbeResult;
          try {
            result = await deps.probe(target);
          } catch {
            result = 'unknown';
          }
          if (
            disposed ||
            !deps
              .getTargets()
              .some(
                item => item.domain === target.domain && item.key === target.key
              )
          ) {
            if (lastAttempt.get(target.key) === startedAt)
              lastAttempt.delete(target.key);
            return;
          }
          if (result === 'unknown') return;
          if (result === 'ok') {
            deps.registry.record(target.key, 'healthy', null, startedAt);
            notified.delete(target.key);
          } else {
            deps.registry.record(target.key, 'unavailable', result, startedAt);
            const identity = `${target.key}:${result}`;
            if (notified.get(target.key) !== identity) {
              notified.set(target.key, identity);
              deps.notify(target, result);
            }
          }
        })
      );
    },
    dispose() {
      disposed = true;
      notified.clear();
      lastAttempt.clear();
    },
  };
}
