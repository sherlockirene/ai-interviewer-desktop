import { describe, expect, it, vi } from 'vitest';
import { replaceProviderModelCatalogs } from '../modelCatalogSync';

describe('replaceProviderModelCatalogs', () => {
  it('writes only the models classified for each BYOK capability domain', () => {
    const setCapabilityModelCatalog = vi.fn();
    /** 中文：两个能力域目录都由同一份已验证凭据发现。 */
    const credential = {
      secretsProfileId: 'profile-a',
      credentialId: 'ollama-key-a',
    };

    replaceProviderModelCatalogs({
      providerId: 'ollama',
      source: 'byok',
      credential,
      modelCatalogsByDomain: {
        ai: ['openbmb/minicpm5:latest'],
        embedding: ['embeddinggemma:latest'],
      },
      setCapabilityModelCatalog,
    });

    expect(setCapabilityModelCatalog).toHaveBeenCalledWith(
      {
        domain: 'ai',
        providerId: 'ollama',
        source: 'byok',
        credential,
        models: ['openbmb/minicpm5:latest'],
      }
    );
    expect(setCapabilityModelCatalog).toHaveBeenCalledWith(
      {
        domain: 'embedding',
        providerId: 'ollama',
        source: 'byok',
        credential,
        models: ['embeddinggemma:latest'],
      }
    );
    expect(setCapabilityModelCatalog).toHaveBeenCalledTimes(2);
  });

  it('does not publish model catalogs to unrelated capability domains', () => {
    const setCapabilityModelCatalog = vi.fn();
    /** 中文：模型目录写入必须标记对应的密钥档案和凭据 ID。 */
    const credential = {
      secretsProfileId: 'profile-a',
      credentialId: 'deepseek-key-a',
    };

    replaceProviderModelCatalogs({
      providerId: 'deepseek',
      source: 'byok',
      credential,
      modelCatalogsByDomain: { ai: ['deepseek-chat'] },
      setCapabilityModelCatalog,
    });

    expect(setCapabilityModelCatalog).toHaveBeenCalledTimes(1);
    expect(setCapabilityModelCatalog).toHaveBeenCalledWith(
      {
        domain: 'ai',
        providerId: 'deepseek',
        source: 'byok',
        credential,
        models: ['deepseek-chat'],
      }
    );
  });
});


describe('TTS model catalog publication', () => {
  it('publishes the same credential TTS catalog without mixing models into text', () => {
    const write = vi.fn();
    const credential = { secretsProfileId: 'default', credentialId: 'existing-key' };
    replaceProviderModelCatalogs({ providerId: 'aliyun', source: 'byok', credential,
      modelCatalogsByDomain: { ai: [], tts: ['qwen3-tts-flash'] }, setCapabilityModelCatalog: write });
    expect(write).toHaveBeenCalledWith({ domain: 'tts', providerId: 'aliyun', source: 'byok', credential, models: ['qwen3-tts-flash'] });
    expect(write).toHaveBeenCalledWith({ domain: 'ai', providerId: 'aliyun', source: 'byok', credential, models: [] });
  });

  it('does not publish unpriced Server TTS models from generic model discovery', () => {
    const write = vi.fn();
    replaceProviderModelCatalogs({ providerId: 'aliyun', source: 'server',
      modelCatalogsByDomain: { tts: ['qwen3-tts-flash'] }, setCapabilityModelCatalog: write });
    expect(write.mock.calls.some(([entry]) => entry.domain === 'tts')).toBe(false);
  });
});

it('分域刷新不得清除其他能力目录', () => {
  const write = vi.fn();
  replaceProviderModelCatalogs({ providerId: 'aliyun', source: 'byok', credential: { secretsProfileId: 'p', credentialId: 'c' }, domains: ['tts'], modelCatalogsByDomain: { tts: ['qwen3-tts-flash'] }, setCapabilityModelCatalog: write });
  expect(write).toHaveBeenCalledTimes(1);
  expect(write.mock.calls[0]?.[0].domain).toBe('tts');
});
