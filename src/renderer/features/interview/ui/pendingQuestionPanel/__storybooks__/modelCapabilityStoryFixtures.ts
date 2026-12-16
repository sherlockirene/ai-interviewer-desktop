// 中文：模型能力普通组件 Story 的模拟接口与生命周期，禁止进入生产模块。
import { startModelCapabilityRuntime } from 'renderer/application/runtime/bootstrap/modelCapabilityRuntime';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import type { AuthModelCapability } from 'shared/auth/types';
import { createCapabilityBinding } from 'shared/capabilities/capabilitySelection';

/** 中文：只使用虚构凭据和模型，不读取本机服务。 */
export const prepareModelCapabilityStory = (
  scenario: 'vision' | 'text' | 'unknown' | 'loading' | 'failed' | 'fixed'
) => {
  const previous = useSettingsStore.getState();
  const descriptor = Object.getOwnPropertyDescriptor(window, 'App');
  let calls = 0;
  const capability: AuthModelCapability =
    scenario === 'text'
      ? { inputModalities: ['text'], reasoning: { supported: false } }
      : scenario === 'unknown'
        ? { reasoning: { available: true } }
        : {
            inputModalities: ['text', 'image'],
            reasoning: {
              supported: true,
              control: scenario === 'fixed' ? 'fixed_on' : 'toggle',
              defaultEnabled: scenario === 'fixed',
            },
          };
  Object.defineProperty(window, 'App', {
    configurable: true,
    value: {
      ...window.App,
      byokSecrets: {
        ...window.App?.byokSecrets,
        resolveAiRuntimeCredential: async () => ({
          apiKey: '',
          baseUrl: 'http://storybook.invalid',
        }),
      },
      ai: {
        ...window.App?.ai,
        validateProviderModel: async () => {
          calls += 1;
          if (scenario === 'loading') return new Promise(() => {});
          if (scenario === 'failed' && calls === 1) return { ok: false };
          return {
            ok: true,
            modelCapabilities: { 'fixture-model': capability },
          };
        },
      },
    },
  });
  useSettingsStore.setState({
    aiModelCapabilitiesBySource: {},
    capabilitySelectionByTask: {},
  });
  useSettingsStore.getState().setCapabilityRoute(
    createCapabilityBinding({
      domain: 'ai',
      providerId: 'ollama',
      source: 'byok',
      serviceId: 'llm',
      modelId: 'fixture-model',
      secretsProfileId: 'storybook',
      credentialId: 'fixture',
      validation: 'valid',
    })
  );
  const stop = startModelCapabilityRuntime();
  return () => {
    stop();
    useSettingsStore.setState(previous);
    if (descriptor) Object.defineProperty(window, 'App', descriptor);
    else Reflect.deleteProperty(window, 'App');
  };
};
