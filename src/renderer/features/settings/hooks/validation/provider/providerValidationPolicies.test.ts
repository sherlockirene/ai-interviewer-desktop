import { describe, expect, it } from 'vitest';

import {
  isProviderModelListRequiredAfterValidate,
  isProviderServerModelCatalogEnabled,
  resolveProviderByokSecretPayload,
  resolveProviderRemoveResetPolicy,
  resolveProviderServerCatalogConfig,
  resolveProviderRuntimeConfig,
} from './providerValidationPolicies';

describe('providerValidationPolicies', () => {
  it('fills default baseUrl for openai runtime config', () => {
    expect(
      resolveProviderRuntimeConfig('openai', {
        openai: { apiKey: 'sk-test', baseUrl: '', model: 'gpt-4o-mini' },
      })
    ).toEqual({
      apiKey: 'sk-test',
      baseUrl: 'https://api.openai.com/v1',
      model: 'gpt-4o-mini',
    });
  });

  it('does not force model list requirement for ollama', () => {
    expect(isProviderModelListRequiredAfterValidate('openai')).toBe(true);
    expect(isProviderModelListRequiredAfterValidate('ollama')).toBe(false);
  });

  it('enables server model catalog only for ollama', () => {
    expect(isProviderServerModelCatalogEnabled('ollama')).toBe(true);
    expect(isProviderServerModelCatalogEnabled('openai')).toBe(false);
    expect(isProviderServerModelCatalogEnabled('claude')).toBe(false);
  });

  it('builds BYOK credential payload with the provider API key and endpoint', () => {
    expect(
      resolveProviderByokSecretPayload('openai', {
        openai: {
          apiKey: 'sk-openai',
          baseUrl: 'https://api.openai.com/v1',
          model: 'gpt-4o-mini',
        },
      })
    ).toEqual({
      apiKey: 'sk-openai',
      baseUrl: 'https://api.openai.com/v1',
    });
    expect(
      resolveProviderByokSecretPayload('ollama', {
        ollama: {
          apiKey: 'ollama-key',
          baseUrl: 'http://localhost:11434',
          model: 'llama3.1',
        },
      })
    ).toEqual({
      apiKey: 'ollama-key',
      baseUrl: 'http://localhost:11434',
    });
  });

  it('resolves server catalog config from source/server-managed state', () => {
    expect(
      resolveProviderServerCatalogConfig({
        providerId: 'ollama',
        providerRuntimeConfigs: {
          ollama: {
            apiKey: 'byok-key',
            baseUrl: 'http://localhost:11434',
            model: 'llama3.1',
          },
        },
        providerServerBaseUrls: {
          ollama: 'http://server-ollama:11434',
        },
        aiProviderSource: {
          openai: 'byok',
          claude: 'byok',
          ollama: 'server',
        },
        aiServerManagedProviders: ['ollama'],
      })
    ).toEqual({
      apiKey: '',
      baseUrl: 'http://server-ollama:11434',
    });
  });

  it('provides remove reset policy by provider', () => {
    expect(
      resolveProviderRemoveResetPolicy({
        providerId: 'ollama',
        keepAsServerManaged: false,
      })
    ).toEqual({
      resetFields: [
        { field: 'baseUrl', value: 'http://localhost:11434' },
      ],
      clearModelWhenByokOnly: true,
      clearAvailableModelsWhenByokOnly: true,
    });
    expect(
      resolveProviderRemoveResetPolicy({
        providerId: 'openai',
        keepAsServerManaged: false,
      })
    ).toBeNull();
  });
});
