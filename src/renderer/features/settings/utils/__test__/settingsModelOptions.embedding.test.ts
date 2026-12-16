import { describe, expect, it } from 'vitest';

import {
  buildAiModelOptions,
  buildAiSelectedModels,
  buildEmbeddingSelectedModels,
  buildEmbeddingModelOptions,
} from '../settingsModelOptions';
import { classifyOpenAiModelCapability } from 'shared/providers/modelCatalogResolver';

describe('settingsModelOptions embedding', () => {
  it('provides default openai embedding model options', () => {
    const options = buildEmbeddingModelOptions({
      providerConfigs: {
        openai: {
          availableModels: undefined,
          model: '',
        },
        ollama: {
          availableModels: [],
          model: '',
        },
      },
    });

    expect(options.openai).toEqual([
      'text-embedding-3-small',
      'text-embedding-3-large',
    ]);
  });

  it('uses dynamic openai embedding list when available', () => {
    const options = buildEmbeddingModelOptions({
      providerConfigs: {
        openai: {
          availableModels: ['text-embedding-3-small', 'text-embedding-3-large'],
          model: '',
        },
        ollama: {
          availableModels: [],
          model: '',
        },
      },
    });

    expect(options.openai).toEqual([
      'text-embedding-3-small',
      'text-embedding-3-large',
    ]);
  });

  it('supports aliyun embedding options from provider catalog', () => {
    const options = buildEmbeddingModelOptions({
      providerConfigs: {
        openai: {
          availableModels: [],
          model: '',
        },
        ollama: {
          availableModels: [],
          model: '',
        },
        aliyun: {
          availableModels: ['text-embedding-v4'],
          model: 'text-embedding-v4',
        },
      },
    });

    expect(options.aliyun).toEqual(['text-embedding-v4']);
  });

  it('trusts domain-scoped catalogs instead of inferring embedding from model names', () => {
    const embeddingOptions = buildEmbeddingModelOptions({
      providerConfigs: {
        openai: { availableModels: [], model: '' },
        ollama: { availableModels: ['vector-encoder-v2'], model: '' },
      },
    });
    const aiOptions = buildAiModelOptions({
      providerConfigs: {
        openai: { model: '' },
        aliyun: { model: '' },
        claude: { model: '' },
        ollama: { availableModels: ['embed-capable-chat'], model: '' },
      },
    });

    expect(embeddingOptions.ollama).toEqual(['vector-encoder-v2']);
    expect(aiOptions.ollama).toContain('embed-capable-chat');
  });

  it('does not inject non-embedding selected model into embedding options', () => {
    const options = buildEmbeddingModelOptions({
      providerConfigs: {
        openai: {
          availableModels: [],
          model: '',
        },
        ollama: {
          availableModels: [],
          model: '',
        },
        aliyun: {
          availableModels: ['text-embedding-v4'],
          model: 'qwen-flash',
        },
      },
    });

    expect(options.aliyun).toEqual(['text-embedding-v4']);
  });

  it('does not use global embeddingModel as fallback for all providers', () => {
    const selected = buildEmbeddingSelectedModels({
      embeddingSelectedModelsByProvider: {},
    });

    expect(selected.openai).toBe('');
    expect(selected.ollama).toBe('');
    expect(selected.aliyun).toBe('');
  });
});

describe('settingsModelOptions ai', () => {
  it('uses dynamic openai model list when available', () => {
    const options = buildAiModelOptions({
      providerConfigs: {
        openai: {
          availableModels: [
            'gpt-4.1',
            'gpt-4.1-mini',
            'gpt-5',
          ],
          model: 'gpt-5',
        },
        aliyun: { model: '' },
        claude: { model: 'claude-3-5-sonnet-20240620' },
        ollama: { availableModels: [], model: '' },
      },
    });

    expect(options.openai).toEqual(['gpt-4.1', 'gpt-4.1-mini', 'gpt-5']);
  });

  it('keeps selected openai model as first option when not present in fetched list', () => {
    const options = buildAiModelOptions({
      providerConfigs: {
        openai: {
          availableModels: ['gpt-4.1', 'gpt-4.1-mini'],
          model: 'gpt-5-preview',
        },
        aliyun: { model: '' },
        claude: { model: 'claude-3-5-sonnet-20240620' },
        ollama: { availableModels: [], model: '' },
      },
    });

    expect(options.openai[0]).toBe('gpt-5-preview');
    expect(options.openai).toContain('gpt-4.1');
  });

  it('keeps compatible-mode unknown model ids as text options', () => {
    const options = buildAiModelOptions({
      providerConfigs: {
        openai: {
          availableModels: [
            'qwen-plus',
            'qwen-max',
          ],
          model: '',
        },
        aliyun: { model: '' },
        claude: { model: 'claude-3-5-sonnet-20240620' },
        ollama: { availableModels: [], model: '' },
      },
    });

    expect(options.openai).toEqual(['qwen-plus', 'qwen-max']);
  });

  it('volcengine uses its own default models', () => {
    const options = buildAiModelOptions({
      providerConfigs: {
        openai: { model: 'gpt-4o-mini' },
        aliyun: { model: 'qwen-flash' },
        claude: { model: 'claude-3-5-sonnet-20240620' },
        ollama: { model: 'llama3' },
        volcengine: { model: 'doubao-pro-32k' },
      },
    });

    expect(options.volcengine).toEqual(['doubao-pro-32k', 'doubao-lite-32k']);
  });

  it('trusts that the AI catalog already excludes embedding-only models', () => {
    const options = buildAiModelOptions({
      providerConfigs: {
        openai: { model: 'gpt-4o-mini' },
        aliyun: {
          model: 'qwen3-max',
          availableModels: ['qwen-flash', 'qwen3-max'],
        },
        claude: { model: 'claude-3-5-sonnet-20240620' },
        ollama: { model: 'llama3' },
      },
    });

    expect(options.aliyun).toEqual(['qwen-flash', 'qwen3-max']);
  });

  it('does not inject manifest default ollama model when no current or available model exists', () => {
    const options = buildAiModelOptions({
      providerConfigs: {
        openai: { model: '' },
        aliyun: { model: '' },
        claude: { model: '' },
        ollama: { availableModels: [], model: '' },
      },
    });

    expect(options.ollama).toEqual([]);
  });

  it('does not inject manifest default ollama model when ollama config is absent', () => {
    const options = buildAiModelOptions({
      providerConfigs: {
        openai: { model: '' },
        aliyun: { model: '' },
        claude: { model: '' },
      },
    });

    expect(options.ollama).toEqual([]);
  });
});

describe('settingsModelOptions ai selected', () => {
  it('does not synthesize selected ollama model from manifest defaults', () => {
    const selected = buildAiSelectedModels({
      providerConfigs: {
        openai: { model: '' },
        aliyun: { model: '' },
        claude: { model: '' },
        ollama: { model: '' },
      },
    });

    expect(selected.ollama).toBe('');
  });

  it('keeps selected ollama model empty when ollama config is absent', () => {
    const selected = buildAiSelectedModels({
      providerConfigs: {
        openai: { model: '' },
        aliyun: { model: '' },
        claude: { model: '' },
      },
    });

    expect(selected.ollama).toBe('');
  });
});
