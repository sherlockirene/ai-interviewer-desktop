import { resolveAiTaskExecutionPolicy } from 'lib/ai/policy/aiTaskExecutionPolicyResolver';
import { modelCapabilityTargetKey } from 'renderer/application/runtime/bootstrap/modelCapabilityDiscovery';
import {
  getSelectedModelCapabilityTarget,
  modelCapabilityDiscoveryStore,
} from 'renderer/application/runtime/bootstrap/modelCapabilityRuntime';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import {
  normalizeModelCapabilityEndpoint,
  resolveModelCapabilitiesForSource,
  resolveModelCapabilityProfile,
} from 'shared/ai/modelCapabilities';
import { resolveCapabilitySelectionBinding } from 'shared/capabilities/capabilitySelection';
// 中文：将正式任务选择、公共能力和查询状态投影给 Pending 控件，不发 Provider 请求。
import { useStore } from 'zustand';

/** 中文：同步守门与 React 投影复用同一正式 Binding，不读取旧镜像模型字段。 */
export const readPendingModelCapabilities = () => {
  const state = useSettingsStore.getState();
  const binding = resolveCapabilitySelectionBinding(
    state.capabilitySelectionByTask['interview-answer'] ??
      state.capabilitySelectionByDomain.ai,
    Object.values(state.capabilityBindingsById)
  );
  const selectedAiBinding =
    binding?.source === 'byok' || binding?.source === 'server' ? binding : null;
  const selectedAiProviderId = selectedAiBinding?.providerId ?? null;
  const selectedAiModel = selectedAiBinding?.modelId ?? null;
  const selectedAiModelCapabilities =
    selectedAiBinding && selectedAiProviderId
      ? resolveModelCapabilitiesForSource({
          modelCapabilitiesBySource: state.aiModelCapabilitiesBySource,
          providerId: selectedAiProviderId,
          source: selectedAiBinding.source === 'server' ? 'server' : 'byok',
          credential:
            selectedAiBinding.secretsProfileId && selectedAiBinding.credentialId
              ? {
                  secretsProfileId: selectedAiBinding.secretsProfileId,
                  credentialId: selectedAiBinding.credentialId,
                }
              : undefined,
        })
      : undefined;
  const selectedAiCapabilityProfile = resolveModelCapabilityProfile({
    providerId: selectedAiProviderId ?? '',
    model: selectedAiModel ?? '',
    modelCapabilities: selectedAiModelCapabilities,
  });
  const endpoint = selectedAiModel ? selectedAiModelCapabilities?.[selectedAiModel]?.discoveredAtEndpoint : undefined;
  if (endpoint && endpoint !== normalizeModelCapabilityEndpoint(state.providerConfigs[selectedAiProviderId ?? '']?.baseUrl ?? '')) {
    selectedAiCapabilityProfile.imageInput = { state: 'unknown' };
    selectedAiCapabilityProfile.reasoning = { state: 'unknown' };
  }
  return {
    selectedAiBinding,
    selectedAiProviderId,
    selectedAiModel,
    selectedAiModelCapabilities,
    selectedAiCapabilityProfile,
    directImageSupported:
      !!selectedAiBinding &&
      selectedAiCapabilityProfile.imageInput.state === 'supported',
    selectionKey: JSON.stringify([
      selectedAiBinding?.bindingId,
      selectedAiModel,
      selectedAiProviderId
        ? state.providerConfigs[selectedAiProviderId]?.baseUrl
        : undefined,
    ]),
  };
};

/** 中文：订阅能力与任务参数，控件不持有第二份能力缓存。 */
export const usePendingModelCapabilities = () => {
  useSettingsStore(
    state => state.capabilitySelectionByTask['interview-answer']
  );
  useSettingsStore(state => state.capabilitySelectionByDomain.ai);
  useSettingsStore(state => state.capabilityBindingsById);
  useSettingsStore(state => state.aiModelCapabilitiesBySource);
  useSettingsStore(state => state.providerConfigs);
  const defaultReasoning = useSettingsStore(state => state.aiDefaultReasoning);
  const defaultMaxOutputTokens = useSettingsStore(
    state => state.aiDefaultMaxOutputTokens
  );
  const taskParameters = useSettingsStore(state => state.aiTaskParameterConfig);
  const setAiTaskParameterOverride = useSettingsStore(
    state => state.setAiTaskParameterOverride
  );
  const selected = readPendingModelCapabilities();
  const discovery = useStore(modelCapabilityDiscoveryStore);
  const target = getSelectedModelCapabilityTarget();
  const discoveryStatus =
    target && discovery.key === modelCapabilityTargetKey(target)
      ? discovery.status
      : 'idle';
  const qaPolicy = resolveAiTaskExecutionPolicy({
    taskType: 'interview-answer',
    bindingId: selected.selectedAiBinding?.bindingId,
    providerId: selected.selectedAiProviderId ?? '',
    modelId: selected.selectedAiModel ?? '',
    modelCapability: selected.selectedAiModel
      ? selected.selectedAiModelCapabilities?.[selected.selectedAiModel]
      : undefined,
    reasoning: defaultReasoning,
    defaultMaxOutputTokens,
    resourceConfig: taskParameters,
  });
  return {
    ...selected,
    defaultReasoning,
    taskParameters,
    setAiTaskParameterOverride,
    qaPolicy,
    discoveryStatus,
    canRetryCapabilities: !!target && discoveryStatus !== 'loading',
  };
};
