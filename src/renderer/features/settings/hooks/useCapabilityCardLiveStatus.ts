// 中文：按精确能力身份组合保存的验证时间与长期记忆共享服务探测。
import { useSyncExternalStore } from 'react';
import { capabilityHealthRegistry } from 'renderer/application/domain/providers/capabilityHealthRegistry';
import {
  getMemoryHealthKey,
  memoryHealthTracker,
} from 'renderer/application/runtime/factories/longTermMemoryHealth';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import { resolveCapabilityLiveIssue } from './capabilityLiveHealth';
import { capabilityRuntimeHealthKey } from './capabilityRuntimeHealthKey';

/** 中文：输出不含凭据明文的卡片展示事实。 */
export function useCapabilityCardLiveStatus(card: {
  domain: string;
  providerId: string;
  source: string;
  credentialId: string;
  secretsProfileId: string;
  modelId: string;
}) {
  const healthKey = useSettingsStore(getMemoryHealthKey);
  const selection = useSettingsStore(
    state => state.capabilitySelectionByDomain.embedding
  );
  const target = useSettingsStore(state =>
    selection ? state.capabilityBindingsById[selection.bindingId] : undefined
  );
  const enabled = useSettingsStore(state => state.longTermMemoryEnabled);
  const exactVerifiedAt = useSettingsStore(
    state =>
      Object.values(state.capabilityBindingsById).find(
        binding =>
          binding.domain === card.domain &&
          binding.providerId === card.providerId &&
          binding.source === card.source &&
          binding.credentialId === card.credentialId &&
          binding.secretsProfileId === card.secretsProfileId &&
          binding.modelId === card.modelId
      )?.lastVerifiedAt
  );
  const activeSelection = useSettingsStore(state =>
    card.domain === 'ai' || card.domain === 'embedding'
      ? state.capabilitySelectionByDomain[card.domain]
      : undefined
  );
  const activeBinding = useSettingsStore(state =>
    activeSelection
      ? state.capabilityBindingsById[activeSelection.bindingId]
      : undefined
  );
  const providerConfigs = useSettingsStore(state => state.providerConfigs);
  const activeModel = activeSelection?.modelId ?? activeBinding?.modelId;
  const runtimeKey = capabilityRuntimeHealthKey(
    activeBinding,
    activeModel,
    providerConfigs
  );
  const runtimeHealth = useSyncExternalStore(
    capabilityHealthRegistry.subscribe,
    () => capabilityHealthRegistry.get(runtimeKey, Date.now()),
    () => capabilityHealthRegistry.get('', Date.now())
  );
  const probe = useSyncExternalStore(
    memoryHealthTracker.subscribe,
    () =>
      enabled ? memoryHealthTracker.getProbe(healthKey, Date.now()) : 'unknown',
    () => 'unknown'
  );
  const issue = target
    ? resolveCapabilityLiveIssue(
        card,
        {
          providerId: target.providerId,
          source: target.source,
          credentialId: target.credentialId ?? '',
          secretsProfileId: target.secretsProfileId ?? '',
          modelId: selection?.modelId ?? target.modelId ?? '',
        },
        probe
      )
    : undefined;
  const isActiveCard =
    activeBinding &&
    activeBinding.domain === card.domain &&
    activeBinding.providerId === card.providerId &&
    activeBinding.source === card.source &&
    activeBinding.credentialId === card.credentialId &&
    activeBinding.secretsProfileId === card.secretsProfileId &&
    activeModel === card.modelId;
  const runtimeIssue =
    isActiveCard && runtimeHealth.status === 'unavailable'
      ? runtimeHealth.reason === 'model_missing'
        ? 'model_missing'
        : 'service_unavailable'
      : undefined;
  return { issue: runtimeIssue ?? issue, exactVerifiedAt };
}
