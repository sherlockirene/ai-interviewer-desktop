import { describe, expect, it, vi } from 'vitest';
import { resolveValidationApiKey } from '../resolveValidationApiKey';

describe('resolveValidationApiKey', () => {
  it('BYOK 校验沿用正式 Binding 冻结的凭据，不查询最近使用项', async () => {
    const api = {
      getLastUsedCredentialId: vi.fn().mockResolvedValue('key-new'),
      revealCredentialField: vi.fn().mockResolvedValue({ value: 'key-frozen' }),
    };

    await expect(
      resolveValidationApiKey({
        providerId: 'openai',
        source: 'byok',
        required: true,
        selectedBinding: {
          domain: 'ai',
          providerId: 'openai',
          source: 'byok',
          secretsProfileId: 'profile-frozen',
          credentialId: 'key-frozen',
        },
        activeProfileId: 'profile-current',
        api,
      })
    ).resolves.toEqual({ status: 'resolved', apiKey: 'key-frozen' });

    expect(api.getLastUsedCredentialId).not.toHaveBeenCalled();
    expect(api.revealCredentialField).toHaveBeenCalledWith(
      'openai',
      'key-frozen',
      'apiKey',
      'profile-frozen'
    );
  });

  it('正式 BYOK Binding 缺凭据引用时不回退到活动档案', async () => {
    const api = {
      getLastUsedCredentialId: vi.fn().mockResolvedValue('key-new'),
      revealCredentialField: vi.fn().mockResolvedValue({ value: 'key-new' }),
    };

    await expect(
      resolveValidationApiKey({
        providerId: 'openai',
        source: 'byok',
        required: true,
        selectedBinding: {
          domain: 'ai',
          providerId: 'openai',
          source: 'byok',
          secretsProfileId: 'profile-frozen',
        },
        activeProfileId: 'profile-current',
        api,
      })
    ).resolves.toEqual({ status: 'invalid_frozen_binding' });

    expect(api.getLastUsedCredentialId).not.toHaveBeenCalled();
    expect(api.revealCredentialField).not.toHaveBeenCalled();
  });

  it('BYOK 表单本次输入优先于已保存凭据，且 Server 来源不读取 BYOK 密钥', async () => {
    const api = {
      getLastUsedCredentialId: vi.fn(),
      revealCredentialField: vi.fn(),
    };

    await expect(
      resolveValidationApiKey({
        providerId: 'openai',
        source: 'byok',
        required: true,
        explicitApiKey: { present: true, value: 'form-key' },
        selectedBinding: {
          domain: 'ai',
          providerId: 'openai',
          source: 'byok',
          secretsProfileId: 'profile-frozen',
          credentialId: 'key-frozen',
        },
        activeProfileId: 'profile-current',
        api,
      })
    ).resolves.toEqual({ status: 'resolved', apiKey: 'form-key' });

    await expect(
      resolveValidationApiKey({
        providerId: 'openai',
        source: 'server',
        required: true,
        activeProfileId: 'profile-current',
        api,
      })
    ).resolves.toEqual({ status: 'resolved', apiKey: '' });

    expect(api.getLastUsedCredentialId).not.toHaveBeenCalled();
    expect(api.revealCredentialField).not.toHaveBeenCalled();
  });

  it('没有必需的已保存凭据时返回明确缺失状态，可选密钥 Provider 允许空值', async () => {
    const api = {
      getLastUsedCredentialId: vi.fn().mockResolvedValue(null),
      revealCredentialField: vi.fn(),
    };

    await expect(
      resolveValidationApiKey({
        providerId: 'openai',
        source: 'byok',
        required: true,
        activeProfileId: 'profile-current',
        api,
      })
    ).resolves.toEqual({ status: 'missing_credential' });

    await expect(
      resolveValidationApiKey({
        providerId: 'ollama',
        source: 'byok',
        required: false,
        activeProfileId: 'profile-current',
        api,
      })
    ).resolves.toEqual({ status: 'resolved', apiKey: '' });
  });
});
