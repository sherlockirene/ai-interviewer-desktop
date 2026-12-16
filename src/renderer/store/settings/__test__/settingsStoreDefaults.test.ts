import { describe, expect, it } from 'vitest';

import {
  createCapabilityBinding,
  resolveCapabilitySelectionBinding,
} from 'shared/capabilities/capabilitySelection';
import {
  DEFAULT_SETTINGS,
  migrateSettingsSnapshot,
} from '../settingsStoreDefaults';

/** 中文：测试中从正式 Selection/Binding 读取活动 Provider。 */
const getSelectedProvider = (
  /** 中文：要检查的设置快照。 */
  snapshot: ReturnType<typeof migrateSettingsSnapshot>,
  /** 中文：要检查的能力域。 */
  domain: 'ai' | 'embedding' | 'stt' | 'ocr'
): string | null => {
  const selection = snapshot.capabilitySelectionByDomain[domain];
  const binding = resolveCapabilitySelectionBinding(
    selection,
    Object.values(snapshot.capabilityBindingsById)
  );
  return binding?.providerId ?? null;
};

describe('migrateSettingsSnapshot', () => {
  it('重启迁移保留精确能力绑定的验证时间', () => {
    const binding = { ...createCapabilityBinding({ domain: 'embedding', providerId: 'ollama', serviceId: 'embedding', source: 'byok', secretsProfileId: 'default', credentialId: 'saved', modelId: 'nomic', validation: 'valid' }), lastVerifiedAt: 1700000000000 };
    const result = migrateSettingsSnapshot({ capabilityBindingsById: { [binding.bindingId]: binding } });
    expect(result.capabilityBindingsById[binding.bindingId]?.lastVerifiedAt).toBe(1700000000000);
  });
  it('defaults new overlay settings to opaque while preserving saved opacity', () => {
    expect(DEFAULT_SETTINGS.overlayOpacity).toBe(100);
    expect(DEFAULT_SETTINGS.focusModeSettings.overlayOpacity).toBe(100);

    const migrated = migrateSettingsSnapshot({
      overlayOpacity: 76,
      focusModeSettings: { overlayOpacity: 64 },
    });

    expect(migrated.overlayOpacity).toBe(76);
    expect(migrated.focusModeSettings.overlayOpacity).toBe(64);
  });

  it('不再把旧的 BYOK 展示档案镜像迁入正式设置状态', () => {
    const migrated = migrateSettingsSnapshot({
      byokProfilesById: {
        'byok:tencent-asr:tencent-account-a': {
          credentialProfileId: 'byok:tencent-asr:tencent-account-a',
          providerId: 'tencent-asr',
          source: 'byok',
          displayName: 'Tencent production key',
        },
      },
    });

    expect(migrated).not.toHaveProperty('byokProfilesById');
  });

  it('丢弃旧的未区分来源能力快照并保留新的来源隔离快照', () => {
    const migrated = migrateSettingsSnapshot({
      aiModelCapabilities: {
        aliyun: { 'qwen-plus': { reasoning: { supported: true } } },
      },
      aiModelCapabilitiesBySource: {
        aliyun: {
          server: { 'qwen-plus': { reasoning: { supported: true } } },
        },
      },
    });

    expect(migrated).not.toHaveProperty('aiModelCapabilities');
    expect(migrated.aiModelCapabilitiesBySource).toEqual({
      aliyun: {
        server: { 'qwen-plus': { reasoning: { supported: true } } },
      },
    });
  });

  it('迁移时丢弃无法区分能力域和来源的旧模型目录', () => {
    const migrated = migrateSettingsSnapshot({
      providerAvailableModels: {
        aliyun: ['qwen-plus', 'text-embedding-v4'],
      },
      capabilityModelCatalogs: {},
    });

    expect(migrated).not.toHaveProperty('providerAvailableModels');
    expect(migrated.capabilityModelCatalogs).toEqual({});
  });

  it('迁移时丢弃缺少凭据身份的旧 BYOK 缓存并保留 Server 与新格式缓存', () => {
    /** 中文：旧版 Provider/source BYOK 目录没有凭据身份，不能安全沿用。 */
    const legacyCatalogs = {
      ai: {
        aliyun: {
          byok: ['qwen-plus'],
          server: ['qwen-server'],
        },
      },
    };
    /** 中文：旧版 Provider/source 能力快照同样没有具体凭据归属。 */
    const legacyModelCapabilities = {
      aliyun: {
        byok: { 'qwen-plus': { reasoning: { supported: true } } },
        server: { 'qwen-server': { reasoning: { supported: false } } },
      },
    };
    const migrated = migrateSettingsSnapshot({
      capabilityModelCatalogs: legacyCatalogs,
      aiModelCapabilitiesBySource: legacyModelCapabilities,
    });

    expect(migrated.capabilityModelCatalogs).toEqual({
      ai: { aliyun: { server: ['qwen-server'] } },
    });
    expect(migrated.aiModelCapabilitiesBySource).toEqual({
      aliyun: {
        server: { 'qwen-server': { reasoning: { supported: false } } },
      },
    });
  });

  it('从旧设置快照迁移时丢弃明文 Provider API Key', () => {
    const migrated = migrateSettingsSnapshot({
      openAiApiKey: 'legacy-openai-secret',
      claudeApiKey: 'legacy-claude-secret',
      ollamaApiKey: 'legacy-ollama-top-level-secret',
      volcengineApiKey: 'legacy-volcengine-secret',
      aliyunApiKey: 'legacy-aliyun-secret',
      providerConfigs: {
        openai: {
          apiKey: 'legacy-openai-secret',
          baseUrl: 'https://api.openai.com/v1',
          model: 'gpt-4o-mini',
        },
        ollama: {
          apiKey: 'legacy-ollama-secret',
          baseUrl: 'http://localhost:11434',
          model: 'llama3',
        },
      },
    });

    expect(migrated).not.toHaveProperty('openAiApiKey');
    expect(migrated).not.toHaveProperty('claudeApiKey');
    expect(migrated).not.toHaveProperty('ollamaApiKey');
    expect(migrated).not.toHaveProperty('volcengineApiKey');
    expect(migrated).not.toHaveProperty('aliyunApiKey');
    expect(migrated.providerConfigs.openai).not.toHaveProperty('apiKey');
    expect(migrated.providerConfigs.ollama).not.toHaveProperty('apiKey');
    expect(migrated.providerConfigs.openai?.model).toBe('gpt-4o-mini');
  });

  it('migrates legacy task model strings into full task bindings and removes the old config', () => {
    const baseBinding = createCapabilityBinding({
      domain: 'ai',
      providerId: 'openai',
      serviceId: 'llm',
      source: 'byok',
      secretsProfileId: 'profile-a',
      credentialId: 'credential-a',
      modelId: 'base-model',
      validation: 'valid',
    });
    const migrated = migrateSettingsSnapshot({
      capabilityBindingsById: { [baseBinding.bindingId]: baseBinding },
      capabilitySelectionByDomain: {
        ai: {
          domain: 'ai',
          bindingId: baseBinding.bindingId,
          modelId: 'base-model',
        },
      },
      aiTaskModelConfig: {
        'replay-card-review': 'gpt-4.1-mini',
        'replay-session-review': '   ',
      },
    });
    const cardSelection =
      migrated.capabilitySelectionByTask['replay-card-review'];
    expect(cardSelection).toBeDefined();
    const cardBinding = cardSelection
      ? migrated.capabilityBindingsById[cardSelection.bindingId]
      : undefined;

    expect(cardBinding).toMatchObject({
      providerId: 'openai',
      source: 'byok',
      secretsProfileId: 'profile-a',
      credentialId: 'credential-a',
      modelId: 'gpt-4.1-mini',
    });
    expect(migrated.capabilitySelectionByTask).not.toHaveProperty(
      'replay-session-review'
    );
    expect(migrated).not.toHaveProperty('aiTaskModelConfig');
  });

  it('does not seed ollama model defaults into a fresh snapshot', async () => {
    const defaultsModule = await import('../settingsStoreDefaults');
    const { DEFAULT_SETTINGS } = defaultsModule;

    expect(DEFAULT_SETTINGS.selectedModelByDomain.ai.ollama).toBe('');
    expect(DEFAULT_SETTINGS.providerConfigs.ollama?.model).toBe('');
  });

  it('默认不把 Tencent STT 来源声明为 Server', async () => {
    const defaultsModule = await import('../settingsStoreDefaults');
    const { DEFAULT_SETTINGS } = defaultsModule;

    expect(DEFAULT_SETTINGS.providerSourceByDomain.stt['tencent-asr']).toBe(
      'byok'
    );
  });

  it('默认设置直接包含 macOS 的完整能力选择，首次启动不依赖迁移补写', async () => {
    const defaultsModule = await import('../settingsStoreDefaults');
    const { DEFAULT_SETTINGS } = defaultsModule;
    const selection = DEFAULT_SETTINGS.capabilitySelectionByDomain.stt;

    expect(selection).toBeDefined();
    expect(
      DEFAULT_SETTINGS.capabilityBindingsById[selection?.bindingId ?? '']
    ).toMatchObject({
      providerId: 'macos',
      serviceId: 'macos-native',
      source: 'local',
      validation: 'valid',
    });
  });

  it('迁移时合并已有新契约状态和旧平行字段生成的状态', () => {
    /** 中文：模拟新版本已经保存的独立 AI Binding。 */
    const existingAiBinding = {
      bindingId: 'ai-openai-chat-byok-profile-a',
      domain: 'ai' as const,
      providerId: 'openai',
      serviceId: 'openai-chat',
      source: 'byok' as const,
      credentialProfileId: 'profile-a',
      validation: 'valid' as const,
    };
    const migrated = migrateSettingsSnapshot({
      /** 中文：新契约只保存了 AI 绑定和选择。 */
      capabilityBindingsById: {
        [existingAiBinding.bindingId]: existingAiBinding,
      },
      capabilitySelectionByDomain: {
        ai: {
          /** 中文：新契约选择所属的能力域。 */
          domain: 'ai',
          /** 中文：新契约选择指向已验证的 AI Binding。 */
          bindingId: existingAiBinding.bindingId,
        },
      },
      /** 中文：旧快照仍保存 macOS STT 的平行选择字段。 */
      selectedProviderByDomain: {
        ai: 'openai',
        embedding: null,
        stt: 'macos',
        tts: {},
        ocr: null,
      },
      selectedServiceByDomain: {
        ai: { openai: 'openai-chat' },
        embedding: {},
        stt: { macos: 'macos-native' },
        tts: {},
        ocr: {},
      },
      providerSourceByDomain: {
        ai: { openai: 'byok' },
        embedding: {},
        stt: { macos: 'local' },
        tts: {},
        ocr: {},
      },
      providerHealthByDomain: {
        ai: { openai: { status: 'valid' } },
        embedding: {},
        stt: {},
        tts: {},
        ocr: {},
      },
    });

    expect(migrated.capabilityBindingsById).toMatchObject({
      [existingAiBinding.bindingId]: existingAiBinding,
    });
    expect(migrated.capabilitySelectionByDomain.ai).toEqual({
      domain: 'ai',
      bindingId: existingAiBinding.bindingId,
    });
    expect(
      Object.values(migrated.capabilityBindingsById).some(
        binding => binding.domain === 'stt' && binding.providerId === 'macos'
      )
    ).toBe(true);
    expect(migrated.capabilitySelectionByDomain.stt).toBeDefined();
  });

  it('迁移缺少 Server 目录时不凭 Provider 名称推断 Tencent Server', () => {
    const migrated = migrateSettingsSnapshot({
      availableProvidersByDomain: {
        ai: [],
        embedding: [],
        stt: ['tencent-asr'],
        tts: [],
        ocr: [],
      },
    });

    expect(migrated.serverManagedProvidersByDomain.stt).not.toContain(
      'tencent-asr'
    );
  });

  it('uses product defaults for ai timeout and teleprompter auto scroll', async () => {
    const defaultsModule = await import('../settingsStoreDefaults');
    const { DEFAULT_SETTINGS } = defaultsModule;

    expect(DEFAULT_SETTINGS.aiRequestTimeoutMs).toBe(60_000);
    expect(DEFAULT_SETTINGS.teleprompterSettings.autoScroll).toBe(true);
  });

  it('新安装不预选未部署的 OCR 模型，旧空选择也保持未选择', async () => {
    const defaultsModule = await import('../settingsStoreDefaults');
    const { DEFAULT_SETTINGS } = defaultsModule;

    expect(getSelectedProvider(DEFAULT_SETTINGS, 'ocr')).toBeNull();
    const migrated = migrateSettingsSnapshot({
      selectedProviderByDomain: {
        ai: null,
        embedding: null,
        stt: 'macos',
        tts: {},
        ocr: null,
      },
    });
    expect(getSelectedProvider(migrated, 'ocr')).toBeNull();
  });

  it('迁移旧版自动预选的 Tesseract 时要求用户重新明确选择', async () => {
    const { DEFAULT_SETTINGS } = await import('../settingsStoreDefaults');
    const legacyTesseract = createCapabilityBinding({
      domain: 'ocr',
      providerId: 'local-tesseract',
      serviceId: 'ocr',
      source: 'local',
      validation: 'valid',
    });
    const migrated = migrateSettingsSnapshot({
      capabilityBindingsById: {
        [legacyTesseract.bindingId]: legacyTesseract,
      },
      capabilitySelectionByDomain: {
        ...DEFAULT_SETTINGS.capabilitySelectionByDomain,
        ocr: { domain: 'ocr', bindingId: legacyTesseract.bindingId },
      },
      providerSourceByDomain: {
        ...DEFAULT_SETTINGS.providerSourceByDomain,
        ocr: { 'local-tesseract': 'local' },
      },
    });

    expect(getSelectedProvider(migrated, 'ocr')).toBeNull();
  });

  it('maps legacy custom provider fields to ollama', () => {
    const migrated = migrateSettingsSnapshot({
      aiProvider: 'custom',
      aiProviderSource: {
        openai: 'byok',
        claude: 'byok',
        custom: 'server',
      },
      aiAvailableProviders: ['openai', 'custom'],
      aiServerManagedProviders: ['custom'],
      aiLastValidatedAt: {
        openai: 1,
        claude: null,
        custom: 2,
      },
      aiLastAuthenticatedSelectionByUser: {
        u1: { provider: 'custom', source: 'server' },
      },
      sttLastAuthenticatedSelectionByUser: {
        u1: { provider: 'tencent-asr', source: 'server' },
      },
    });

    expect(getSelectedProvider(migrated, 'ai')).toBe('ollama');
    expect(migrated.providerSourceByDomain.ai.ollama).toBe('server');
    expect(migrated.aiAvailableProviders).toEqual(['openai', 'ollama']);
    expect(migrated.aiServerManagedProviders).toEqual(['ollama']);
    expect(migrated.aiLastValidatedAt.ollama).toBe(2);
    expect(migrated).not.toHaveProperty('aiLastAuthenticatedSelectionByUser');
    expect(migrated).not.toHaveProperty('sttLastAuthenticatedSelectionByUser');
    expect(migrated.domainLastAuthenticatedSelectionByUser.u1?.ai).toEqual({
      provider: 'ollama',
      source: 'server',
      model: null,
    });
    expect(migrated.domainLastAuthenticatedSelectionByUser.u1?.stt).toEqual({
      provider: 'tencent-asr',
      source: 'server',
      model: null,
    });
  });

  it('consumes legacy provider fields only at migration and does not return them', () => {
    const migrated = migrateSettingsSnapshot({
      aiProvider: 'ollama',
      aiProviderSource: { ollama: 'byok' },
      embeddingProvider: 'aliyun',
      embeddingProviderSource: { aliyun: 'server' },
      embeddingModel: 'text-embedding-v4',
      /** 中文：旧快照需证明阿里云 Server 当前可用，迁移才能恢复 Server Selection。 */
      aiAvailableProviders: ['aliyun'],
      aiServerManagedProviders: ['aliyun'],
    });

    expect(getSelectedProvider(migrated, 'ai')).toBeNull();
    expect(getSelectedProvider(migrated, 'embedding')).toBe('aliyun');
    expect(
      Object.values(migrated.capabilityBindingsById).find(
        binding => binding.domain === 'ai' && binding.providerId === 'ollama'
      )
    ).toMatchObject({
      source: 'byok',
      validation: 'invalid',
      validationReason: 'frozen_credential_reference_missing',
    });
    expect(migrated.providerSourceByDomain).toMatchObject({
      ai: { ollama: 'byok' },
      embedding: { aliyun: 'server' },
    });
    expect(migrated.selectedModelByDomain.embedding.aliyun).toBe(
      'text-embedding-v4'
    );
    expect(migrated).not.toHaveProperty('aiProvider');
    expect(migrated).not.toHaveProperty('aiProviderSource');
    expect(migrated).not.toHaveProperty('embeddingProvider');
    expect(migrated).not.toHaveProperty('embeddingProviderSource');
    expect(migrated).not.toHaveProperty('embeddingModel');
  });

  it('falls back to default openai base url in providerConfigs when persisted value is empty', () => {
    const migrated = migrateSettingsSnapshot({
      openAiBaseUrl: '',
    });

    expect(migrated.providerConfigs.openai?.baseUrl).toBe('https://api.openai.com/v1');
  });

  it('normalizes providerConfigs with legacy fields compatibility', () => {
    const migrated = migrateSettingsSnapshot({
      openAiBaseUrl: 'https://legacy.openai.local/v1',
      openAiModel: 'legacy-model',
      providerConfigs: {
        openai: {
          baseUrl: 'https://schema.openai.local/v1',
          model: 'schema-model',
        },
      },
    });

    expect(migrated.providerConfigs.openai?.baseUrl).toBe(
      'https://legacy.openai.local/v1'
    );
    expect(migrated.providerConfigs.openai?.model).toBe('legacy-model');
  });

  it('prefers providerConfigs models for selectedModelByDomain when top-level model fields are absent', () => {
    const migrated = migrateSettingsSnapshot({
      providerConfigs: {
        openai: {
          baseUrl: 'https://schema.openai.local/v1',
          model: 'schema-openai-model',
        },
        ollama: {
          baseUrl: 'http://schema-ollama:11434',
          model: 'schema-ollama-model',
        },
      },
    });

    expect(migrated.selectedModelByDomain.ai.openai).toBe(
      'schema-openai-model'
    );
    expect(migrated.selectedModelByDomain.ai.ollama).toBe(
      'schema-ollama-model'
    );
  });

  it('does not inject default ollama model when migration input has no persisted model', () => {
    const migrated = migrateSettingsSnapshot({
      aiProvider: 'ollama',
      selectedProviderByDomain: {
        ai: 'ollama',
        embedding: null,
        stt: 'macos',
        tts: {},
        ocr: null,
      },
      providerConfigs: {
        ollama: {
          baseUrl: 'http://localhost:11434',
          model: '',
        },
      },
    });

    expect(migrated.selectedModelByDomain.ai.ollama).toBe('');
    expect(migrated.providerConfigs.ollama?.model).toBe('');
  });

  it('keeps embedding domain selection for aliyun from persisted domain snapshot', () => {
    const migrated = migrateSettingsSnapshot({
      selectedProviderByDomain: {
        ai: null,
        embedding: 'aliyun',
        stt: 'macos',
        tts: {},
        ocr: null,
      },
      selectedModelByDomain: {
        ai: {},
        embedding: {
          aliyun: 'text-embedding-v4',
        },
        stt: {},
        tts: {},
        ocr: {},
      },
      embeddingProvider: null,
      embeddingModel: '',
      /** 中文：旧快照保留可执行来源和 Server 目录，路由才允许恢复。 */
      providerSourceByDomain: {
        embedding: { aliyun: 'server' },
      },
      aiAvailableProviders: ['aliyun'],
      aiServerManagedProviders: ['aliyun'],
    });

    expect(getSelectedProvider(migrated, 'embedding')).toBe('aliyun');
    expect(migrated.selectedModelByDomain.embedding.aliyun).toBe(
      'text-embedding-v4'
    );
  });

  it('prefers domain-selected ai/stt providers over legacy fields during migration', () => {
    const migrated = migrateSettingsSnapshot({
      aiProvider: 'ollama',
      sttProvider: 'tencent-asr',
      selectedProviderByDomain: {
        ai: 'openai',
        embedding: null,
        stt: 'macos',
        tts: {},
        ocr: null,
      },
      /** 中文：AI Server 路由和 macOS 本地路由的来源明确，避免迁移猜来源。 */
      providerSourceByDomain: {
        ai: { openai: 'server' },
        stt: { macos: 'local' },
      },
      aiAvailableProviders: ['openai', 'ollama'],
      aiServerManagedProviders: ['openai'],
      availableProvidersByDomain: {
        stt: ['macos'],
      },
    });

    expect(getSelectedProvider(migrated, 'ai')).toBe('openai');
    expect(getSelectedProvider(migrated, 'stt')).toBe('macos');
  });

  it('prefers domain source maps over legacy source fields during migration', () => {
    const migrated = migrateSettingsSnapshot({
      aiProviderSource: {
        openai: 'byok',
        ollama: 'server',
      },
      sttProviderSource: {
        macos: 'byok',
        openai: 'byok',
        'tencent-asr': 'server',
      },
      providerSourceByDomain: {
        ai: {
          openai: 'server',
          ollama: 'byok',
        },
        embedding: {
          openai: 'byok',
          ollama: 'server',
        },
        stt: {
          macos: 'byok',
          openai: 'server',
          'tencent-asr': 'byok',
        },
        tts: {},
        ocr: {},
      },
    });

    expect(migrated.providerSourceByDomain.ai.openai).toBe('server');
    expect(migrated.providerSourceByDomain.ai.ollama).toBe('byok');
    expect(migrated.providerSourceByDomain.stt.macos).toBe('local');
    expect(migrated.providerSourceByDomain.stt['tencent-asr']).toBe('byok');
  });

  it('只把旧 STT 字段作为迁移输入，不把它们写回 canonical 快照', () => {
    const migrated = migrateSettingsSnapshot({
      /** 中文：模拟旧版本保存的 STT Provider 选择。 */
      sttProvider: 'tencent-asr',
      /** 中文：模拟旧版本保存的 STT Provider 来源。 */
      sttProviderSource: { 'tencent-asr': 'server' },
      /** 中文：模拟旧版本保存的可用 Provider 列表。 */
      sttAvailableProviders: ['tencent-asr'],
    });

    expect(getSelectedProvider(migrated, 'stt')).toBe('tencent-asr');
    expect(migrated.providerSourceByDomain.stt['tencent-asr']).toBe('server');
    expect(migrated.availableProvidersByDomain.stt).toEqual(['tencent-asr']);
    expect(migrated).not.toHaveProperty('sttProvider');
    expect(migrated).not.toHaveProperty('sttProviderSource');
    expect(migrated).not.toHaveProperty('sttAvailableProviders');
  });

  it('将旧版 macOS byok 来源迁移为本地来源', () => {
    const migrated = migrateSettingsSnapshot({
      sttProviderSource: { macos: 'byok' },
      providerSourceByDomain: {
        ai: {},
        embedding: {},
        stt: { macos: 'byok' },
        tts: {},
        ocr: {},
      },
    });

    expect(migrated.providerSourceByDomain.stt.macos).toBe('local');
  });

  it('保留并纠正 sherpa-onnx 的本地 Provider 选择和来源', () => {
    const migrated = migrateSettingsSnapshot({
      /** 中文：模拟旧快照把本地模型误记成远程 BYOK 来源。 */
      availableProvidersByDomain: {
        ai: [],
        embedding: [],
        stt: ['local-sherpa-onnx'],
        tts: [],
        ocr: [],
      },
      selectedProviderByDomain: {
        ai: null,
        embedding: null,
        stt: 'local-sherpa-onnx',
        tts: {},
        ocr: null,
      },
      providerSourceByDomain: {
        ai: {},
        embedding: {},
        stt: { 'local-sherpa-onnx': 'byok' },
        tts: {},
        ocr: {},
      },
    });

    expect(getSelectedProvider(migrated, 'stt')).toBe('local-sherpa-onnx');
    expect(migrated.availableProvidersByDomain.stt).toContain(
      'local-sherpa-onnx'
    );
    expect(migrated.providerSourceByDomain.stt['local-sherpa-onnx']).toBe(
      'local'
    );
    /** 中文：旧 Provider 镜像只可用于恢复正式 Binding，不应进入迁移后的运行态。 */
    expect(migrated.capabilitySelectionByDomain.stt).toBeDefined();
    expect(
      migrated.capabilityBindingsById[
        migrated.capabilitySelectionByDomain.stt?.bindingId ?? ''
      ]
    ).toMatchObject({
      providerId: 'local-sherpa-onnx',
      source: 'local',
    });
    expect(migrated).not.toHaveProperty('selectedProviderByDomain');
  });

  it('在开发环境迁移并保留 Server STT mock 的选择和目录', () => {
    const migrated = migrateSettingsSnapshot({
      sttAvailableProviders: ['aliyun-stt-mock'],
      availableProvidersByDomain: {
        ai: [],
        embedding: [],
        stt: ['aliyun-stt-mock'],
        tts: [],
        ocr: [],
      },
      serverManagedProvidersByDomain: {
        ai: [],
        embedding: [],
        stt: ['aliyun-stt-mock'],
        tts: [],
        ocr: [],
      },
      providerSourceByDomain: {
        ai: {},
        embedding: {},
        stt: { 'aliyun-stt-mock': 'server' },
        tts: {},
        ocr: {},
      },
      selectedProviderByDomain: {
        ai: null,
        embedding: null,
        stt: 'aliyun-stt-mock',
        tts: {},
        ocr: null,
      },
      sttLastValidatedAt: { 'aliyun-stt-mock': 1_700_000_000_000 },
    });

    expect(getSelectedProvider(migrated, 'stt')).toBe('aliyun-stt-mock');
    expect(migrated.availableProvidersByDomain.stt).toEqual([
      'aliyun-stt-mock',
    ]);
    expect(migrated.serverManagedProvidersByDomain.stt).toEqual([
      'aliyun-stt-mock',
    ]);
  });

  it('迁移并清洗按 Provider 持久化的 STT Service 选择', () => {
    const migrated = migrateSettingsSnapshot({
      selectedServiceByDomain: {
        stt: {
          'tencent-asr': '  tencent-realtime  ',
          ignored: '   ',
        },
      },
    });

    expect(migrated.selectedServiceByDomain.stt).toEqual({
      'aliyun-stt-mock': 'aliyun-streaming-mock',
      'local-sherpa-onnx': 'streaming-zipformer-zh-int8',
      macos: 'macos-native',
      openai: 'openai-window',
      'tencent-asr': 'tencent-realtime',
    });
  });

  it('为默认的 macOS STT 选择生成完整能力绑定', () => {
    const migrated = migrateSettingsSnapshot({});
    const selection = migrated.capabilitySelectionByDomain.stt;

    expect(selection).toBeDefined();
    expect(migrated.capabilityBindingsById[selection?.bindingId ?? '']).toMatchObject(
      {
        providerId: 'macos',
        serviceId: 'macos-native',
        source: 'local',
        validation: 'valid',
      }
    );
  });

  it('旧版腾讯 BYOK 缺少精确凭据 ID 时不恢复为可执行选择', () => {
    const migrated = migrateSettingsSnapshot({
      selectedProviderByDomain: {
        ai: null,
        embedding: null,
        stt: 'tencent-asr',
        tts: {},
        ocr: null,
      },
      selectedServiceByDomain: {
        stt: { 'tencent-asr': 'tencent-sentence' },
      },
      providerSourceByDomain: {
        stt: { 'tencent-asr': 'byok' },
      },
      providerHealthByDomain: {
        stt: {
          'tencent-asr': {
            status: 'valid',
            code: null,
            source: 'byok',
            canRevalidate: true,
            canDelete: true,
          },
        },
      },
      byokActiveProfileId: 'account-a',
    });
    const selection = migrated.capabilitySelectionByDomain.stt;
    const binding = Object.values(migrated.capabilityBindingsById).find(
      candidate => candidate.domain === 'stt' && candidate.providerId === 'tencent-asr'
    );

    expect(binding).toMatchObject({
      providerId: 'tencent-asr',
      serviceId: 'tencent-sentence',
      source: 'byok',
      secretsProfileId: 'account-a',
      validation: 'invalid',
      validationReason: 'frozen_credential_reference_missing',
    });
    expect(selection).toBeUndefined();
    expect(binding?.credentialId).toBeUndefined();
  });

  it('sets dontShowOnStartup true for existing users with overlayOpacity', () => {
    const migrated = migrateSettingsSnapshot({
      overlayOpacity: 80,
      language: 'zh-CN',
    });
    expect(migrated.dontShowOnStartup).toBe(true);
  });

  it('keeps dontShowOnStartup false for empty snapshots', () => {
    const migrated = migrateSettingsSnapshot({});
    expect(migrated.dontShowOnStartup).toBe(false);
  });
});

describe('TTS additive settings', () => {
  it('starts with an empty TTS domain without changing existing selections', () => {
    expect(DEFAULT_SETTINGS.availableProvidersByDomain.tts).toEqual([]);
    expect(DEFAULT_SETTINGS.providerSourceByDomain.tts).toEqual({});
    expect(DEFAULT_SETTINGS.capabilitySelectionByDomain.tts).toBeUndefined();
  });
});

describe('TTS selection persistence', () => {
  it('restores Local separately from BYOK and preserves its model catalog', () => {
    const binding = createCapabilityBinding({ domain: 'tts', providerId: 'local-kokoro', serviceId: 'kokoro', source: 'local', modelId: 'kokoro-v1.1-zh-fp32', validation: 'valid' });
    const snapshot = migrateSettingsSnapshot({ capabilityBindingsById: { [binding.bindingId]: binding }, capabilitySelectionByDomain: { tts: { domain: 'tts', bindingId: binding.bindingId } }, providerSourceByDomain: { ...DEFAULT_SETTINGS.providerSourceByDomain, tts: { 'local-kokoro': 'local' } } });
    expect(snapshot.providerSourceByDomain.tts['local-kokoro']).toBe('local');
    expect(snapshot.capabilitySelectionByDomain.tts?.bindingId).toBe(binding.bindingId);
  });
});


describe('TTS model preference migration', () => {
  it('重启保留 TTS 模型偏好与非敏感验证时间，不恢复账户 Server 授权', () => {
    const migrated = migrateSettingsSnapshot({
      selectedModelByDomain: { ...DEFAULT_SETTINGS.selectedModelByDomain, tts: { aliyun: 'qwen3-tts-flash' } },
      lastValidatedAtByDomain: { ...DEFAULT_SETTINGS.lastValidatedAtByDomain, tts: { aliyun: 123 } },
      availableProvidersByDomain: { ...DEFAULT_SETTINGS.availableProvidersByDomain, tts: ['aliyun', 'local-kokoro', 'invalid'] },
      serverManagedProvidersByDomain: { ...DEFAULT_SETTINGS.serverManagedProvidersByDomain, tts: ['aliyun'] },
    });
    expect(migrated.selectedModelByDomain.tts).toEqual({ aliyun: 'qwen3-tts-flash' });
    expect(migrated.lastValidatedAtByDomain.tts).toEqual({ aliyun: 123 });
    expect(migrated.availableProvidersByDomain.tts).toEqual(['aliyun', 'local-kokoro']);
    expect(migrated.serverManagedProvidersByDomain.tts).toEqual([]);
  });
});


describe('TTS voice preference persistence', () => {
  it('旧快照默认使用空音色偏好，并仅恢复已知服务有效音色', () => {
    expect(migrateSettingsSnapshot({}).ttsVoiceByService).toEqual({});
    const key = JSON.stringify(['aliyun', 'qwen-tts']);
    const migrated = migrateSettingsSnapshot({ ttsVoiceByService: {
      [key]: 'Ethan', unknown: 'secret',
      [JSON.stringify(['local-kokoro', 'kokoro-v1_1'])]: 'invalid',
    } });
    expect(migrated.ttsVoiceByService).toEqual({ [key]: 'Ethan' });
  });
});
