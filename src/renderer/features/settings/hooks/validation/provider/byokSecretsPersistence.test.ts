import { afterEach, describe, expect, it, vi } from 'vitest';
import { persistByokSecretAfterValidation } from './byokSecretsPersistence';

describe('persistByokSecretAfterValidation', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const setWindowApp = (appValue: unknown) => {
    vi.stubGlobal('window', { App: appValue });
  };

  it('新增模式只调用安全存储 create，且按唯一 ID 写入', async () => {
    const api = {
      createCredentialPayload: vi.fn().mockResolvedValue(undefined),
      updateCredentialPayload: vi.fn(),
    };
    setWindowApp({ byokSecrets: api });

    const result = await persistByokSecretAfterValidation({
      providerId: 'openai',
      secretPayload: { apiKey: '  sk-new  ' },
      credentialId: 'credential-uuid-1',
      credentialLabel: 'Work account',
      operation: 'create',
      secretsProfileId: 'profile-at-submit',
      now: () => 12345,
    });

    expect(result).toEqual({ ok: true, skipped: false });
    expect(api.createCredentialPayload).toHaveBeenCalledWith(
      'openai',
      'credential-uuid-1',
      { apiKey: 'sk-new' },
      { label: 'Work account', lastVerifiedAt: 12345 },
      'profile-at-submit'
    );
    expect(api.updateCredentialPayload).not.toHaveBeenCalled();
  });

  it('编辑模式只更新指定 ID，不列举或更改其他凭据', async () => {
    const api = {
      createCredentialPayload: vi.fn(),
      updateCredentialPayload: vi.fn().mockResolvedValue(undefined),
    };
    setWindowApp({ byokSecrets: api });

    const result = await persistByokSecretAfterValidation({
      providerId: 'tencent-asr',
      secretPayload: {
        appId: '1002',
        secretId: 'AKID-new',
        secretKey: 'secret-new',
      },
      credentialId: 'account-a',
      credentialLabel: 'Account A',
      operation: 'update',
      secretsProfileId: 'default',
      now: () => 9876,
    });

    expect(result).toEqual({ ok: true, skipped: false });
    expect(api.updateCredentialPayload).toHaveBeenCalledWith(
      'tencent-asr',
      'account-a',
      {
        appId: '1002',
        secretId: 'AKID-new',
        secretKey: 'secret-new',
      },
      { label: 'Account A', lastVerifiedAt: 9876 },
      'default'
    );
    expect(api.createCredentialPayload).not.toHaveBeenCalled();
  });

  it('即使活动配置档变化也只写入显式冻结的编辑目标', async () => {
    const api = {
      createCredentialPayload: vi.fn(),
      updateCredentialPayload: vi.fn().mockResolvedValue(undefined),
    };
    setWindowApp({ byokSecrets: api });

    await expect(
      persistByokSecretAfterValidation({
        providerId: 'openai',
        secretPayload: { apiKey: 'sk-edited' },
        credentialId: 'credential-a',
        operation: 'update',
        secretsProfileId: 'profile-before-switch',
      })
    ).resolves.toEqual({ ok: true, skipped: false });

    expect(api.updateCredentialPayload).toHaveBeenCalledWith(
      'openai',
      'credential-a',
      { apiKey: 'sk-edited' },
      { label: undefined, lastVerifiedAt: expect.any(Number) },
      'profile-before-switch'
    );
  });

  it('没有显式创建或更新意图时不写凭据', async () => {
    const api = {
      createCredentialPayload: vi.fn(),
      updateCredentialPayload: vi.fn(),
    };
    setWindowApp({ byokSecrets: api });

    await expect(
      persistByokSecretAfterValidation({
        providerId: 'openai',
      })
    ).resolves.toEqual({ ok: true, skipped: true });
    expect(api.createCredentialPayload).not.toHaveBeenCalled();
  });

  it('拒绝空凭据，且不会调用安全存储写入', async () => {
    const api = {
      createCredentialPayload: vi.fn(),
      updateCredentialPayload: vi.fn(),
    };
    setWindowApp({ byokSecrets: api });

    await expect(
      persistByokSecretAfterValidation({
        providerId: 'openai',
        secretPayload: { apiKey: '   ' },
        credentialId: 'credential-a',
        operation: 'create',
        secretsProfileId: 'profile-a',
      })
    ).resolves.toEqual({ ok: false, code: 'empty_secret' });
    expect(api.createCredentialPayload).not.toHaveBeenCalled();
  });

  it('创建凭据必须传入结构化字段，不接受旧的单密钥兜底参数', async () => {
    const api = {
      createCredentialPayload: vi.fn(),
      updateCredentialPayload: vi.fn(),
    };
    setWindowApp({ byokSecrets: api });

    const legacyInput = {
      providerId: 'openai',
      keyValue: 'sk-legacy',
      credentialId: 'credential-a',
      operation: 'create',
      secretsProfileId: 'profile-a',
    } as Parameters<typeof persistByokSecretAfterValidation>[0];
    await expect(persistByokSecretAfterValidation(legacyInput)).resolves.toEqual(
      { ok: false, code: 'empty_secret' }
    );
    expect(api.createCredentialPayload).not.toHaveBeenCalled();
  });

  it('创建或更新缺少冻结档案时拒绝写入，不读取活动档案兜底', async () => {
    const api = {
      createCredentialPayload: vi.fn(),
      updateCredentialPayload: vi.fn(),
    };
    setWindowApp({ byokSecrets: api });

    await expect(
      persistByokSecretAfterValidation({
        providerId: 'openai',
        secretPayload: { apiKey: 'sk-new' },
        credentialId: 'credential-a',
        operation: 'create',
      })
    ).resolves.toEqual({ ok: false, code: 'invalid_args' });

    expect(api.createCredentialPayload).not.toHaveBeenCalled();
  });
});
