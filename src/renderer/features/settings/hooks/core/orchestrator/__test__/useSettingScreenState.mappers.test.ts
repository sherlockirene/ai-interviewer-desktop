import { describe, expect, it } from 'vitest';

import {
  mapAiProviderErrors,
  mapSelectedAiModelErrors,
} from '../useSettingScreenState.mappers';

describe('mapSelectedAiModelErrors', () => {
  it('marks selected provider as not configured when selected model is missing from available list', () => {
    const result = mapSelectedAiModelErrors({
      selectedProvider: 'ollama',
      selectedModelByProvider: {
        ollama: 'llama3.1',
      },
      runtimeModelByProvider: {
        ollama: 'llama3.1',
      },
      availableModelsByProvider: {
        ollama: ['llama3', 'llama3.2'],
      },
    });

    expect(result).toEqual({
      ollama: 'provider_not_configured',
    });
  });

  it('does not mark error when provider is not selected', () => {
    const result = mapSelectedAiModelErrors({
      selectedProvider: null,
      selectedModelByProvider: {
        ollama: 'llama3.1',
      },
      runtimeModelByProvider: {
        ollama: 'llama3.1',
      },
      availableModelsByProvider: {
        ollama: ['llama3', 'llama3.2'],
      },
    });

    expect(result).toEqual({});
  });

  it('does not mark server-source provider when selected model is outside local available list', () => {
    const result = mapSelectedAiModelErrors({
      selectedProvider: 'aliyun-mock',
      selectedModelByProvider: {
        'aliyun-mock': 'qwen-vl-max',
      },
      runtimeModelByProvider: {
        'aliyun-mock': 'qwen-vl-max',
      },
      availableModelsByProvider: {
        'aliyun-mock': ['qwen-vl-plus'],
      },
      providerOrigins: {
        'aliyun-mock': 'server',
      },
    });

    expect(result).toEqual({});
  });
});

describe('mapAiProviderErrors', () => {
  it('suppresses provider_not_configured for server-origin providers', () => {
    const result = mapAiProviderErrors(
      ['aliyun-mock'],
      { 'aliyun-mock': 'provider_not_configured' },
      { providerOrigins: { 'aliyun-mock': 'server' } }
    );
    expect(result).toEqual({ 'aliyun-mock': null });
  });
});
