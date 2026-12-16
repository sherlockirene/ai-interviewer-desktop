import { describe, expect, it } from 'vitest';
import { buildSettingScreenDerived } from '../useSettingScreenStateDerived';

describe('buildSettingScreenDerived', () => {
  it('uses provider-scoped embedding model to resolve embedding readiness', () => {
    const derived = buildSettingScreenDerived({
      providerConfigs: {
        openai: {
          availableModels: [],
          model: '',
        },
        ollama: {
          availableModels: ['embeddinggemma'],
          model: '',
        },
        aliyun: {
          availableModels: [],
          model: '',
        },
      },
      embeddingProviderConfigs: {
        openai: { availableModels: [], model: '' },
        ollama: {
          availableModels: ['embeddinggemma'],
          model: 'embeddinggemma',
        },
        aliyun: { availableModels: [], model: '' },
      },
      embeddingSelectedModelsByProvider: {
        openai: '',
        ollama: 'embeddinggemma',
        aliyun: '',
      },
      embeddingProvider: 'ollama',
      embeddingAvailableProviders: ['ollama'],
    });

    expect(derived.embeddingSelectedModels.ollama).toBe('embeddinggemma');
    expect(derived.isEmbeddingReady).toBe(true);
  });
});
