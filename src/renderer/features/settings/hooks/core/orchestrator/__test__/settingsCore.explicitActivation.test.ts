import { describe, expect, it } from 'vitest';

import { resolveExplicitActivationSelection } from '../settingsCore.explicitActivation';

describe('resolveExplicitActivationSelection', () => {
  it('does not reclassify models already supplied from the AI domain catalog', () => {
    const result = resolveExplicitActivationSelection({
      providerId: 'ollama',
      availableModels: ['embed-capable-chat', 'mini-chat'],
      currentAiModel: '',
    });

    expect(result.aiModel).toBe('embed-capable-chat');
  });

  it('picks the AI model for ollama from the dynamic catalog only', () => {
    const result = resolveExplicitActivationSelection({
      providerId: 'ollama',
      availableModels: ['llama3.1', 'qwen2.5', 'embeddinggemma'],
      currentAiModel: '',
    });

    expect(result).toEqual({
      aiModel: 'llama3.1',
    });
  });

  it('picks the AI model for openai-compatible provider catalogs only', () => {
    const result = resolveExplicitActivationSelection({
      providerId: 'aliyun',
      availableModels: ['qwen-plus', 'text-embedding-v4'],
      currentAiModel: '',
    });

    expect(result).toEqual({
      aiModel: 'qwen-plus',
    });
  });

  it('preserves the current AI model when it remains in the catalog', () => {
    const result = resolveExplicitActivationSelection({
      providerId: 'ollama',
      availableModels: ['llama3.1', 'embeddinggemma'],
      currentAiModel: 'llama3.1',
    });

    expect(result).toEqual({
      aiModel: 'llama3.1',
    });
  });
});
