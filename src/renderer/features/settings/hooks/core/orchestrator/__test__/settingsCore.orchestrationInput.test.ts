import { describe, expect, it, vi } from 'vitest';
import { createCapabilityCredentialKey } from 'shared/capabilities/modelCatalog';

import { buildSettingScreenDerived } from '../useSettingScreenStateDerived';
import { buildCoreOrchestrationInput } from '../settingsCore.orchestrationInput';

const createOrchestrationInput = (
  /** 中文：用于构造活动正式路由的模型。 */
  activeAiModel = 'qwen-max',
  deepseek = false
) => {
  const profileId = 'default';
  const openAiKey = 'openai-key';
  const ollamaKey = 'ollama-key';
  const aliyunKey = 'aliyun-key';
  const catalogsByCredential = {
    openai: createCapabilityCredentialKey({
      secretsProfileId: profileId,
      credentialId: openAiKey,
    }),
    ollama: createCapabilityCredentialKey({
      secretsProfileId: profileId,
      credentialId: ollamaKey,
    }),
    aliyun: createCapabilityCredentialKey({
      secretsProfileId: profileId,
      credentialId: aliyunKey,
    }),
  };
  return buildCoreOrchestrationInput({
      providerValidation: {
        validateOllamaModel: vi.fn(),
        providerState: {
          validation: {},
          validatedModels: {},
          lastValidatedAt: {},
          availableProviders: [],
        },
      },
      capabilityModelCatalogs: {
        ai: {
          openai: {
            byok: { [catalogsByCredential.openai]: ['gpt-4.1-mini'] },
            server: ['gpt-4.1'],
          },
          ollama: {
            byok: { [catalogsByCredential.ollama]: ['llama3.1'] },
          },
          aliyun: {
            byok: { [catalogsByCredential.aliyun]: ['qwen-plus'] },
            server: ['qwen-max'],
          },
          deepseek: { byok: { [createCapabilityCredentialKey({ secretsProfileId: profileId, credentialId: 'deepseek-key' })]: ['deepseek-flash', 'deepseek-v4-pro'] } },
        },
        embedding: {
          openai: {
            byok: { [catalogsByCredential.openai]: ['text-embedding-3-large'] },
            server: ['text-embedding-3-small'],
          },
          ollama: {
            byok: { [catalogsByCredential.ollama]: ['embeddinggemma'] },
          },
        },
      },
      providerSourceByDomain: {
        ai: { openai: 'byok', ollama: 'byok', aliyun: 'byok', deepseek: 'byok' },
        embedding: { openai: 'byok', ollama: 'byok' },
      },
      activeAiProvider: deepseek ? 'deepseek' : 'aliyun',
      activeAiSource: deepseek ? 'byok' : 'server',
      activeAiCredential: deepseek ? { secretsProfileId: profileId, credentialId: 'deepseek-key' } : undefined,
      aiCredentialByProvider: {
        openai: { secretsProfileId: profileId, credentialId: openAiKey },
        ollama: { secretsProfileId: profileId, credentialId: ollamaKey },
        aliyun: { secretsProfileId: profileId, credentialId: aliyunKey },
        deepseek: { secretsProfileId: profileId, credentialId: 'deepseek-key' },
      },
      activeAiModel,
      activeEmbeddingProvider: 'openai',
      activeEmbeddingSource: 'byok',
      activeEmbeddingCredential: {
        secretsProfileId: profileId,
        credentialId: openAiKey,
      },
      embeddingCredentialByProvider: {
        openai: { secretsProfileId: profileId, credentialId: openAiKey },
        ollama: { secretsProfileId: profileId, credentialId: ollamaKey },
      },
      providerConfigs: {
        volcengine: { model: 'doubao-1.5', baseUrl: '' },
        aliyun: { model: 'qwen-plus', baseUrl: '' },
        deepseek: { model: 'deepseek-v4-pro', baseUrl: '' },
      },
      currentModels: {
        openai: 'gpt-4.1-mini',
        claude: 'claude-3-5-sonnet',
        ollama: 'llama3.1',
      },
      selectedModelByDomain: {
        embedding: {
          openai: 'text-embedding-3-large',
          ollama: 'embeddinggemma',
        },
      },
      availableProvidersByDomain: {
        embedding: ['openai', 'ollama', 'tencent-asr'],
      },
      knowledgeBases: [{ searchEnabled: true }],
      setProviderRuntimeConfigField: vi.fn(),
      setEmbeddingCapabilityRoute: vi.fn(() => true),
      setEmbeddingModel: vi.fn(),
      stableSetDomainSelectedModel: vi.fn(),
      stableSetEmbeddingModelErrorCode: vi.fn(),
      setOverlayOpacity: vi.fn(),
      toggleAlwaysOnTop: vi.fn(),
      alwaysOnTop: false,
      longTermMemoryEnabled: true,
      toggleLongTermMemory: vi.fn(),
      setLongTermMemoryEnabled: vi.fn(),
      addKnowledgeBase: vi.fn(),
      updateKnowledgeBase: vi.fn(),
      removeKnowledgeBase: vi.fn(),
      setKnowledgeBaseSearchEnabled: vi.fn(),
      setOllamaModelErrorCode: vi.fn(),
      persistAiSelection: vi.fn(),
      persistEmbeddingSelection: vi.fn(),
    });
};

describe('buildCoreOrchestrationInput', () => {
  it('DeepSeek 当前模型和可选模型取自正式绑定及其凭据目录', () => {
    const input = createOrchestrationInput('deepseek-v4-pro', true);
    const derived = buildSettingScreenDerived(input.derivedInput);
    expect(derived.aiSelectedModels.deepseek).toBe('deepseek-v4-pro');
    expect(derived.aiModelOptions.deepseek).toEqual(['deepseek-flash', 'deepseek-v4-pro']);
  });
  it('DeepSeek 非当前服务商时仍保留其模型偏好和凭据目录', () => {
    const derived = buildSettingScreenDerived(createOrchestrationInput().derivedInput);
    expect(derived.aiSelectedModels.deepseek).toBe('deepseek-v4-pro');
    expect(derived.aiModelOptions.deepseek).toEqual(['deepseek-flash', 'deepseek-v4-pro']);
  });
  it('resolves AI and Embedding models from their independently selected sources', () => {
    const input = createOrchestrationInput();

    expect(input.derivedInput.providerConfigs.openai).toEqual({
      availableModels: ['gpt-4.1-mini'],
      model: 'gpt-4.1-mini',
    });
    expect(input.derivedInput.providerConfigs.aliyun).toEqual({
      availableModels: ['qwen-max'],
      model: 'qwen-max',
    });
    expect(input.derivedInput.embeddingProviderConfigs.openai).toEqual({
      availableModels: ['text-embedding-3-large'],
      model: 'text-embedding-3-large',
    });
    expect(input.derivedInput.embeddingProviderConfigs.ollama).toEqual({
      availableModels: ['embeddinggemma'],
      model: 'embeddinggemma',
    });
    expect(input.derivedInput.embeddingAvailableProviders).toEqual([
      'openai',
      'ollama',
    ]);
    expect(
      input.handlersInput.validateModelByProvider.ollama
    ).toBeDefined();
  });

  it('does not expose an active route model absent from its source catalog', () => {
    const input = createOrchestrationInput('qwen-plus');
    const derived = buildSettingScreenDerived(input.derivedInput);

    expect(input.derivedInput.providerConfigs.aliyun).toEqual({
      availableModels: ['qwen-max'],
      model: '',
    });
    expect(derived.aiModelOptions.aliyun).toEqual(['qwen-max']);
    expect(derived.aiSelectedModels.aliyun).toBe('');
    expect(derived.aiSelectedModels.openai).toBe('gpt-4.1-mini');
  });
});
