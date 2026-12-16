import { describe, expect, it } from 'vitest';

import {
  resolveProviderSelection,
  resolvePreferredCapabilitySelection,
  isValidAiProviderBySource,
  isValidEmbeddingProviderBySource,
  isValidSttProviderBySource,
} from '../domainSelectionResolver';

describe('resolvePreferredCapabilitySelection', () => {
  it('首选有效时保留首选，不读取回退候选', () => {
    expect(
      resolvePreferredCapabilitySelection({
        preferredProvider: 'preferred',
        preferredSource: 'byok',
        preferredValid: true,
        fallbackCandidates: [
          { provider: 'fallback', source: 'server' },
        ],
      })
    ).toEqual({ provider: 'preferred', source: 'byok' });
  });

  it('首选无效时按领域策略提供的顺序选择第一个候选', () => {
    expect(
      resolvePreferredCapabilitySelection({
        preferredProvider: 'preferred',
        preferredSource: 'server',
        preferredValid: false,
        fallbackCandidates: [
          null,
          { provider: 'byok-provider', source: 'byok' },
          { provider: 'local-provider', source: 'local' },
        ],
      })
    ).toEqual({ provider: 'byok-provider', source: 'byok' });
  });

  it('首选和回退候选都无效时返回空选择', () => {
    expect(
      resolvePreferredCapabilitySelection({
        preferredProvider: 'preferred',
        preferredSource: 'byok',
        preferredValid: false,
        fallbackCandidates: [null, null],
      })
    ).toBeNull();
  });
});

describe('domainSelectionResolver', () => {
  it('prefers valid byok provider on auth_lost and ignores server candidates', () => {
    const next = resolveProviderSelection({
      availableProviders: ['ollama', 'aliyun'],
      selectedProvider: 'aliyun',
      sourceByProvider: {
        ollama: 'byok',
        aliyun: 'server',
      },
      sourcePriority: ['byok'],
      isValid: (providerId, source) =>
        isValidAiProviderBySource({
          providerId,
          source,
          lastValidatedAtByProvider: {
            ollama: 1_700_000_000_000,
            aliyun: null,
          },
          selectedModelByProvider: {
            ollama: 'llama3.1',
            aliyun: 'qwen-plus',
          },
          runtimeModelByProvider: {
            ollama: 'llama3.1',
            aliyun: 'qwen-plus',
          },
          serverManagedProviders: ['aliyun'],
        }),
    });

    expect(next).toEqual({
      provider: 'ollama',
      source: 'byok',
    });
  });

  it('prefers valid server provider when byok is removed in authenticated mode', () => {
    const next = resolveProviderSelection({
      availableProviders: ['ollama', 'aliyun'],
      selectedProvider: 'ollama',
      sourceByProvider: {
        ollama: 'byok',
        aliyun: 'server',
      },
      sourcePriority: ['server', 'byok'],
      isValid: (providerId, source) =>
        isValidAiProviderBySource({
          providerId,
          source,
          lastValidatedAtByProvider: {
            ollama: null,
            aliyun: null,
          },
          selectedModelByProvider: {
            ollama: '',
            aliyun: 'qwen-plus',
          },
          runtimeModelByProvider: {
            ollama: '',
            aliyun: 'qwen-plus',
          },
          serverManagedProviders: ['aliyun'],
        }),
    });

    expect(next).toEqual({
      provider: 'aliyun',
      source: 'server',
    });
  });

  it('selects validated embedding byok provider with model on auth_lost', () => {
    const next = resolveProviderSelection({
      availableProviders: ['openai', 'ollama'],
      selectedProvider: 'openai',
      sourceByProvider: {
        openai: 'server',
        ollama: 'byok',
      },
      sourcePriority: ['byok'],
      isValid: (providerId, source) =>
        isValidEmbeddingProviderBySource({
          providerId,
          source,
          lastValidatedAtByProvider: {
            openai: null,
            ollama: 1_700_000_000_000,
          },
          selectedModelByProvider: {
            openai: '',
            ollama: 'nomic-embed-text',
          },
          serverManagedProviders: ['openai'],
        }),
    });

    expect(next).toEqual({
      provider: 'ollama',
      source: 'byok',
    });
  });

  it('returns null selection when stt has no valid byok candidate', () => {
    const next = resolveProviderSelection({
      availableProviders: ['tencent-asr'],
      selectedProvider: 'tencent-asr',
      sourceByProvider: {
        'tencent-asr': 'byok',
      },
      sourcePriority: ['byok'],
      isValid: (providerId, source) =>
        isValidSttProviderBySource({
          providerId,
          source,
          validByokProviders: [],
          serverManagedProviders: [],
        }),
    });

    expect(next).toEqual({
      provider: null,
      source: null,
    });
  });

  it('不会把 Server-only STT Provider 当作有效 BYOK 路由', () => {
    const next = resolveProviderSelection({
      availableProviders: ['aliyun-stt-mock'],
      selectedProvider: 'aliyun-stt-mock',
      sourceByProvider: {
        'aliyun-stt-mock': 'byok',
      },
      sourcePriority: ['byok'],
      isValid: (providerId, source) =>
        isValidSttProviderBySource({
          providerId,
          source,
          validByokProviders: [],
          serverManagedProviders: [],
        }),
    });

    expect(next).toEqual({
      provider: null,
      source: null,
    });
  });

  it('requires independent validation for every BYOK STT provider', () => {
    const isValid = isValidSttProviderBySource({
      providerId: 'openai',
      source: 'byok',
      validByokProviders: [],
      serverManagedProviders: [],
    });

    expect(isValid).toBe(false);
  });
});
