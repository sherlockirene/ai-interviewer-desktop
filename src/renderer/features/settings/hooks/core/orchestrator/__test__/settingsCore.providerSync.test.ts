import { describe, expect, it } from 'vitest';
import {
  resolveAiProviderSourceState,
  resolveEmbeddingByokInitialSelections,
  syncDomainProvidersFromByok,
  syncAiProvidersFromByok,
} from '../settingsCore.providerSync';
import { DEFAULT_SETTINGS } from 'renderer/store/settings/settingsStoreDefaults';
import { createCapabilityBinding } from 'shared/capabilities/capabilitySelection';
import { createCapabilityCredentialKey } from 'shared/capabilities/modelCatalog';

describe('Embedding 首次 BYOK 初始化边界', () => {
  it('正式 Binding 已存在时不因模型偏好投影缺失而改写请求模型', () => {
    const binding = createCapabilityBinding({
      domain: 'embedding',
      providerId: 'ollama',
      serviceId: 'embedding',
      source: 'byok',
      secretsProfileId: 'default',
      credentialId: 'chosen',
      modelId: 'remembered-model',
      validation: 'valid',
    });
    const settings = {
      ...DEFAULT_SETTINGS,
      capabilityBindingsById: { [binding.bindingId]: binding },
      capabilitySelectionByDomain: {
        ...DEFAULT_SETTINGS.capabilitySelectionByDomain,
        embedding: {
          domain: 'embedding' as const,
          bindingId: binding.bindingId,
          modelId: 'remembered-model',
        },
      },
      selectedModelByDomain: {
        ...DEFAULT_SETTINGS.selectedModelByDomain,
        embedding: {},
      },
      capabilityModelCatalogs: {
        embedding: {
          ollama: {
            byok: {
              [createCapabilityCredentialKey({
                secretsProfileId: 'default',
                credentialId: 'chosen',
              })]: ['new-first-model'],
            },
          },
        },
      },
    };
    expect(
      resolveEmbeddingByokInitialSelections({
        settings,
        profileId: 'default',
        selectedCredentialIds: { ollama: 'chosen' },
      })
    ).toEqual([]);
  });
});

describe('resolveAiProviderSourceState', () => {
  it('does not mark byok origin when current profile has no byok keys', () => {
    const result = resolveAiProviderSourceState({
      byokSummaries: {
        openai: [],
        claude: [],
        aliyun: [],
        ollama: [],
      },
      serverManagedAiProviders: [],
      preferredSource: {
        openai: 'byok',
        claude: 'byok',
        aliyun: 'byok',
        ollama: 'byok',
      },
    });

    expect(result.capabilities.openai).toEqual({ byok: false, server: false });
    expect(result.origins.openai).toBeNull();
    expect(result.capabilities.ollama).toEqual({ byok: false, server: false });
    expect(result.origins.ollama).toBeNull();
  });

  it('keeps server origin when byok is absent but server capability exists', () => {
    const result = resolveAiProviderSourceState({
      byokSummaries: {
        openai: [],
        claude: [],
        aliyun: [],
        ollama: [],
      },
      serverManagedAiProviders: ['ollama'],
      preferredSource: {
        openai: 'byok',
        claude: 'byok',
        aliyun: 'byok',
        ollama: 'byok',
      },
    });

    expect(result.capabilities.ollama).toEqual({ byok: false, server: true });
    expect(result.origins.ollama).toBe('server');
  });
});

describe('syncAiProvidersFromByok', () => {
  it('does not carry server source into another profile by default', () => {
    const result = syncAiProvidersFromByok({
      currentAvailableProviders: ['ollama'],
      serverManagedProviders: ['ollama'],
      byokProviders: ['ollama'],
      profileChanged: true,
      sourceMap: {
        openai: 'byok',
        claude: 'byok',
        aliyun: 'byok',
        ollama: 'server',
      },
      activeProvider: 'ollama',
    });

    expect(result.nextSourceMap.ollama).toBe('byok');
  });

  it('restores source from current profile snapshot when provided', () => {
    const result = syncAiProvidersFromByok({
      currentAvailableProviders: ['ollama'],
      serverManagedProviders: ['ollama'],
      byokProviders: ['ollama'],
      profileChanged: true,
      sourceMap: {
        openai: 'byok',
        claude: 'byok',
        aliyun: 'byok',
        ollama: 'server',
      },
      profileSourceMap: {
        ollama: 'server',
      },
      activeProvider: 'ollama',
    });

    expect(result.nextSourceMap.ollama).toBe('server');
  });

  it('removes stale byok provider when key snapshots no longer contain it', () => {
    const result = syncAiProvidersFromByok({
      currentAvailableProviders: ['openai', 'ollama'],
      serverManagedProviders: ['ollama'],
      byokProviders: [],
      profileChanged: false,
      sourceMap: {
        openai: 'byok',
        claude: 'byok',
        aliyun: 'byok',
        ollama: 'server',
      },
      activeProvider: 'openai',
    });

    expect(result.nextAvailableProviders).toEqual(['ollama']);
  });

  it('auto-selects the first available provider when active provider is empty', () => {
    const result = syncAiProvidersFromByok({
      currentAvailableProviders: [],
      serverManagedProviders: [],
      byokProviders: ['openai'],
      profileChanged: false,
      sourceMap: {},
      activeProvider: null,
    });

    expect(result.nextAvailableProviders).toEqual(['openai']);
    expect(result.nextActiveProvider).toBe('openai');
    expect(result.nextSourceMap.openai).toBe('byok');
  });

  it('does not retain BYOK source for a server-only protocol mock', () => {
    const result = syncAiProvidersFromByok({
      currentAvailableProviders: ['aliyun'],
      serverManagedProviders: ['aliyun'],
      byokProviders: ['aliyun'],
      profileChanged: true,
      sourceMap: {
        'openai-mock': 'byok',
        aliyun: 'server',
      },
      profileSourceMap: {
        'openai-mock': 'byok',
        aliyun: 'server',
      },
      activeProvider: 'aliyun',
    });

    expect(result.nextSourceMap['openai-mock']).toBeUndefined();
    expect(result.nextSourceMap.aliyun).toBe('server');
  });
});

describe('syncDomainProvidersFromByok', () => {
  it('drops stale cloud providers while retaining built-in local STT providers', () => {
    const result = syncDomainProvidersFromByok({
      current: {
        ai: ['openai', 'ollama'],
        embedding: ['openai', 'ollama'],
        stt: ['openai'],
        tts: [],
        ocr: [],
      },
      serverManaged: {
        ai: ['ollama'],
        embedding: ['ollama'],
        stt: [],
        tts: [],
        ocr: [],
      },
      byok: {
        ai: [],
        embedding: [],
        stt: [],
        tts: [],
        ocr: [],
      },
      profileChanged: false,
      currentEmbeddingProvider: 'openai',
    });

    expect(result.next.ai).toEqual(['ollama']);
    expect(result.next.embedding).toEqual(['ollama']);
    // 中文：macOS local 不属于 BYOK/Server 快照，设置同步不能把它误删。
    expect(result.next.stt).toEqual(['macos', 'local-sherpa-onnx']);
  });

  it('requests embedding selection when provider is empty and new option appears', () => {
    const result = syncDomainProvidersFromByok({
      current: {
        ai: [],
        embedding: [],
        stt: [],
        tts: [],
        ocr: [],
      },
      serverManaged: {
        ai: [],
        embedding: [],
        stt: [],
        tts: [],
        ocr: [],
      },
      byok: {
        ai: [],
        embedding: ['openai'],
        stt: [],
        tts: [],
        ocr: [],
      },
      profileChanged: false,
      currentEmbeddingProvider: null,
    });

    expect(result.next.embedding).toEqual(['openai']);
    expect(result.shouldResetEmbeddingProvider).toBe(true);
  });
});
