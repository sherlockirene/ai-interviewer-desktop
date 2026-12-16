// 中文：状态栏订阅共享能力健康结果，不重复启动网络探测。
import { useEffect, useState, useSyncExternalStore } from 'react';
import { capabilityHealthRegistry } from 'renderer/application/domain/providers/capabilityHealthRegistry';
import {
  getMemoryHealthKey,
  memoryHealthTracker,
} from 'renderer/application/runtime/factories/longTermMemoryHealth';
import { capabilityRuntimeHealthKey } from 'renderer/features/settings/hooks/capabilityRuntimeHealthKey';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';

/** 中文：向量服务健康由应用级监测器维护，多个页面共享同一份结果。 */
export function useMemoryDependencyHealth(enabled: boolean) {
  const key = useSettingsStore(getMemoryHealthKey);
  const selection = useSettingsStore(
    state => state.capabilitySelectionByDomain.embedding
  );
  const binding = useSettingsStore(
    state => selection && state.capabilityBindingsById[selection.bindingId]
  );
  const configs = useSettingsStore(state => state.providerConfigs);
  const model = selection?.modelId ?? binding?.modelId;
  const runtimeKey = capabilityRuntimeHealthKey(binding, model, configs);
  const observation = useSyncExternalStore(
    capabilityHealthRegistry.subscribe,
    () => capabilityHealthRegistry.get(runtimeKey, Date.now()),
    () => capabilityHealthRegistry.get('', Date.now())
  );
  const [, refresh] = useState(0);
  const configured = Boolean(
    binding &&
      model &&
      (binding.source !== 'byok' ||
        (binding.credentialId && binding.secretsProfileId))
  );
  const result = !enabled
    ? 'unknown'
    : !configured
      ? 'not_configured'
      : observation.status === 'healthy'
        ? 'ok'
        : observation.status === 'unavailable' &&
            observation.reason === 'model_missing'
          ? 'model_missing'
          : observation.status === 'unavailable'
            ? 'service_unavailable'
            : 'unknown';
  useEffect(() => {
    if (!enabled) return;
    memoryHealthTracker.activate(key);
    if (result !== 'unknown')
      memoryHealthTracker.recordProbe(key, result, Date.now());
  }, [enabled, key, observation, result]);
  useEffect(() => {
    if (!enabled) return;
    const timer = window.setInterval(() => refresh(value => value + 1), 30_000);
    return () => window.clearInterval(timer);
  }, [enabled]);
  return result;
}
