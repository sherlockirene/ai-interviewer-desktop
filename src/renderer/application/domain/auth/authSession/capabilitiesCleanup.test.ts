import { afterEach, describe, expect, it, vi } from 'vitest';

import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import {
  createCapabilityBinding,
  createCapabilityBindingId,
  type CapabilityBinding,
} from 'shared/capabilities/capabilitySelection';
import { createCapabilityCredentialKey } from 'shared/capabilities/modelCatalog';
import { DEFAULT_SETTINGS } from 'renderer/store/settings/settingsStoreDefaults';
import { clearServerManagedCapabilities } from './capabilitiesCleanup';

/** 中文：构造设置验证成功后发布的一句话 BYOK 能力绑定。 */
const createValidTencentSentenceBinding = (): CapabilityBinding => {
  const bindingId = createCapabilityBindingId({
    domain: 'stt',
    providerId: 'tencent-asr',
    serviceId: 'tencent-sentence',
    source: 'byok',
    secretsProfileId: 'tencent-profile',
    credentialId: 'tencent-key',
  });
  return {
    bindingId,
    domain: 'stt',
    providerId: 'tencent-asr',
    serviceId: 'tencent-sentence',
    source: 'byok',
    secretsProfileId: 'tencent-profile',
    credentialId: 'tencent-key',
    validation: 'valid',
  };
};

describe('clearServerManagedCapabilities', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    useSettingsStore.setState({ ...DEFAULT_SETTINGS });
    useSettingsStore.persist.clearStorage();
  });

  it('退出登录清除 TTS Server 目录和授权，保留 Local 选择', () => {
    useSettingsStore.setState(structuredClone(DEFAULT_SETTINGS));
    const local = createCapabilityBinding({ domain: 'tts', providerId: 'local-kokoro',
      serviceId: 'kokoro-v1_1', source: 'local', modelId: 'kokoro-v1_1', validation: 'valid' });
    const settings = useSettingsStore.getState();
    settings.setDomainServerManagedProviders('tts', ['aliyun']);
    settings.setCapabilityModelCatalog('tts', 'aliyun', 'server', ['qwen3-tts-flash']);
    settings.setCapabilityRoute(local);
    clearServerManagedCapabilities({ captureAuthenticatedSelection: false, authenticatedUserId: null });
    const next = useSettingsStore.getState();
    expect(next.serverManagedProvidersByDomain.tts).toEqual([]);
    expect(next.capabilityModelCatalogs.tts?.aliyun?.server).toEqual([]);
    expect(next.capabilitySelectionByDomain.tts?.bindingId).toBe(local.bindingId);
  });

  it.each(['ai', 'embedding'] as const)('退出登录保留 %s 的真实验证失败 BYOK 选择', (domain) => {
    const binding = createCapabilityBinding({
      domain,
      providerId: 'aliyun',
      serviceId: domain === 'ai' ? 'llm' : 'embedding',
      source: 'byok',
      secretsProfileId: 'default',
      credentialId: 'saved-key',
      modelId: domain === 'ai' ? 'qwen-plus' : 'text-embedding-v4',
      validation: 'invalid',
      validationReason: 'validation_failed',
    });
    useSettingsStore.setState({
      ...DEFAULT_SETTINGS,
      capabilityBindingsById: { [binding.bindingId]: binding },
      capabilitySelectionByDomain: { [domain]: { domain, bindingId: binding.bindingId } },
    });
    clearServerManagedCapabilities({ captureAuthenticatedSelection: false, authenticatedUserId: null });
    expect(useSettingsStore.getState().capabilitySelectionByDomain[domain]?.bindingId).toBe(binding.bindingId);
    expect(useSettingsStore.getState().capabilityBindingsById[binding.bindingId].validation).toBe('invalid');
  });

  it('账户记忆从正式 AI 与 Embedding Binding 获取', () => {
    const aiServerBinding = createCapabilityBinding({
      domain: 'ai',
      providerId: 'aliyun',
      serviceId: 'llm',
      source: 'server',
      modelId: 'qwen-plus',
      validation: 'valid',
    });
    const aiByokBinding = createCapabilityBinding({
      domain: 'ai',
      providerId: 'openai',
      serviceId: 'llm',
      source: 'byok',
      secretsProfileId: 'profile-a',
      credentialId: 'openai-key-a',
      modelId: 'gpt-4.1',
      validation: 'valid',
    });
    const embeddingServerBinding = createCapabilityBinding({
      domain: 'embedding',
      providerId: 'aliyun',
      serviceId: 'embedding',
      source: 'server',
      modelId: 'text-embedding-v4',
      validation: 'valid',
    });
    const embeddingByokBinding = createCapabilityBinding({
      domain: 'embedding',
      providerId: 'ollama',
      serviceId: 'embedding',
      source: 'byok',
      secretsProfileId: 'profile-b',
      credentialId: 'ollama-key-b',
      modelId: 'embeddinggemma',
      validation: 'valid',
    });
    useSettingsStore.setState({
      ...DEFAULT_SETTINGS,
      capabilityBindingsById: {
        [aiServerBinding.bindingId]: aiServerBinding,
        [aiByokBinding.bindingId]: aiByokBinding,
        [embeddingServerBinding.bindingId]: embeddingServerBinding,
        [embeddingByokBinding.bindingId]: embeddingByokBinding,
      },
      capabilitySelectionByDomain: {
        ai: { domain: 'ai', bindingId: aiServerBinding.bindingId },
        embedding: {
          domain: 'embedding',
          bindingId: embeddingServerBinding.bindingId,
        },
      },
      providerSourceByDomain: {
        ...DEFAULT_SETTINGS.providerSourceByDomain,
        ai: {
          ...DEFAULT_SETTINGS.providerSourceByDomain.ai,
          aliyun: 'server',
          openai: 'byok',
        },
        embedding: {
          ...DEFAULT_SETTINGS.providerSourceByDomain.embedding,
          aliyun: 'server',
          ollama: 'byok',
        },
      },
      selectedModelByDomain: {
        ...DEFAULT_SETTINGS.selectedModelByDomain,
        ai: {
          ...DEFAULT_SETTINGS.selectedModelByDomain.ai,
          aliyun: 'qwen-plus',
          openai: 'gpt-4.1',
        },
        embedding: {
          ...DEFAULT_SETTINGS.selectedModelByDomain.embedding,
          aliyun: 'text-embedding-v4',
          ollama: 'embeddinggemma',
        },
      },
      aiAvailableProviders: ['aliyun', 'openai'],
      aiServerManagedProviders: ['aliyun'],
      aiLastValidatedAt: {
        ...DEFAULT_SETTINGS.aiLastValidatedAt,
        aliyun: 1_700_000_000_000,
        openai: 1_700_000_000_001,
      },
      availableProvidersByDomain: {
        ...DEFAULT_SETTINGS.availableProvidersByDomain,
        ai: ['aliyun', 'openai'],
        embedding: ['aliyun', 'ollama'],
      },
      serverManagedProvidersByDomain: {
        ...DEFAULT_SETTINGS.serverManagedProvidersByDomain,
        ai: ['aliyun'],
        embedding: ['aliyun'],
      },
      lastValidatedAtByDomain: {
        ...DEFAULT_SETTINGS.lastValidatedAtByDomain,
        embedding: { aliyun: 1_700_000_000_000, ollama: 1_700_000_000_001 },
      },
    });

    clearServerManagedCapabilities({
      captureAuthenticatedSelection: true,
      authenticatedUserId: 'user-1',
    });

    expect(
      useSettingsStore.getState().domainLastAuthenticatedSelectionByUser[
      'user-1'
    ]
    ).toMatchObject({
      ai: { provider: 'aliyun', source: 'server', model: 'qwen-plus' },
      embedding: {
        provider: 'aliyun',
        source: 'server',
        model: 'text-embedding-v4',
      },
    });
    const finalSettings = useSettingsStore.getState();
    expect(
      Object.values(finalSettings.capabilityBindingsById).filter(
        binding => binding.source === 'server'
      )
    ).toEqual([]);
    const selectedAi = finalSettings.capabilitySelectionByDomain.ai;
    const selectedAiBinding = selectedAi
      ? finalSettings.capabilityBindingsById[selectedAi.bindingId]
      : undefined;
    const selectedEmbedding = finalSettings.capabilitySelectionByDomain.embedding;
    const selectedEmbeddingBinding = selectedEmbedding
      ? finalSettings.capabilityBindingsById[selectedEmbedding.bindingId]
      : undefined;
    expect(selectedAiBinding).toMatchObject({
      providerId: 'openai',
      source: 'byok',
      credentialId: 'openai-key-a',
      modelId: 'gpt-4.1',
    });
    expect(selectedEmbeddingBinding).toMatchObject({
      providerId: 'ollama',
      source: 'byok',
      credentialId: 'ollama-key-b',
      modelId: 'embeddinggemma',
    });
    /** 中文：登出后可用 Provider 列表也不能残留无 BYOK Binding 的 Server-only 项。 */
    expect(finalSettings.aiAvailableProviders).toEqual(['openai']);
    expect(finalSettings.availableProvidersByDomain.embedding).toEqual([
      'ollama',
    ]);
  });

  it('清理同 Provider 的 Server 能力时保留正式 BYOK Binding 的验证状态', () => {
    const validatedAt = 1_700_000_000_000;
    const aiByokBinding = createCapabilityBinding({
      domain: 'ai',
      providerId: 'ollama',
      serviceId: 'llm',
      source: 'byok',
      secretsProfileId: 'profile-a',
      credentialId: 'ollama-ai-key',
      modelId: 'llama3.1',
      validation: 'valid',
    });
    const embeddingByokBinding = createCapabilityBinding({
      domain: 'embedding',
      providerId: 'ollama',
      serviceId: 'embedding',
      source: 'byok',
      secretsProfileId: 'profile-a',
      credentialId: 'ollama-embedding-key',
      modelId: 'embeddinggemma',
      validation: 'valid',
    });
    useSettingsStore.setState({
      ...DEFAULT_SETTINGS,
      capabilityBindingsById: {
        [aiByokBinding.bindingId]: aiByokBinding,
        [embeddingByokBinding.bindingId]: embeddingByokBinding,
      },
      capabilitySelectionByDomain: {
        ai: { domain: 'ai', bindingId: aiByokBinding.bindingId },
        embedding: {
          domain: 'embedding',
          bindingId: embeddingByokBinding.bindingId,
        },
      },
      aiAvailableProviders: ['ollama'],
      aiServerManagedProviders: ['ollama'],
      aiLastValidatedAt: { ollama: validatedAt },
      availableProvidersByDomain: {
        ...DEFAULT_SETTINGS.availableProvidersByDomain,
        ai: ['ollama'],
        embedding: ['ollama'],
      },
      serverManagedProvidersByDomain: {
        ...DEFAULT_SETTINGS.serverManagedProvidersByDomain,
        ai: ['ollama'],
        embedding: ['ollama'],
      },
      lastValidatedAtByDomain: {
        ...DEFAULT_SETTINGS.lastValidatedAtByDomain,
        embedding: { ollama: validatedAt },
      },
      capabilityModelCatalogs: {
        ai: {
          ollama: {
            byok: {
              [createCapabilityCredentialKey({
                secretsProfileId: 'profile-a',
                credentialId: 'ollama-key-a',
              })]: ['llama3.1'],
            },
            server: ['server-llm'],
          },
        },
        embedding: {
          ollama: {
            byok: {
              [createCapabilityCredentialKey({
                secretsProfileId: 'profile-b',
                credentialId: 'ollama-key-b',
              })]: ['embeddinggemma'],
            },
            server: ['server-embedding'],
          },
        },
      },
    });

    clearServerManagedCapabilities({
      captureAuthenticatedSelection: false,
      authenticatedUserId: null,
    });

    const state = useSettingsStore.getState();
    const aiSelection = state.capabilitySelectionByDomain.ai;
    const embeddingSelection = state.capabilitySelectionByDomain.embedding;
    expect(
      aiSelection ? state.capabilityBindingsById[aiSelection.bindingId] : null
    ).toMatchObject({ source: 'byok', validation: 'valid' });
    expect(
      embeddingSelection
        ? state.capabilityBindingsById[embeddingSelection.bindingId]
        : null
    ).toMatchObject({ source: 'byok', validation: 'valid' });
    expect(state.aiLastValidatedAt.ollama).toBe(validatedAt);
    expect(state.lastValidatedAtByDomain.embedding.ollama).toBe(validatedAt);
    expect(state.providerHealthByDomain.ai.ollama).toMatchObject({
      status: 'valid',
      source: 'byok',
    });
    expect(state.providerHealthByDomain.embedding.ollama).toMatchObject({
      status: 'valid',
      source: 'byok',
    });
  });

  it('登出后保留 Tencent BYOK 的有效状态并移除 Server STT Binding', () => {
    const validatedAt = 1_700_000_000_000;
    const byokBinding = createCapabilityBinding({
      domain: 'stt',
      providerId: 'tencent-asr',
      serviceId: 'tencent-sentence',
      source: 'byok',
      secretsProfileId: 'byok:tencent-asr:default',
      credentialId: 'default',
      validation: 'valid',
    });
    const serverBinding = createCapabilityBinding({
      domain: 'stt',
      providerId: 'tencent-asr',
      serviceId: 'tencent-sentence',
      source: 'server',
      validation: 'valid',
    });
    useSettingsStore.setState({
      ...DEFAULT_SETTINGS,
      capabilityBindingsById: {
        [byokBinding.bindingId]: byokBinding,
        [serverBinding.bindingId]: serverBinding,
      },
      capabilitySelectionByDomain: {
        ...DEFAULT_SETTINGS.capabilitySelectionByDomain,
        stt: { domain: 'stt', bindingId: byokBinding.bindingId },
      },
      availableProvidersByDomain: {
        ...DEFAULT_SETTINGS.availableProvidersByDomain,
        stt: ['tencent-asr'],
      },
      serverManagedProvidersByDomain: {
        ...DEFAULT_SETTINGS.serverManagedProvidersByDomain,
        stt: ['tencent-asr'],
      },
      sttLastValidatedAt: {
        ...DEFAULT_SETTINGS.sttLastValidatedAt,
        'tencent-asr': validatedAt,
      },
    });

    clearServerManagedCapabilities({
      captureAuthenticatedSelection: false,
      authenticatedUserId: null,
    });

    const state = useSettingsStore.getState();
    expect(
      Object.values(state.capabilityBindingsById).filter(
        binding => binding.domain === 'stt' && binding.source === 'server'
      )
    ).toEqual([]);
    expect(state.capabilityBindingsById[byokBinding.bindingId]).toMatchObject({
      validation: 'valid',
    });
    expect(state.capabilitySelectionByDomain.stt).toEqual({
      domain: 'stt',
      bindingId: byokBinding.bindingId,
    });
    expect(state.sttLastValidatedAt['tencent-asr']).toBe(validatedAt);
    expect(state.providerHealthByDomain.stt['tencent-asr']).toMatchObject({
      status: 'valid',
      source: 'byok',
    });
  });

  it('uses domain setters for provider source and selection cleanup', () => {
    const settings = {
      ...DEFAULT_SETTINGS,
      capabilityBindingsById: {},
      capabilitySelectionByDomain: {},
      providerSourceByDomain: {
        ai: { aliyun: 'server' },
        stt: { 'tencent-asr': 'server' },
        embedding: { aliyun: 'server' },
      },
      selectedModelByDomain: {
        ai: {},
        embedding: {},
      },
      providerConfigs: {},
      aiAvailableProviders: ['aliyun'],
      aiServerManagedProviders: ['aliyun'],
      aiLastValidatedAt: { aliyun: null },
      sttLastValidatedAt: { 'tencent-asr': null },
      tencentAsrSecretId: '',
      tencentAsrSecretKey: '',
      availableProvidersByDomain: {
        stt: ['tencent-asr'],
        embedding: ['aliyun'],
      },
      serverManagedProvidersByDomain: {
        stt: ['tencent-asr'],
        embedding: ['aliyun'],
      },
      lastValidatedAtByDomain: { embedding: { aliyun: null } },
      setDomainLastAuthenticatedSelectionForUser: vi.fn(),
      setAiProviderSource: vi.fn(),
      setEmbeddingProviderSource: vi.fn(),
      setDomainProviderSource: vi.fn(),
      setCapabilityModelCatalog: vi.fn(),
      setAiServerManagedProviders: vi.fn(),
      setDomainServerManagedProviders: vi.fn(),
      setOllamaServerBaseUrl: vi.fn(),
      setAiServerDualChannelPricingProviders: vi.fn(),
      setAiServerReserveEstimates: vi.fn(),
      setAiAvailableProviders: vi.fn(),
      setDomainAvailableProviders: vi.fn(),
      setAiProvider: vi.fn(),
      removeCapabilityBindingsBySource: vi.fn(),
      clearCapabilitySelection: vi.fn(),
      setEmbeddingProvider: vi.fn(),
      setEmbeddingModel: vi.fn(),
    };
    vi.spyOn(useSettingsStore, 'getState').mockReturnValue(settings as never);

    clearServerManagedCapabilities({
      captureAuthenticatedSelection: false,
      authenticatedUserId: null,
    });

    expect(settings.setDomainProviderSource).toHaveBeenCalled();
    expect(settings.clearCapabilitySelection).toHaveBeenCalledWith('ai');
    expect(settings.clearCapabilitySelection).toHaveBeenCalledWith('embedding');
    expect(settings.clearCapabilitySelection).toHaveBeenCalledWith('stt');
    expect(settings.setAiProviderSource).not.toHaveBeenCalled();
    expect(settings.setEmbeddingProviderSource).not.toHaveBeenCalled();
    expect(settings.setAiProvider).not.toHaveBeenCalled();
    expect(settings.setEmbeddingProvider).not.toHaveBeenCalled();
  });

  // ========== AI Domain Tests ==========

  it('clears AI selection when auth lost and source is server without BYOK validation', () => {
    const settings = {
      ...DEFAULT_SETTINGS,
      selectedModelByDomain: {
        ai: {},
        embedding: {},
      },
      providerConfigs: {},
      providerSourceByDomain: {
        ai: { aliyun: 'server' },
        stt: {},
        embedding: {},
      },
      aiAvailableProviders: ['aliyun'],
      aiServerManagedProviders: ['aliyun'],
      aiLastValidatedAt: { aliyun: null },
      sttLastValidatedAt: {},
      tencentAsrSecretId: '',
      tencentAsrSecretKey: '',
      availableProvidersByDomain: { stt: [], embedding: [] },
      serverManagedProvidersByDomain: { embedding: [] },
      lastValidatedAtByDomain: { embedding: {} },
      setDomainLastAuthenticatedSelectionForUser: vi.fn(),
      setDomainProviderSource: vi.fn(),
      setDomainProviderHealth: vi.fn(),
      setCapabilityModelCatalog: vi.fn(),
      setAiServerManagedProviders: vi.fn(),
      setDomainServerManagedProviders: vi.fn(),
      setOllamaServerBaseUrl: vi.fn(),
      setAiServerDualChannelPricingProviders: vi.fn(),
      setAiServerReserveEstimates: vi.fn(),
      setAiAvailableProviders: vi.fn(),
      setDomainAvailableProviders: vi.fn(),
      removeCapabilityBindingsBySource: vi.fn(),
      clearCapabilitySelection: vi.fn(),
      setEmbeddingModel: vi.fn(),
    };
    vi.spyOn(useSettingsStore, 'getState').mockReturnValue(settings as never);

    clearServerManagedCapabilities({
      captureAuthenticatedSelection: false,
      authenticatedUserId: null,
    });

    expect(settings.setAiAvailableProviders).toHaveBeenCalledWith([]);
    expect(settings.clearCapabilitySelection).toHaveBeenCalledWith('ai');
  });

  it('falls back from a server AI selection to another executable BYOK binding', () => {
    const selectedServerBinding = createCapabilityBinding({
      domain: 'ai',
      providerId: 'aliyun',
      serviceId: 'llm',
      source: 'server',
      modelId: 'qwen-plus',
      validation: 'valid',
    });
    const availableByokBinding = createCapabilityBinding({
      domain: 'ai',
      providerId: 'openai',
      serviceId: 'llm',
      source: 'byok',
      secretsProfileId: 'openai-profile',
      credentialId: 'openai-key',
      modelId: 'gpt-4.1',
      validation: 'valid',
    });
    const settings = {
      ...DEFAULT_SETTINGS,
      selectedModelByDomain: {
        ai: { aliyun: 'qwen-plus' },
        embedding: {},
      },
      providerConfigs: {
        aliyun: { model: 'qwen-plus' },
      },
      providerSourceByDomain: {
        ai: { openai: 'byok', aliyun: 'server' },
        stt: {},
        embedding: {},
      },
      capabilityBindingsById: {
        [selectedServerBinding.bindingId]: selectedServerBinding,
        [availableByokBinding.bindingId]: availableByokBinding,
      },
      capabilitySelectionByDomain: {
        ai: { domain: 'ai', bindingId: selectedServerBinding.bindingId },
      },
      aiAvailableProviders: ['openai', 'aliyun'],
      aiServerManagedProviders: ['aliyun'],
      aiLastValidatedAt: { openai: 1_700_000_000_000, aliyun: 1_700_000_000_000 }, // Has BYOK validation
      sttLastValidatedAt: {},
      tencentAsrSecretId: '',
      tencentAsrSecretKey: '',
      availableProvidersByDomain: { stt: [], embedding: [] },
      serverManagedProvidersByDomain: { embedding: [] },
      lastValidatedAtByDomain: { embedding: {} },
      setDomainLastAuthenticatedSelectionForUser: vi.fn(),
      setDomainProviderSource: vi.fn(),
      setDomainProviderHealth: vi.fn(),
      setCapabilityModelCatalog: vi.fn(),
      setAiServerManagedProviders: vi.fn(),
      setDomainServerManagedProviders: vi.fn(),
      setOllamaServerBaseUrl: vi.fn(),
      setAiServerDualChannelPricingProviders: vi.fn(),
      setAiServerReserveEstimates: vi.fn(),
      setAiAvailableProviders: vi.fn(),
      setDomainAvailableProviders: vi.fn(),
      setCapabilitySelection: vi.fn(),
      removeCapabilityBindingsBySource: vi.fn(),
      clearCapabilitySelection: vi.fn(),
      setEmbeddingModel: vi.fn(),
    };
    vi.spyOn(useSettingsStore, 'getState').mockReturnValue(settings as never);

    clearServerManagedCapabilities({
      captureAuthenticatedSelection: false,
      authenticatedUserId: null,
    });

    // 中文：只保留有 BYOK Binding 的 Provider，并把正式 Selection 切到该 Binding。
    expect(settings.setAiAvailableProviders).toHaveBeenCalledWith(['openai']);
    expect(settings.setCapabilitySelection).toHaveBeenCalledWith({
      domain: 'ai',
      bindingId: availableByokBinding.bindingId,
    });
  });

  // ========== Embedding Domain Tests ==========

  it('clears embedding selection when auth lost and source is server without BYOK validation', () => {
    const settings = {
      ...DEFAULT_SETTINGS,
      selectedModelByDomain: {
        ai: {},
        embedding: {},
      },
      providerConfigs: {},
      providerSourceByDomain: {
        ai: {},
        stt: {},
        embedding: { aliyun: 'server' },
      },
      aiAvailableProviders: [],
      aiServerManagedProviders: [],
      aiLastValidatedAt: {},
      sttLastValidatedAt: {},
      tencentAsrSecretId: '',
      tencentAsrSecretKey: '',
      availableProvidersByDomain: { stt: [], embedding: ['aliyun'] },
      serverManagedProvidersByDomain: { embedding: ['aliyun'] },
      lastValidatedAtByDomain: { embedding: { aliyun: null } },
      setDomainLastAuthenticatedSelectionForUser: vi.fn(),
      setDomainProviderSource: vi.fn(),
      setDomainProviderHealth: vi.fn(),
      setCapabilityModelCatalog: vi.fn(),
      setAiServerManagedProviders: vi.fn(),
      setDomainServerManagedProviders: vi.fn(),
      setOllamaServerBaseUrl: vi.fn(),
      setAiServerDualChannelPricingProviders: vi.fn(),
      setAiServerReserveEstimates: vi.fn(),
      setAiAvailableProviders: vi.fn(),
      setDomainAvailableProviders: vi.fn(),
      removeCapabilityBindingsBySource: vi.fn(),
      clearCapabilitySelection: vi.fn(),
      setEmbeddingModel: vi.fn(),
    };
    vi.spyOn(useSettingsStore, 'getState').mockReturnValue(settings as never);

    clearServerManagedCapabilities({
      captureAuthenticatedSelection: false,
      authenticatedUserId: null,
    });

    // 中文：登出后 Server 能力已经失效，不能再把它放回 Embedding 可用列表。
    expect(settings.setDomainAvailableProviders).toHaveBeenCalledWith(
      'embedding',
      []
    );
    expect(settings.clearCapabilitySelection).toHaveBeenCalledWith('embedding');
  });

  it('falls back from a server Embedding selection to an executable BYOK binding', () => {
    const selectedServerBinding = createCapabilityBinding({
      domain: 'embedding',
      providerId: 'aliyun',
      serviceId: 'embedding',
      source: 'server',
      modelId: 'text-embedding-v4',
      validation: 'valid',
    });
    const availableByokBinding = createCapabilityBinding({
      domain: 'embedding',
      providerId: 'ollama',
      serviceId: 'embedding',
      source: 'byok',
      secretsProfileId: 'ollama-profile',
      credentialId: 'ollama-key',
      modelId: 'embeddinggemma',
      validation: 'valid',
    });
    const settings = {
      ...DEFAULT_SETTINGS,
      selectedModelByDomain: {
        ai: {},
        embedding: { aliyun: 'text-embedding-v4' },
      },
      providerConfigs: {},
      providerSourceByDomain: {
        ai: {},
        stt: {},
        embedding: { ollama: 'byok', aliyun: 'server' },
      },
      capabilityBindingsById: {
        [selectedServerBinding.bindingId]: selectedServerBinding,
        [availableByokBinding.bindingId]: availableByokBinding,
      },
      capabilitySelectionByDomain: {
        embedding: {
          domain: 'embedding',
          bindingId: selectedServerBinding.bindingId,
        },
      },
      aiAvailableProviders: [],
      aiServerManagedProviders: [],
      aiLastValidatedAt: {},
      sttLastValidatedAt: {},
      tencentAsrSecretId: '',
      tencentAsrSecretKey: '',
      availableProvidersByDomain: { stt: [], embedding: ['ollama', 'aliyun'] },
      serverManagedProvidersByDomain: { embedding: ['aliyun'] },
      lastValidatedAtByDomain: { embedding: { ollama: 1_700_000_000_000, aliyun: 1_700_000_000_000 } }, // Has BYOK validation
      setDomainLastAuthenticatedSelectionForUser: vi.fn(),
      setDomainProviderSource: vi.fn(),
      setDomainProviderHealth: vi.fn(),
      setCapabilityModelCatalog: vi.fn(),
      setAiServerManagedProviders: vi.fn(),
      setDomainServerManagedProviders: vi.fn(),
      setOllamaServerBaseUrl: vi.fn(),
      setAiServerDualChannelPricingProviders: vi.fn(),
      setAiServerReserveEstimates: vi.fn(),
      setAiAvailableProviders: vi.fn(),
      setDomainAvailableProviders: vi.fn(),
      setCapabilitySelection: vi.fn(),
      removeCapabilityBindingsBySource: vi.fn(),
      clearCapabilitySelection: vi.fn(),
      setEmbeddingModel: vi.fn(),
    };
    vi.spyOn(useSettingsStore, 'getState').mockReturnValue(settings as never);

    clearServerManagedCapabilities({
      captureAuthenticatedSelection: false,
      authenticatedUserId: null,
    });

    // 中文：只保留仍属于 BYOK 的 Provider，不把失效 Server 选择放回列表。
    expect(settings.setDomainAvailableProviders).toHaveBeenCalledWith(
      'embedding',
      ['ollama']
    );
    // 中文：Embedding 同样只能从正式 BYOK Binding 恢复，不得使用验证时间戳猜路由。
    expect(settings.setCapabilitySelection).toHaveBeenCalledWith({
      domain: 'embedding',
      bindingId: availableByokBinding.bindingId,
    });
  });

  // ========== STT Domain Tests (existing) ==========

  it('keeps dual-capability tencent-asr with byok credentials when server source is lost', () => {
    const settings = {
      ...DEFAULT_SETTINGS,
      selectedModelByDomain: {
        ai: {
          aliyun: 'qwen-plus',
        },
        embedding: {
          aliyun: 'text-embedding-v4',
        },
      },
      providerConfigs: {
        aliyun: { model: 'qwen-plus' },
      },
      providerSourceByDomain: {
        ai: { aliyun: 'server' },
        stt: { macos: 'local', 'tencent-asr': 'server' },
        embedding: { aliyun: 'server' },
      },
      aiAvailableProviders: ['aliyun'],
      aiServerManagedProviders: ['aliyun'],
      aiLastValidatedAt: { aliyun: 1_700_000_000_000 },
      sttLastValidatedAt: { macos: null, 'tencent-asr': 1_700_000_000_000 },
      tencentAsrSecretId: 'sid',
      tencentAsrSecretKey: 'skey',
      availableProvidersByDomain: {
        stt: ['macos', 'tencent-asr'],
        embedding: ['aliyun'],
      },
      serverManagedProvidersByDomain: {
        stt: ['tencent-asr'],
        embedding: ['aliyun'],
      },
      lastValidatedAtByDomain: {
        embedding: { aliyun: 1_700_000_000_000 },
      },
      /** 中文：清理后的 STT 回退只能通过已验证 Binding 交付。 */
      capabilityBindingsById: {
        'stt:macos:macos-native:local::': {
          bindingId: 'stt:macos:macos-native:local::',
          domain: 'stt',
          providerId: 'macos',
          serviceId: 'macos-native',
          source: 'local',
          validation: 'valid',
        },
        [createValidTencentSentenceBinding().bindingId]:
          createValidTencentSentenceBinding(),
      },
      /** 中文：正式选择指向已验证的 Tencent 一句话 BYOK Binding。 */
      capabilitySelectionByDomain: {
        stt: {
          domain: 'stt',
          bindingId: createValidTencentSentenceBinding().bindingId,
        },
      },
      setDomainLastAuthenticatedSelectionForUser: vi.fn(),
      setDomainProviderSource: vi.fn(),
      setDomainProviderHealth: vi.fn(),
      setCapabilityModelCatalog: vi.fn(),
      setAiServerManagedProviders: vi.fn(),
      setDomainServerManagedProviders: vi.fn(),
      setOllamaServerBaseUrl: vi.fn(),
      setAiServerDualChannelPricingProviders: vi.fn(),
      setAiServerReserveEstimates: vi.fn(),
      setAiAvailableProviders: vi.fn(),
      setDomainAvailableProviders: vi.fn(),
      setCapabilitySelection: vi.fn(),
      removeCapabilityBindingsBySource: vi.fn(),
      clearCapabilitySelection: vi.fn(),
      setEmbeddingModel: vi.fn(),
    };
    vi.spyOn(useSettingsStore, 'getState').mockReturnValue(settings as never);

    clearServerManagedCapabilities({
      captureAuthenticatedSelection: false,
      authenticatedUserId: null,
    });

    // 中文：旧镜像没有对应的正式 AI Binding，不能让 Server Provider 在登出后复活。
    expect(settings.setAiAvailableProviders).toHaveBeenCalledWith([]);
    expect(settings.clearCapabilitySelection).toHaveBeenCalledWith('ai');

    // 中文：STT 必须沿用正式冻结的 Tencent Binding。
    expect(settings.setDomainAvailableProviders).toHaveBeenCalledWith('stt', [
      'macos',
      'tencent-asr',
    ]);
    expect(settings.setCapabilitySelection).toHaveBeenCalledWith({
      domain: 'stt',
      bindingId: createValidTencentSentenceBinding().bindingId,
    });

    // 中文：Embedding 的 Server Provider 已失效且没有 BYOK 路由，列表和选择都清空。
    expect(settings.setDomainAvailableProviders).toHaveBeenCalledWith(
      'embedding',
      []
    );
    expect(settings.clearCapabilitySelection).toHaveBeenCalledWith('embedding');

    // 中文：macOS 的来源已经由正式 Binding 表达，不再额外写入旧 Provider 来源镜像。
    expect(settings.setDomainProviderSource).not.toHaveBeenCalledWith(
      'stt',
      'macos',
      'local'
    );
  });

  it('clears tencent-asr selection when auth lost and source is server', () => {
    const settings = {
      ...DEFAULT_SETTINGS,
      selectedModelByDomain: {
        ai: { aliyun: 'qwen-plus' },
        embedding: {},
      },
      providerConfigs: {
        aliyun: { model: 'qwen-plus' },
      },
      providerSourceByDomain: {
        ai: { aliyun: 'server' },
        stt: { 'tencent-asr': 'server' },
        embedding: {},
      },
      aiAvailableProviders: ['aliyun'],
      aiServerManagedProviders: ['aliyun'],
      aiLastValidatedAt: { aliyun: null },
      sttLastValidatedAt: { 'tencent-asr': null },
      tencentAsrSecretId: '',
      tencentAsrSecretKey: '',
      availableProvidersByDomain: { stt: ['tencent-asr'], embedding: [] },
      serverManagedProvidersByDomain: { stt: ['tencent-asr'], embedding: [] },
      lastValidatedAtByDomain: { embedding: {} },
      /** 中文：本测试没有可执行 STT Binding，必须清空正式选择。 */
      capabilityBindingsById: {},
      setDomainLastAuthenticatedSelectionForUser: vi.fn(),
      setDomainProviderSource: vi.fn(),
      setDomainProviderHealth: vi.fn(),
      setCapabilityModelCatalog: vi.fn(),
      setAiServerManagedProviders: vi.fn(),
      setDomainServerManagedProviders: vi.fn(),
      setOllamaServerBaseUrl: vi.fn(),
      setAiServerDualChannelPricingProviders: vi.fn(),
      setAiServerReserveEstimates: vi.fn(),
      setAiAvailableProviders: vi.fn(),
      setDomainAvailableProviders: vi.fn(),
      removeCapabilityBindingsBySource: vi.fn(),
      clearCapabilitySelection: vi.fn(),
      setEmbeddingModel: vi.fn(),
    };
    vi.spyOn(useSettingsStore, 'getState').mockReturnValue(settings as never);

    clearServerManagedCapabilities({
      captureAuthenticatedSelection: false,
      authenticatedUserId: null,
    });

    // Server source tencent-asr should be removed from available providers
    expect(settings.setDomainAvailableProviders).toHaveBeenCalledWith(
      'stt',
      []
    );
    // Selection should be cleared through the formal capability action.
    expect(settings.clearCapabilitySelection).toHaveBeenCalledWith('stt');
  });

  it('按运行时目录清理开发 mock 的 STT Server 来源，不依赖生产静态名单', () => {
    const settings = {
      ...DEFAULT_SETTINGS,
      selectedModelByDomain: {
        ai: {},
        embedding: {},
      },
      providerConfigs: {},
      providerSourceByDomain: {
        ai: {},
        stt: { 'aliyun-stt-mock': 'server' },
        embedding: {},
      },
      aiAvailableProviders: [],
      aiServerManagedProviders: [],
      aiLastValidatedAt: {},
      sttLastValidatedAt: { 'aliyun-stt-mock': 1_700_000_000_000 },
      tencentAsrSecretId: '',
      tencentAsrSecretKey: '',
      availableProvidersByDomain: {
        stt: ['aliyun-stt-mock'],
        embedding: [],
      },
      serverManagedProvidersByDomain: {
        stt: ['aliyun-stt-mock'],
        embedding: [],
      },
      lastValidatedAtByDomain: { embedding: {} },
      /** 中文：开发 mock 也必须通过正式 Binding 交付；本夹具没有有效 Binding。 */
      capabilityBindingsById: {},
      setDomainLastAuthenticatedSelectionForUser: vi.fn(),
      setDomainProviderSource: vi.fn(),
      setDomainProviderHealth: vi.fn(),
      setCapabilityModelCatalog: vi.fn(),
      setAiServerManagedProviders: vi.fn(),
      setDomainServerManagedProviders: vi.fn(),
      setOllamaServerBaseUrl: vi.fn(),
      setAiServerDualChannelPricingProviders: vi.fn(),
      setAiServerReserveEstimates: vi.fn(),
      setAiAvailableProviders: vi.fn(),
      setDomainAvailableProviders: vi.fn(),
      removeCapabilityBindingsBySource: vi.fn(),
      clearCapabilitySelection: vi.fn(),
      setEmbeddingModel: vi.fn(),
    };
    vi.spyOn(useSettingsStore, 'getState').mockReturnValue(settings as never);

    clearServerManagedCapabilities({
      captureAuthenticatedSelection: false,
      authenticatedUserId: null,
    });

    expect(settings.setDomainProviderSource).not.toHaveBeenCalledWith(
      'stt',
      'aliyun-stt-mock',
      'byok'
    );
    expect(settings.setDomainAvailableProviders).toHaveBeenCalledWith(
      'stt',
      []
    );
    expect(settings.clearCapabilitySelection).toHaveBeenCalledWith('stt');
  });

  it('keeps tencent-asr selection when auth lost but source is byok with valid credentials', () => {
    const settings = {
      ...DEFAULT_SETTINGS,
      selectedModelByDomain: {
        ai: { aliyun: 'qwen-plus' },
        embedding: {},
      },
      providerConfigs: {
        aliyun: { model: 'qwen-plus' },
      },
      providerSourceByDomain: {
        ai: { aliyun: 'server' },
        stt: { 'tencent-asr': 'byok' }, // BYOK source
        embedding: {},
      },
      aiAvailableProviders: ['aliyun'],
      aiServerManagedProviders: ['aliyun'],
      aiLastValidatedAt: { aliyun: null },
      sttLastValidatedAt: { 'tencent-asr': 1_700_000_000_000 },
      tencentAsrSecretId: 'valid-secret-id',
      tencentAsrSecretKey: 'valid-secret-key',
      availableProvidersByDomain: { stt: ['tencent-asr'], embedding: [] },
      serverManagedProvidersByDomain: { stt: [], embedding: [] },
      lastValidatedAtByDomain: { embedding: {} },
      /** 中文：BYOK 可见性必须由正式能力绑定证明，而不是只看旧时间戳。 */
      capabilityBindingsById: {
        [createValidTencentSentenceBinding().bindingId]:
          createValidTencentSentenceBinding(),
      },
      setDomainLastAuthenticatedSelectionForUser: vi.fn(),
      setDomainProviderSource: vi.fn(),
      setDomainProviderHealth: vi.fn(),
      setCapabilityModelCatalog: vi.fn(),
      setAiServerManagedProviders: vi.fn(),
      setDomainServerManagedProviders: vi.fn(),
      setOllamaServerBaseUrl: vi.fn(),
      setAiServerDualChannelPricingProviders: vi.fn(),
      setAiServerReserveEstimates: vi.fn(),
      setAiAvailableProviders: vi.fn(),
      setDomainAvailableProviders: vi.fn(),
      setCapabilitySelection: vi.fn(),
      removeCapabilityBindingsBySource: vi.fn(),
      clearCapabilitySelection: vi.fn(),
      setEmbeddingModel: vi.fn(),
    };
    vi.spyOn(useSettingsStore, 'getState').mockReturnValue(settings as never);

    clearServerManagedCapabilities({
      captureAuthenticatedSelection: false,
      authenticatedUserId: null,
    });

    // BYOK source tencent-asr should remain visible and selected
    expect(settings.setDomainAvailableProviders).toHaveBeenCalledWith(
      'stt',
      ['tencent-asr']
    );
    expect(settings.setCapabilitySelection).toHaveBeenCalledWith({
      domain: 'stt',
      bindingId: createValidTencentSentenceBinding().bindingId,
    });
    expect(settings.setDomainProviderSource).not.toHaveBeenCalledWith(
      'stt',
      'tencent-asr',
      'byok'
    );
  });
});
