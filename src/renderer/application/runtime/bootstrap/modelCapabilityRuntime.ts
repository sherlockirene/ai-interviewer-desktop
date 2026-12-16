import { PreloadSettingsValidationFacade } from 'renderer/facade/domain/SettingsFacade';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import {
  mergeModelCapabilityForSource,
  normalizeModelCapabilityEndpoint,
  replaceModelCapabilitiesForSource,
  resolveModelCapabilitiesForSource,
} from 'shared/ai/modelCapabilities';
import { resolveCapabilitySelectionBinding } from 'shared/capabilities/capabilitySelection';
import { resolveBuiltinAiProviderManifest } from 'shared/providers';
// 中文：正式选中模型的后台能力恢复，能力仍写入现有设置真相源。
import { createStore } from 'zustand/vanilla';
import {
  type ModelCapabilityDiscoveryState,
  type ModelCapabilityTarget,
  createModelCapabilityDiscovery,
  modelCapabilityTargetKey,
} from './modelCapabilityDiscovery';

/** 中文：仅保存非持久化的查询状态，不复制模型能力或凭据。 */
export const modelCapabilityDiscoveryStore =
  createStore<ModelCapabilityDiscoveryState>(() => ({
    key: '',
    status: 'idle',
  }));
/** 中文：应用挂载后启动，返回订阅清理入口。 */
export const getSelectedModelCapabilityTarget =
  (): ModelCapabilityTarget | null => {
    const settings = useSettingsStore.getState();
    const binding = resolveCapabilitySelectionBinding(
      settings.capabilitySelectionByTask['interview-answer'] ??
        settings.capabilitySelectionByDomain.ai,
      Object.values(settings.capabilityBindingsById)
    );
    if (
      !binding ||
      binding.source !== 'byok' ||
      binding.validation !== 'valid' ||
      !['ollama', 'aliyun'].includes(binding.providerId) ||
      !binding.modelId ||
      !binding.secretsProfileId ||
      !binding.credentialId
    )
      return null;
    return {
      providerId: binding.providerId,
      source: 'byok',
      modelId: binding.modelId,
      secretsProfileId: binding.secretsProfileId,
      credentialId: binding.credentialId,
      baseUrl:
        settings.providerConfigs[binding.providerId]?.baseUrl ||
        resolveBuiltinAiProviderManifest(binding.providerId)?.runtimeDefaults
          .baseUrl ||
        '',
    };
  };

let active: ReturnType<typeof createModelCapabilityDiscovery> | undefined;
let release: (() => void) | undefined;

export const startModelCapabilityRuntime = (): (() => void) => {
  release?.();
  const facade = new PreloadSettingsValidationFacade();
  const coordinator = createModelCapabilityDiscovery({
    getTarget: getSelectedModelCapabilityTarget,
    getCapability: target =>
      resolveModelCapabilitiesForSource({
        modelCapabilitiesBySource:
          useSettingsStore.getState().aiModelCapabilitiesBySource,
        ...target,
        credential: target,
      })?.[target.modelId],
    discover: async target => {
      const api =
        typeof window === 'undefined' ? undefined : window.App?.byokSecrets;
      const config = await api?.resolveAiRuntimeCredential?.(
        target.providerId,
        target.credentialId,
        target.baseUrl,
        target.secretsProfileId
      );
      if (!config) throw new Error('capability_credentials_unavailable');
      const endpoint = normalizeModelCapabilityEndpoint(
        config.baseUrl || target.baseUrl
      );
      const settings = useSettingsStore.getState();
      const previous = resolveModelCapabilitiesForSource({
        modelCapabilitiesBySource: settings.aiModelCapabilitiesBySource,
        ...target,
        credential: target,
      })?.[target.modelId];
      const selected = getSelectedModelCapabilityTarget();
      if (
        previous?.discoveredAtEndpoint &&
        previous.discoveredAtEndpoint !== endpoint &&
        selected &&
        modelCapabilityTargetKey(selected) === modelCapabilityTargetKey(target)
      ) {
        settings.setAiModelCapabilitiesBySource(
          replaceModelCapabilitiesForSource({
            current: settings.aiModelCapabilitiesBySource,
            ...target,
            credential: target,
            capabilities: null,
          })
        );
      }
      const result = await facade.validateProviderModel(target.providerId, {
        providerConfigs: {
          [target.providerId]: {
            apiKey: config.apiKey,
            baseUrl: config.baseUrl || target.baseUrl,
            model: target.modelId,
          },
        },
      });
      if (!result.ok) throw new Error('capability_discovery_failed');
      const capability = result.modelCapabilities?.[target.modelId];
      return capability
        ? { ...capability, discoveredAtEndpoint: endpoint }
        : undefined;
    },
    apply: (target, capability) => {
      const settings = useSettingsStore.getState();
      const previous = resolveModelCapabilitiesForSource({
        modelCapabilitiesBySource: settings.aiModelCapabilitiesBySource,
        ...target,
        credential: target,
      })?.[target.modelId];
      settings.setAiModelCapabilitiesBySource(
        mergeModelCapabilityForSource({
          current: settings.aiModelCapabilitiesBySource,
          ...target,
          credential: target,
          model: target.modelId,
          capability: {
            ...previous,
            ...capability,
            ...(capability.reasoning
              ? {
                  reasoning: {
                    ...previous?.reasoning,
                    ...capability.reasoning,
                  },
                }
              : {}),
          },
        })
      );
    },
    invalidate: target => {
      const settings = useSettingsStore.getState();
      settings.setAiModelCapabilitiesBySource(
        replaceModelCapabilitiesForSource({
          current: settings.aiModelCapabilitiesBySource,
          ...target,
          credential: target,
          capabilities: null,
        })
      );
    },
    onState: state => modelCapabilityDiscoveryStore.setState(state),
  });
  active = coordinator;
  let previousKey: string | undefined;
  const refresh = () => {
    const selected = getSelectedModelCapabilityTarget();
    const key = selected ? modelCapabilityTargetKey(selected) : '';
    if (key === previousKey) return;
    previousKey = key;
    modelCapabilityDiscoveryStore.setState({ key, status: 'idle' });
  };
  const unsubscribe = useSettingsStore.subscribe(refresh);
  refresh();
  const stop = () => {
    unsubscribe();
    coordinator.dispose();
    if (active === coordinator) {
      active = undefined;
      release = undefined;
      modelCapabilityDiscoveryStore.setState({ key: '', status: 'idle' });
    }
  };
  release = stop;
  return stop;
};
/** 中文：用户手动重试当前模型的能力发现。 */
export const retrySelectedModelCapabilities = async (): Promise<void> => {
  await active?.refresh(true);
};

/** 中文：设置页刷新/更新精确凭据后复用同一补查，不影响其他任务选中的凭据。 */
export const refreshModelCapabilitiesForCredential = async (
  providerId: string,
  credential: { secretsProfileId: string; credentialId: string }
): Promise<void> => {
  const target = getSelectedModelCapabilityTarget();
  if (
    target?.providerId === providerId &&
    target.secretsProfileId === credential.secretsProfileId &&
    target.credentialId === credential.credentialId
  )
    await retrySelectedModelCapabilities();
};
