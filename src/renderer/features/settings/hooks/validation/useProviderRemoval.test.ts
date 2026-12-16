import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { SettingsApplicationService } from 'renderer/application/domain/settings/SettingsApplicationService';
import { createCapabilityBinding } from 'shared/capabilities/capabilitySelection';
import { DEFAULT_SETTINGS } from 'renderer/store/settings/settingsStoreDefaults';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import { useProviderRemoval } from './useProviderRemoval';

describe('useProviderRemoval', () => {
  beforeEach(() => {
    useSettingsStore.setState(DEFAULT_SETTINGS);
  });

  it('移除非活动 Provider 时，不清空正式活动 Binding', () => {
    /** 中文：当前唯一活动路由指向 OpenAI，测试移除非活动的 Ollama。 */
    const activeBinding = createCapabilityBinding({
      domain: 'ai',
      providerId: 'openai',
      serviceId: 'llm',
      source: 'byok',
      secretsProfileId: 'profile-openai',
      credentialId: 'credential-openai',
      modelId: 'gpt-4.1-mini',
      validation: 'valid',
    });
    useSettingsStore.setState({
      aiAvailableProviders: ['openai', 'ollama'],
      capabilityBindingsById: {
        [activeBinding.bindingId]: activeBinding,
      },
      capabilitySelectionByDomain: {
        ...DEFAULT_SETTINGS.capabilitySelectionByDomain,
        ai: {
          domain: 'ai',
          bindingId: activeBinding.bindingId,
          modelId: activeBinding.modelId,
        },
      },
    });

    const { onAvailableProviderRemove } = useProviderRemoval({
      aiProviderSourceCapabilities: {
        ollama: { byok: true, server: false },
      },
      providerService: {
        markProviderStale: vi.fn(),
      } as unknown as SettingsApplicationService,
      setProviderRuntimeConfigField: vi.fn(),
      syncProviderAvailableModels: vi.fn(),
    });

    onAvailableProviderRemove('ollama');

    expect(useSettingsStore.getState().capabilitySelectionByDomain.ai).toEqual({
      domain: 'ai',
      bindingId: activeBinding.bindingId,
      modelId: activeBinding.modelId,
    });
    expect(
      useSettingsStore.getState().capabilityBindingsById[activeBinding.bindingId]
    ).toEqual(activeBinding);
  });
});
