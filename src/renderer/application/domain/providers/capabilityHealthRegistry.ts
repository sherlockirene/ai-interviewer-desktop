// Ephemeral health evidence, separate from persisted credential validation.
export type CapabilityHealthObservation = Readonly<{
  status: 'healthy' | 'unavailable';
  reason: string | null;
  observedAt: number;
}>;

const UNKNOWN = Object.freeze({ status: 'unknown' as const });
const MAX_AGE_MS = 60_000;

/** Store health observations by exact capability identity. */
export function createCapabilityHealthRegistry() {
  const observations = new Map<string, CapabilityHealthObservation>();
  const listeners = new Set<() => void>();
  return {
    record(
      key: string,
      status: CapabilityHealthObservation['status'],
      reason: string | null,
      observedAt: number
    ) {
      const previous = observations.get(key);
      if (previous && previous.observedAt > observedAt) return;
      observations.set(key, Object.freeze({ status, reason, observedAt }));
      for (const listener of listeners) listener();
    },
    get(
      key: string,
      now: number
    ): CapabilityHealthObservation | typeof UNKNOWN {
      const observation = observations.get(key);
      return observation && now - observation.observedAt < MAX_AGE_MS
        ? observation
        : UNKNOWN;
    },
    /** 最近一次已知结果，供路由避免重复使用已失败的服务。 */
    getLatest(key: string): CapabilityHealthObservation | typeof UNKNOWN {
      return observations.get(key) ?? UNKNOWN;
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

/** Shared runtime observations used by capability cards and routing. */
export const capabilityHealthRegistry = createCapabilityHealthRegistry();
