// 中文：记录最近一次长期记忆检索的健康结果。
import type { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
export type MemoryDependencyHealth =
  | 'ok'
  | 'service_unavailable'
  | 'model_missing'
  | 'not_configured'
  | 'unknown';
export function createMemoryHealthTracker() {
  let last: { key: string; state: 'ok' | 'error'; at: number } | undefined;
  let activeKey: string | undefined;
  let probe:
    | { key: string; state: MemoryDependencyHealth; at: number }
    | undefined;
  const listeners = new Set<() => void>();
  return {
    activate: (key: string) => {
      if (activeKey === key) return;
      activeKey = key;
      last = undefined;
      probe = undefined;
      for (const listener of listeners) listener();
    },
    record: (key: string, state: 'ok' | 'error', now: number) => {
      last = { key, state, at: now };
      for (const listener of listeners) listener();
    },
    get: (key: string, now: number): 'unknown' | 'ok' | 'error' =>
      last && last.key === key && now - last.at < 60000
        ? last.state
        : 'unknown',
    recordProbe: (key: string, state: MemoryDependencyHealth, now: number) => {
      if (
        state === 'ok' &&
        probe?.key === key &&
        (probe.state === 'service_unavailable' ||
          probe.state === 'model_missing' ||
          probe.state === 'not_configured') &&
        last?.key === key &&
        last.at <= probe.at
      )
        last = undefined;
      probe = { key, state, at: now };
      for (const listener of listeners) listener();
    },
    getProbe: (key: string, now: number): MemoryDependencyHealth =>
      probe && probe.key === key && now - probe.at < 60000
        ? probe.state
        : 'unknown',
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

/** 中文：应用内所有状态栏共享最近一次实际检索结果。 */
export const memoryHealthTracker = createMemoryHealthTracker();

/** 中文：区分发生检索时使用的向量模型配置。 */
export function getMemoryHealthKey(
  settings: ReturnType<typeof useSettingsStore.getState>
): string {
  const selection = settings.capabilitySelectionByDomain.embedding;
  const binding =
    selection && settings.capabilityBindingsById[selection.bindingId];
  return JSON.stringify({
    selection,
    binding,
    baseUrl: binding && settings.providerConfigs[binding.providerId]?.baseUrl,
    validationTime:
      binding && settings.lastValidatedAtByDomain.embedding[binding.providerId],
    providerStatus:
      binding &&
      settings.providerHealthByDomain.embedding[binding.providerId]?.status,
    serverUrl: settings.ollamaServerBaseUrl,
  });
}
