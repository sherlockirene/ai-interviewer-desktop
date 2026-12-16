import { describe, expect, it, vi } from 'vitest';

import { syncEmbeddingProviderCatalog } from '../catalogSync/embeddingCatalogSync';
import { createSettingsMock } from './helpers';

describe('auth session settings test fixture contract', () => {
  it('uses only canonical capability selection state in settings fixtures', () => {
    const settings = createSettingsMock();

    expect(settings).not.toHaveProperty('selectedProviderByDomain');
    expect(settings).not.toHaveProperty('setDomainSelectedProvider');
  });
});

describe('syncEmbeddingProviderCatalog', () => {
  it('syncs provider url to providerConfigs.baseUrl', () => {
    const settings = createSettingsMock();
    settings.availableProvidersByDomain.embedding = [];
    syncEmbeddingProviderCatalog({
      catalog: {
        providersByDomain: {
          embedding: {
            providers: ['aliyun'],
            serverManagedProviders: ['aliyun'],
            providerConfigs: {
              aliyun: {
                url: 'http://localhost:8788/mock/dashscope',
                allowedModels: ['text-embedding-v4-mock'],
                defaultModel: 'text-embedding-v4-mock',
              },
            },
          },
        },
      } as never,
      settings: settings as never,
      aiServerProviders: [],
    });

    // 红测：应该把 url 写入 providerConfigs.baseUrl
    expect(settings.setProviderRuntimeConfigField).toHaveBeenCalledWith(
      'aliyun',
      'baseUrl',
      'http://localhost:8788/mock/dashscope',
    );
  });
});
