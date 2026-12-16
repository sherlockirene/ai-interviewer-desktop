import { describe, expect, it, vi } from 'vitest';
import {
  resolveByokApiKey,
  resolveByokCredentialReference,
} from '../byokCredentialResolver';

describe('resolveByokCredentialReference', () => {
  it('活动的同 Provider BYOK Binding 优先冻结档案和凭据 ID', () => {
    expect(
      resolveByokCredentialReference({
        providerId: 'openai',
        activeProfileId: 'profile-current',
        selectedBinding: {
          domain: 'ai',
          providerId: 'openai',
          source: 'byok',
          secretsProfileId: 'profile-frozen',
          credentialId: 'key-frozen',
        },
      })
    ).toEqual({
      status: 'frozen',
      profileId: 'profile-frozen',
      credentialId: 'key-frozen',
    });
  });

  it('活动的 Embedding BYOK Binding 也必须冻结自己的档案和凭据 ID', () => {
    expect(
      resolveByokCredentialReference({
        providerId: 'aliyun',
        activeProfileId: 'profile-current',
        selectedBinding: {
          domain: 'embedding',
          providerId: 'aliyun',
          source: 'byok',
          secretsProfileId: 'profile-embedding',
          credentialId: 'embedding-key',
        },
      })
    ).toEqual({
      status: 'frozen',
      profileId: 'profile-embedding',
      credentialId: 'embedding-key',
    });
  });

  it('活动 BYOK Binding 引用不完整时失败关闭，不回退到当前档案', () => {
    expect(
      resolveByokCredentialReference({
        providerId: 'openai',
        activeProfileId: 'profile-current',
        selectedBinding: {
          domain: 'ai',
          providerId: 'openai',
          source: 'byok',
          secretsProfileId: 'profile-frozen',
        },
      })
    ).toEqual({ status: 'invalid_frozen_binding' });
  });

  it('当前选择不属于该 Provider 时使用活动档案的最近凭据', () => {
    expect(
      resolveByokCredentialReference({
        providerId: 'openai',
        activeProfileId: 'profile-current',
        selectedBinding: {
          domain: 'ai',
          providerId: 'aliyun',
          source: 'byok',
          secretsProfileId: 'aliyun-profile',
          credentialId: 'aliyun-key',
        },
      })
    ).toEqual({ status: 'profile', profileId: 'profile-current' });
  });
});

describe('resolveByokApiKey', () => {
  it('读取调用方冻结的凭据 ID，不查询或替换为最近使用的凭据', async () => {
    const api = {
      getLastUsedCredentialId: vi.fn().mockResolvedValue('key-new'),
      revealCredentialField: vi.fn().mockResolvedValue({ value: 'key-frozen' }),
    };

    await expect(
      resolveByokApiKey({
        providerId: 'openai',
        profileId: 'profile-A',
        credentialId: 'key-frozen',
        api,
      })
    ).resolves.toBe('key-frozen');

    expect(api.getLastUsedCredentialId).not.toHaveBeenCalled();
    expect(api.revealCredentialField).toHaveBeenCalledWith(
      'openai',
      'key-frozen',
      'apiKey',
      'profile-A'
    );
  });

  it('没有冻结 ID 时仅使用当前档案记录的最近凭据', async () => {
    const api = {
      getLastUsedCredentialId: vi.fn().mockResolvedValue('key-last-used'),
      revealCredentialField: vi.fn().mockResolvedValue({ value: 'key-value' }),
    };

    await expect(
      resolveByokApiKey({
        providerId: 'aliyun',
        profileId: 'profile-B',
        api,
      })
    ).resolves.toBe('key-value');

    expect(api.revealCredentialField).toHaveBeenCalledWith(
      'aliyun',
      'key-last-used',
      'apiKey',
      'profile-B'
    );
  });

  it('安全存储读取失败时返回空值，不尝试别的凭据', async () => {
    const api = {
      getLastUsedCredentialId: vi.fn().mockResolvedValue('key-new'),
      revealCredentialField: vi.fn().mockRejectedValue(new Error('missing key')),
    };

    await expect(
      resolveByokApiKey({
        providerId: 'openai',
        profileId: 'profile-A',
        credentialId: 'key-frozen',
        api,
      })
    ).resolves.toBeNull();

    expect(api.getLastUsedCredentialId).not.toHaveBeenCalled();
  });
});
