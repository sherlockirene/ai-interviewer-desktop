import { describe, expect, it, vi } from 'vitest';

import { createAuthenticatedSelectionBindings } from
  '../settingsCore.selectionPersistence';

describe('createAuthenticatedSelectionBindings', () => {
  it('persists ai remembered selection for active provider only', async () => {
    const setDomainLastAuthenticatedSelectionForUser = vi.fn();
    const bindings = createAuthenticatedSelectionBindings({
      getSessionSnapshot: async () => ({
        status: 'authenticated',
        userId: 'user_1',
      }),
      getSettings: () => ({
        capabilityBindingsById: {
          'ai:ollama:llm:byok:default:llama3.1': {
            bindingId: 'ai:ollama:llm:byok:default:llama3.1',
            domain: 'ai',
            providerId: 'ollama',
            serviceId: 'llm',
            source: 'byok',
            secretsProfileId: 'default',
            // 中文：AI BYOK 正式绑定必须引用已选中的安全凭据 ID。
            credentialId: 'ollama-key-1',
            modelId: 'llama3.1',
            validation: 'valid',
          },
        },
        capabilitySelectionByDomain: {
          ai: {
            domain: 'ai',
            bindingId: 'ai:ollama:llm:byok:default:llama3.1',
            modelId: 'llama3.1',
          },
        },
      }),
      setDomainLastAuthenticatedSelectionForUser,
    });

    await bindings.persistAiSelection('ollama');

    expect(setDomainLastAuthenticatedSelectionForUser).toHaveBeenCalledWith(
      'user_1',
      'ai',
      {
        provider: 'ollama',
        source: 'byok',
        model: 'llama3.1',
      }
    );
  });

  it('does not persist embedding selection when provider is not active', async () => {
    const setDomainLastAuthenticatedSelectionForUser = vi.fn();
    const bindings = createAuthenticatedSelectionBindings({
      getSessionSnapshot: async () => ({
        status: 'authenticated',
        userId: 'user_1',
      }),
      getSettings: () => ({
        capabilityBindingsById: {},
        capabilitySelectionByDomain: {},
      }),
      setDomainLastAuthenticatedSelectionForUser,
    });

    await bindings.persistEmbeddingSelection('openai');

    expect(setDomainLastAuthenticatedSelectionForUser).not.toHaveBeenCalled();
  });

  it('persists embedding selection from the complete binding instead of legacy fields', async () => {
    const setDomainLastAuthenticatedSelectionForUser = vi.fn();
    const bindings = createAuthenticatedSelectionBindings({
      getSessionSnapshot: async () => ({
        status: 'authenticated',
        userId: 'user_1',
      }),
      getSettings: () => ({
        selectedProviderByDomain: {
          ai: null,
          // 中文：旧 Provider 投影故意指向其他能力，不能覆盖正式 Selection。
          embedding: 'ollama',
          stt: null,
        },
        providerSourceByDomain: {
          ai: {},
          embedding: {
            ollama: 'byok',
          },
          stt: {},
        },
        selectedModelByDomain: {
          ai: {},
          embedding: {
            ollama: 'embeddinggemma',
          },
        },
        providerConfigs: {},
        capabilityBindingsById: {
          'embedding:aliyun:embedding:server::text-embedding-v4': {
            bindingId:
              'embedding:aliyun:embedding:server::text-embedding-v4',
            domain: 'embedding',
            providerId: 'aliyun',
            serviceId: 'embedding',
            source: 'server',
            modelId: 'text-embedding-v4',
            validation: 'valid',
          },
        },
        capabilitySelectionByDomain: {
          embedding: {
            domain: 'embedding',
            bindingId:
              'embedding:aliyun:embedding:server::text-embedding-v4',
            modelId: 'text-embedding-v4',
          },
        },
      }),
      setDomainLastAuthenticatedSelectionForUser,
    });

    await bindings.persistEmbeddingSelection('aliyun');

    expect(setDomainLastAuthenticatedSelectionForUser).toHaveBeenCalledWith(
      'user_1',
      'embedding',
      {
        provider: 'aliyun',
        source: 'server',
        model: 'text-embedding-v4',
      }
    );
  });

  it('persists STT selection from the complete binding instead of old provider/source fields', async () => {
    const setDomainLastAuthenticatedSelectionForUser = vi.fn();
    const bindings = createAuthenticatedSelectionBindings({
      getSessionSnapshot: async () => ({
        status: 'authenticated',
        userId: 'user_1',
      }),
      getSettings: () => ({
        selectedProviderByDomain: {
          ai: null,
          embedding: null,
          // 中文：旧 Provider 字段故意与正式选择不一致，不能影响记忆结果。
          stt: 'macos',
        },
        providerSourceByDomain: {
          ai: {},
          embedding: {},
          stt: {
            'tencent-asr': 'server',
          },
        },
        selectedModelByDomain: {
          ai: {},
          embedding: {},
        },
        providerConfigs: {},
        capabilityBindingsById: {
          'stt:tencent-asr:tencent-realtime:server:': {
            bindingId: 'stt:tencent-asr:tencent-realtime:server:',
            domain: 'stt',
            providerId: 'tencent-asr',
            serviceId: 'tencent-realtime',
            source: 'server',
            validation: 'valid',
          },
        },
        capabilitySelectionByDomain: {
          stt: {
            domain: 'stt',
            bindingId: 'stt:tencent-asr:tencent-realtime:server:',
          },
        },
      }),
      setDomainLastAuthenticatedSelectionForUser,
    });

    await bindings.persistSttSelection();

    expect(setDomainLastAuthenticatedSelectionForUser).toHaveBeenCalledWith(
      'user_1',
      'stt',
      {
        provider: 'tencent-asr',
        source: 'server',
        model: null,
      }
    );
  });
});
