import { describe, expect, it, vi } from 'vitest';

import * as providerUiRegistry from '../settingsProviderUiRegistry';
import {
  createAiProviderRecord,
  createProviderUiArtifactsFromManifests,
  createByokAddFieldLabelDictionary,
  createByokAddFieldValueBag,
  getByokAddProviderFields,
  getByokAddProviderFieldBindings,
  listByokAddProviderIds,
  listByokAddGenericAiProviderIds,
  resolveByokAddFieldLabel,
  resolveByokAddFieldValue,
} from '../settingsProviderUiRegistry';

describe('settingsProviderUiRegistry', () => {
  it('removes the retired provider API key list while retaining card name resolution', () => {
    expect('listProviderValidationUiEntries' in providerUiRegistry).toBe(false);
    expect('resolveProviderValidationUiEntry' in providerUiRegistry).toBe(false);
    expect('resolveBuiltinProviderDisplayName' in providerUiRegistry).toBe(true);
    expect(providerUiRegistry.resolveBuiltinProviderDisplayName('openai')).toBe(
      'OpenAI'
    );
  });

  it('exposes byok add providers and field schema from unified registry', () => {
    expect(listByokAddProviderIds()).toEqual([
      'openai',
      'deepseek',
      'ollama',
      'volcengine',
      'aliyun',
      'aliyun-mock',
      'tencent-asr',
    ]);
    expect(getByokAddProviderFieldBindings('tencent-asr')).toEqual([
      {
        field: 'appId',
        labelToken: 'tencent_app_id',
        bindingKey: 'tencent.appId',
      },
      {
        field: 'secretId',
        labelToken: 'tencent_secret_id',
        bindingKey: 'tencent.secretId',
      },
      {
        field: 'secretKey',
        labelToken: 'tencent_secret_key',
        bindingKey: 'tencent.secretKey',
      },
    ]);
  });

  it('lists only providers that use the generic AI validation branch', () => {
    expect(listByokAddGenericAiProviderIds()).toEqual([
      'openai',
      'deepseek',
      'volcengine',
      'aliyun',
      'aliyun-mock',
    ]);
  });

  it('resolves required byok fields per provider', () => {
    expect(getByokAddProviderFields('openai')).toEqual([
      'apiKey',
      'baseUrl',
    ]);
    expect(getByokAddProviderFields('ollama')).toEqual([
      'baseUrl',
      'apiKey',
    ]);
    expect(getByokAddProviderFields('tencent-asr')).toEqual([
      'appId',
      'secretId',
      'secretKey',
    ]);
  });

  it('builds byok add label/value lookups from helper factories', () => {
    const labels = createByokAddFieldLabelDictionary({
      openai_api_key: 'OpenAI API Key',
      openai_base_url: 'OpenAI Base URL',
      ollama_api_key: 'Ollama API Key',
      ollama_base_url: 'Ollama Base URL',
      volcengine_api_key: 'Volcengine API Key',
      volcengine_base_url: 'Volcengine Base URL',
      tencent_app_id: 'Tencent AppID',
      tencent_secret_id: 'Tencent SecretId',
      tencent_secret_key: 'Tencent SecretKey',
    } as any);
    const values = createByokAddFieldValueBag({
      'openai.apiKey': 'sk-openai',
      'openai.baseUrl': 'https://api.openai.com/v1',
      'ollama.apiKey': 'ollama-key',
      'ollama.baseUrl': 'http://localhost:11434',
      'volcengine.apiKey': 'volcengine-key',
      'volcengine.baseUrl': 'https://ark.cn-beijing.volces.com/api/v3',
      'tencent.appId': 'appid-1',
      'tencent.secretId': 'id-1',
      'tencent.secretKey': 'key-1',
    });
    expect(resolveByokAddFieldLabel('openai_api_key', labels)).toBe(
      'OpenAI API Key'
    );
    expect(resolveByokAddFieldValue('openai.apiKey', values)).toBe('sk-openai');
    expect(resolveByokAddFieldValue('tencent.secretKey', values)).toBe('key-1');
  });

  it('does not expose the retired provider-name-based field handler router', () => {
    expect('applyByokAddFieldValueChange' in providerUiRegistry).toBe(false);
  });

  it('builds ai provider records from manifest ids', () => {
    const record = createAiProviderRecord(providerId => `selected:${providerId}`);
    expect(record.openai).toBe('selected:openai');
    expect(record.ollama).toBe('selected:ollama');
    expect(record.claude).toBe('selected:claude');
  });

  it('derives byok add ui artifacts from custom manifests', () => {
    const artifacts = createProviderUiArtifactsFromManifests([
      {
        id: 'mock-provider',
        ui: {
          displayName: 'Mock Provider',
          byokAdd: {
            fields: ['apiKey', 'baseUrl'],
            validateType: 'ai',
            fieldLabels: {
              apiKey: 'Mock API Key',
              baseUrl: 'Mock Base URL',
            },
          },
        },
      },
    ] as any);

    expect(artifacts.byokAddProviderIds).toEqual(['mock-provider']);
    expect(artifacts.byokAddRegistry['mock-provider'].requiredFields).toEqual([
      'apiKey',
      'baseUrl',
    ]);
  });
});
