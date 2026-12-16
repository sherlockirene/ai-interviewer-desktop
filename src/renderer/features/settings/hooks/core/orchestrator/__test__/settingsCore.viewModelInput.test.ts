import { describe, expect, it, vi } from 'vitest';
import { createCapabilityCredentialKey } from 'shared/capabilities/modelCatalog';

import { buildCoreViewModelInput } from '../settingsCore.viewModelInput';
import type { BuildCoreViewModelInputArgs } from '../settingsCore.viewModelInput.types';

it('将独立的自动提问等待时间及保存动作交给设置页', () => {
  const input = createBaseInput();
  const save = vi.fn();
  input.values.autoQuestionSilenceMs = 1500;
  input.callbacks.onAutoQuestionSilenceMsChange = save;
  const result = buildCoreViewModelInput(input);
  expect(result.autoQuestionSilenceMs).toBe(1500);
  result.onAutoQuestionSilenceMsChange?.(1800);
  expect(save).toHaveBeenCalledWith(1800);
});

it('将外观偏好和保存回调传递给正式设置视图', () => {
  const input = createBaseInput();
  const onThemePreferencesChange = vi.fn();
  input.values.themePreferences = { mode: 'system', accent: 'blue' };
  input.callbacks.onThemePreferencesChange = onThemePreferencesChange;
  const result = buildCoreViewModelInput(input);
  expect(result.themePreferences).toEqual(input.values.themePreferences);
  result.onThemePreferencesChange?.({ mode: 'light', accent: 'mint' });
  expect(onThemePreferencesChange).toHaveBeenCalledWith({ mode: 'light', accent: 'mint' });
});

it('将系统字体偏好和保存动作传递到通用与外观设置', () => {
  const input = createBaseInput();
  const onUiFontFamilyChange = vi.fn();
  input.values.uiFontFamily = 'Georgia';
  input.callbacks.onUiFontFamilyChange = onUiFontFamilyChange;

  const result = buildCoreViewModelInput(input);

  expect(result.uiFontFamily).toBe('Georgia');
  result.onUiFontFamilyChange?.(null);
  expect(onUiFontFamilyChange).toHaveBeenCalledWith(null);
});

it('将字号偏好和保存动作传递到通用与外观设置', () => {
  const input = createBaseInput();
  const onUiFontScaleChange = vi.fn();
  input.values.uiFontScale = 110;
  input.callbacks.onUiFontScaleChange = onUiFontScaleChange;

  const result = buildCoreViewModelInput(input);

  expect(result.uiFontScale).toBe(110);
  result.onUiFontScaleChange?.(90);
  expect(onUiFontScaleChange).toHaveBeenCalledWith(90);
});

it('将安全凭据读取故障显示为凭据存储不可用', () => {
  const input = createBaseInput();
  input.capabilityBindings.byokKeysSummary.credentialSnapshotError =
    'credential_storage_unavailable';

  expect(buildCoreViewModelInput(input).byokProfileError).toBe(
    'credential_storage_unavailable'
  );
});

const createBaseInput = (
  overrides: Partial<BuildCoreViewModelInputArgs> = {}
): BuildCoreViewModelInputArgs => ({
  activeAiProvider: null,
  activeAiSource: null,
  activeEmbeddingSource: null,
  providerValidation: {
    providerState: {
      lastValidatedAt: {},
      availableProviders: [],
    },
  },
  sttValidation: {
    sttValidationState: { lastValidatedAt: {} },
    macosAuthStatus: 'unknown',
    macosAuthErrorCode: null,
    handleSttRemove: () => undefined,
    refreshMacosAuthStatus: async () => undefined,
    requestMacosAuthorization: async () => undefined,
  },
  capabilityBindings: {
    aiProviderOrigins: {},
    aiProviderSourceCapabilities: {},
    handleAvailableProviderRemove: () => undefined,
    byokKeysSummary: {
      credentialSnapshotError: null,
      summaries: {},
      selectedKeyIdByAiProvider: {},
      selectedKeyIdByEmbeddingProvider: {},
      setSelectedKeyId: vi.fn(),
      copySelectedKey: vi.fn(),
      deleteSelectedKey: vi.fn(),
    },
    byokAddBindings: {
      onByokAddProviderChange: vi.fn(),
      onByokAddLabelChange: vi.fn(),
    },
    byokAddFieldValues: {},
    setByokAddFieldValue: vi.fn(),
    byokProfileSwitcher: {
      profiles: [],
      activeProfileId: 'default',
      errorMessage: null,
    },
    byokProfileBindings: {
      onByokActiveProfileChange: vi.fn(),
      onByokProfileCreate: vi.fn(),
      onByokProfileRename: vi.fn(),
      onByokProfileDelete: vi.fn(),
    },
    embeddingProviderOrigins: {},
    embeddingProviderSourceCapabilities: {},
    embeddingSourceBindings: {
      onEmbeddingProviderSourceChange: vi.fn(),
    },
    providerHealth: { ai: {}, embedding: {}, stt: {} },
  },
  derived: {
    aiModelOptions: {},
    aiSelectedModels: {},
    embeddingAvailableProviders: [],
    embeddingModelOptions: {},
    embeddingSelectedModels: {},
  },
  handlers: {
    handleAiModelSelect: vi.fn(),
    handleEmbeddingProviderSelect: vi.fn(),
    handleEmbeddingModelSelect: vi.fn(),
    handleOverlayOpacityChange: vi.fn(),
    handleToggleAlwaysOnTop: vi.fn(),
    handleToggleLongTermMemory: vi.fn(),
    handleToggleKnowledgeBaseSearch: vi.fn(),
    handleRemoveKnowledgeBase: vi.fn(),
    handleUpdateKnowledgeBaseName: vi.fn(),
    handleImportKnowledgeBaseFiles: vi.fn(),
  },
  values: {
    sttAvailableProviders: ['macos'],
    activeOcrProvider: 'local-tesseract',
    sttAutoCommitSilenceMs: 2000,
    sttAutoCommitMinChars: 4,
    sttSentenceWindowSec: 60,
    sttSentenceTrimLeadingSilence: true,
    sttSentenceMinSpeechMs: 300,
    sttVadEngine: 'energy',
    sttVadCompactEnabled: true,
    sttTuningConfig: {} as never,
    sttTuningPresetSelection: 'balanced',
    sttTuningCustomSnapshot: {} as never,
    questionFormatStrategy: 'default',
    overlayOpacity: 1,
    alwaysOnTop: false,
    hotkeyHint: 'Cmd+Shift+A',
    language: 'en',
    longTermMemoryEnabled: false,
    autoSendEnabled: false,
    shortTermMemoryEnabled: false,
    shortTermMemoryCount: 3,
    longTermMemoryTopK: 3,
    aiRequestTimeoutMs: 30000,
    systemPrompt: '',
    aiAvailableProviders: [],
    aiProviderErrors: {},
    embeddingModelErrorCodes: {},
    activeEmbeddingProvider: null,
    knowledgeBases: [],
  },
  callbacks: {
    onAiProviderChange: vi.fn(),
    onAiProviderSourceChange: vi.fn(),
    onToggleAutoSend: vi.fn(),
    onQuestionFormatStrategyChange: vi.fn(),
    onSttAutoCommitSilenceMsChange: vi.fn(),
    onSttAutoCommitMinCharsChange: vi.fn(),
    onSttSentenceWindowSecChange: vi.fn(),
    onSttSentenceTrimLeadingSilenceChange: vi.fn(),
    onSttSentenceMinSpeechMsChange: vi.fn(),
    onSttVadEngineChange: vi.fn(),
    onSttVadCompactEnabledChange: vi.fn(),
    onSttTuningConfigChange: vi.fn(),
    onSttTuningPresetSelectionChange: vi.fn(),
    onSttTuningCustomSnapshotChange: vi.fn(),
    onResetSttTuningConfig: vi.fn(),
    onAiRequestTimeoutMsChange: vi.fn(),
    onToggleShortTermMemory: vi.fn(),
    onShortTermMemoryCountChange: vi.fn(),
    onLongTermMemoryTopKChange: vi.fn(),
    onSystemPromptChange: vi.fn(),
    onLanguagePreferenceChange: vi.fn(),
  },
  ...overrides,
});

describe('buildCoreViewModelInput', () => {
  it('forwards exact credential removal without selecting a provider or key', () => {
    const input = createBaseInput();
    const deleteCredential = vi.fn();
    input.capabilityBindings.byokKeysSummary.deleteCredential = deleteCredential;
    expect(buildCoreViewModelInput(input).onByokCredentialDelete).toBe(deleteCredential);
  });
  it('passes the settings draft setter directly to the BYOK field form', () => {
    const input = createBaseInput();
    const setByokAddFieldValue = vi.fn();
    input.capabilityBindings.setByokAddFieldValue = setByokAddFieldValue;

    const result = buildCoreViewModelInput(input);

    expect(result.onByokAddFieldValueChange).toBe(setByokAddFieldValue);
  });

  it('正式 AI 来源覆盖过期镜像，并将当前凭据 ID 交给来源切换动作', () => {
    const base = createBaseInput();
    const onAiProviderSourceChange = vi.fn();
    const input = createBaseInput({
      activeAiProvider: 'aliyun',
      capabilityBindings: {
        ...base.capabilityBindings,
        aiProviderOrigins: { aliyun: 'byok' },
        embeddingProviderOrigins: { openai: 'server' },
        byokKeysSummary: {
          ...base.capabilityBindings.byokKeysSummary,
          selectedKeyIdByAiProvider: { aliyun: 'aliyun-key-a' },
        },
      },
      callbacks: {
        ...base.callbacks,
        onAiProviderSourceChange,
      },
    });
    input.values.activeEmbeddingProvider = 'openai';
    Object.assign(input, {
      activeAiSource: 'server',
      activeEmbeddingSource: 'byok',
    });

    const result = buildCoreViewModelInput(input);
    result.onAiProviderSourceChange?.('aliyun', 'byok');

    expect(result.aiProviderOrigins?.aliyun).toBe('server');
    expect(result.embeddingProviderOrigins?.openai).toBe('byok');
    expect(result.activeOcrProvider).toBe('local-tesseract');
    expect(onAiProviderSourceChange).toHaveBeenCalledWith(
      'aliyun',
      'byok',
      'aliyun-key-a'
    );

    result.onAiProviderSourceChange?.('aliyun', 'server');
    expect(onAiProviderSourceChange).toHaveBeenLastCalledWith(
      'aliyun',
      'server'
    );
  });

  it('设置卡片只展示与当前来源一致的 AI 和 Embedding 健康状态', () => {
    const base = createBaseInput();
    const input = createBaseInput({
      activeAiProvider: 'aliyun',
      activeAiSource: 'server',
      activeEmbeddingSource: 'byok',
      capabilityBindings: {
        ...base.capabilityBindings,
        aiProviderOrigins: { aliyun: 'byok', openai: 'server' },
        embeddingProviderOrigins: { aliyun: 'byok', openai: 'byok' },
        providerHealth: {
          ai: {
            aliyun: {
              status: 'invalid',
              code: 'validation_required',
              source: 'byok',
              canRevalidate: true,
              canDelete: true,
            },
            openai: {
              status: 'invalid',
              code: 'model_unavailable',
              source: 'server',
              canRevalidate: false,
              canDelete: false,
            },
          },
          embedding: {
            aliyun: {
              status: 'invalid',
              code: 'model_unavailable',
              source: 'server',
              canRevalidate: false,
              canDelete: false,
            },
            openai: {
              status: 'invalid',
              code: 'validation_required',
              source: 'byok',
              canRevalidate: true,
              canDelete: true,
            },
          },
          stt: {},
        },
      },
    });
    input.values.activeEmbeddingProvider = 'openai';

    const result = buildCoreViewModelInput(input);

    expect(result.aiProviderHealth).not.toHaveProperty('aliyun');
    expect(result.aiProviderHealth?.openai).toMatchObject({
      status: 'invalid',
      source: 'server',
    });
    expect(result.embeddingProviderHealth).not.toHaveProperty('aliyun');
    expect(result.embeddingProviderHealth?.openai).toMatchObject({
      status: 'invalid',
      source: 'byok',
    });
  });

  it('将 AI 凭据下拉选择同步到正式能力 Binding', () => {
    const setSelectedKeyId = vi.fn();
    const bindSelectedCredential = vi.fn();
    const base = createBaseInput();
    const result = buildCoreViewModelInput(
      createBaseInput({
        capabilityBindings: {
          ...base.capabilityBindings,
          bindSelectedCredential,
          byokKeysSummary: {
            ...base.capabilityBindings.byokKeysSummary,
            setSelectedKeyId,
          },
        },
      })
    );

    result.onAiByokKeySelect?.('openai', 'openai-key-2');

    expect(setSelectedKeyId).toHaveBeenCalledWith(
      'openai',
      'openai-key-2',
      'ai'
    );
    expect(bindSelectedCredential).toHaveBeenCalledWith(
      'ai',
      'openai',
      'openai-key-2'
    );
  });

  it('uses the frozen AI selection for the selected-card state instead of last validated provider', () => {
    const result = buildCoreViewModelInput(
      createBaseInput({
        activeAiProvider: 'aliyun',
        providerValidation: {
          providerState: {
            lastValidatedAt: {},
            availableProviders: ['openai', 'aliyun'],
          },
        },
      })
    );

    expect(result.activeAiProvider).toBe('aliyun');
  });
});

describe('buildCoreViewModelInput', () => {
  it('maps capability bindings and handlers into SettingsPageProps shape', () => {
    const onSttServiceChange = vi.fn();
    const result = buildCoreViewModelInput(
      createBaseInput({
        values: {
          ...createBaseInput().values,
        },
        callbacks: {
          ...createBaseInput().callbacks,
          onSttServiceChange,
        },
        capabilityBindings: {
          ...createBaseInput().capabilityBindings,
        },
      })
    );

    expect(result.onSttServiceChange).toBe(onSttServiceChange);
    expect(result.byokAddFieldValues).toEqual({});
    expect(result).not.toHaveProperty('sttAudioSource');
    expect(result).not.toHaveProperty('sttScreenPermissionStatus');
    expect(result).not.toHaveProperty('sttScreenPermissionSupported');
    expect(result).not.toHaveProperty('onRequestSttSystemAudioPermission');
  });

  it('将模型能力传入受控设置页视图模型', () => {
    const aiDefaultReasoning = { mode: 'disabled' as const };
    const aiModelCapabilitiesBySource = {
      ollama: {
        byok: {
          [createCapabilityCredentialKey({
            secretsProfileId: 'default',
            credentialId: 'test-key',
          })]: {
            'qwen3:8b': {
              inputModalities: ['text'] as Array<'text' | 'image'>,
              contextWindowTokens: 8192,
              runtimeContextWindowConfigurable: true,
            },
          },
        },
      },
    };
    const result = buildCoreViewModelInput(
      createBaseInput({
        values: {
          ...createBaseInput().values,
          aiModelCapabilitiesBySource,
          aiDefaultReasoning,
        },
      })
    );

    expect(result.aiModelCapabilitiesBySource).toBe(aiModelCapabilitiesBySource);
    expect(result.aiDefaultReasoning).toBe(aiDefaultReasoning);
  });

  describe('incompatibleKnowledgeBases', () => {
    const makeKb = (
      overrides: Record<string, unknown>
    ) => ({
      id: 'kb-1',
      name: 'Test KB',
      source: 'interview' as const,
      searchEnabled: true,
      createdAt: 1,
      updatedAt: 1,
      ...overrides,
    });

    it('excludes the default interview KB from incompatible list', () => {
      const result = buildCoreViewModelInput(
        createBaseInput({
          values: {
            ...createBaseInput().values,
            activeEmbeddingProvider: 'openai',
            knowledgeBases: [
              makeKb({ id: 'interview', name: 'Interview KB', embeddingProviderId: 'ollama', embeddingModel: 'nomic-embed-text' }),
            ],
          },
          derived: {
            ...createBaseInput().derived,
            embeddingSelectedModels: { openai: 'text-embedding-3-small' },
          },
        })
      );

      expect(result.incompatibleKnowledgeBases).toEqual([]);
    });

    it('includes legacy KBs (no embeddingProviderId) as incompatible', () => {
      const result = buildCoreViewModelInput(
        createBaseInput({
          values: {
            ...createBaseInput().values,
            activeEmbeddingProvider: 'openai',
            knowledgeBases: [
              makeKb({ id: 'kb-legacy', name: 'Legacy KB' }),
            ],
          },
          derived: {
            ...createBaseInput().derived,
            embeddingSelectedModels: { openai: 'text-embedding-3-small' },
          },
        })
      );

      expect(result.incompatibleKnowledgeBases).toHaveLength(1);
      expect(result.incompatibleKnowledgeBases![0]).toMatchObject({
        id: 'kb-legacy',
        name: 'Legacy KB',
        providerLabel: '(Legacy)',
        providerId: '',
      });
    });

    it('includes KBs with mismatched embeddingProviderId', () => {
      const result = buildCoreViewModelInput(
        createBaseInput({
          values: {
            ...createBaseInput().values,
            activeEmbeddingProvider: 'openai',
            knowledgeBases: [
              makeKb({ id: 'kb-ollama', name: 'Ollama KB', embeddingProviderId: 'ollama', embeddingModel: 'nomic-embed-text' }),
            ],
          },
          derived: {
            ...createBaseInput().derived,
            embeddingSelectedModels: { openai: 'text-embedding-3-small' },
          },
        })
      );

      expect(result.incompatibleKnowledgeBases).toHaveLength(1);
      expect(result.incompatibleKnowledgeBases![0].id).toBe('kb-ollama');
    });

    it('includes KBs with same provider but different model', () => {
      const result = buildCoreViewModelInput(
        createBaseInput({
          values: {
            ...createBaseInput().values,
            activeEmbeddingProvider: 'ollama',
            knowledgeBases: [
              makeKb({ id: 'kb-mxbai', name: 'Mxbai KB', embeddingProviderId: 'ollama', embeddingModel: 'mxbai-embed-large' }),
            ],
          },
          derived: {
            ...createBaseInput().derived,
            embeddingSelectedModels: { ollama: 'nomic-embed-text' },
          },
        })
      );

      expect(result.incompatibleKnowledgeBases).toHaveLength(1);
      expect(result.incompatibleKnowledgeBases![0].id).toBe('kb-mxbai');
    });

    it('excludes KBs with matching provider and model', () => {
      const result = buildCoreViewModelInput(
        createBaseInput({
          values: {
            ...createBaseInput().values,
            activeEmbeddingProvider: 'openai',
            knowledgeBases: [
              makeKb({ id: 'kb-openai', name: 'OpenAI KB', embeddingProviderId: 'openai', embeddingModel: 'text-embedding-3-small' }),
            ],
          },
          derived: {
            ...createBaseInput().derived,
            embeddingSelectedModels: { openai: 'text-embedding-3-small' },
          },
        })
      );

      expect(result.incompatibleKnowledgeBases).toEqual([]);
    });

    it('returns empty array when no knowledge bases exist', () => {
      const result = buildCoreViewModelInput(
        createBaseInput({
          values: {
            ...createBaseInput().values,
            activeEmbeddingProvider: 'openai',
            knowledgeBases: [],
          },
          derived: {
            ...createBaseInput().derived,
            embeddingSelectedModels: { openai: 'text-embedding-3-small' },
          },
        })
      );

      expect(result.incompatibleKnowledgeBases).toEqual([]);
    });
  });
});
