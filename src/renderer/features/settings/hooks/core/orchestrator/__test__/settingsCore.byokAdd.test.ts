import { describe, expect, it, vi } from 'vitest';

import { submitByokAdd } from '../settingsCore.byokAdd';

describe('submitByokAdd', () => {
  const createCommonInput = () => {
    const onPersistSuccess = vi.fn();
    const onApplyOllamaByok = vi.fn();
    const onApplyAliyunByok = vi.fn();
    const onApplyVolcengineByok = vi.fn();
    const onApplyOpenAiByok = vi.fn();
    return {
      label: 'Default',
      secretsProfileId: 'profile-at-submit',
      fieldValues: {
        'ollama.apiKey': 'ollama-key',
        'ollama.baseUrl': 'http://localhost:11434',
        'aliyun.apiKey': 'aliyun-key',
        'aliyun.baseUrl': 'https://dashscope.aliyuncs.com/compatible-mode/v1',
        'tencent.appId': 'tencent-app-id',
        'tencent.secretId': 'tencent-secret-id',
        'tencent.secretKey': 'tencent-secret-key',
      },
      validateSttProviderById: vi.fn(),
      validateOllama: vi.fn(),
      validateProvider: vi.fn(),
      onPersistSuccess,
      createCredentialId: () => 'credential-test-uuid',
      onApplyOllamaByok,
      onApplyAliyunByok,
      onApplyVolcengineByok,
      onApplyOpenAiByok,
      resolveErrorMessage: (code?: string, reason?: string) =>
        `${code ?? 'none'}:${reason ?? 'none'}`,
    };
  };

  it('uses generic provider validate flow for openai', async () => {
    const input = createCommonInput();
    input.validateProvider.mockResolvedValue({ ok: true });

    const result = await submitByokAdd({
      ...input,
      provider: 'openai',
      secretsProfileId: 'profile-at-submit',
    });

    expect(result).toMatchObject({
      ok: true,
      credentialId: 'credential-test-uuid',
      secretsProfileId: 'profile-at-submit',
    });
    expect(input.validateProvider).toHaveBeenCalledWith(
      'openai',
      expect.objectContaining({
        persistMeta: {
          operation: 'create',
          credentialId: 'credential-test-uuid',
          label: 'Default',
          secretsProfileId: 'profile-at-submit',
        },
        persistByok: true,
      })
    );
    expect(input.onApplyOpenAiByok).toHaveBeenCalledOnce();
    expect(input.onPersistSuccess).toHaveBeenCalledOnce();
  });

  it('uses ollama dedicated validate flow and apply callback', async () => {
    const input = createCommonInput();
    input.validateOllama.mockResolvedValue({ ok: true });

    const result = await submitByokAdd({
      ...input,
      provider: 'ollama',
    });

    expect(result).toMatchObject({
      ok: true,
      credentialId: 'credential-test-uuid',
      secretsProfileId: 'profile-at-submit',
    });
    expect(input.validateOllama).toHaveBeenCalledWith(
      expect.objectContaining({
        persistByok: true,
        configOverride: {
          ollama: {
            apiKey: 'ollama-key',
            baseUrl: 'http://localhost:11434',
          },
        },
      })
    );
    expect(input.onApplyOllamaByok).toHaveBeenCalledOnce();
    expect(input.onPersistSuccess).toHaveBeenCalledOnce();
  });

  it('uses tencent-asr dedicated validate flow and returns mapped error', async () => {
    const input = createCommonInput();
    input.validateSttProviderById.mockResolvedValue({
      ok: false,
      errorCode: 'provider_not_configured',
      errorReason: 'AuthFailure.InvalidSecretId',
    });

    const result = await submitByokAdd({
      ...input,
      provider: 'tencent-asr',
    });

    expect(result).toEqual({
      ok: false,
      message: 'provider_not_configured:AuthFailure.InvalidSecretId',
    });
    expect(input.validateSttProviderById).toHaveBeenCalledWith('tencent-asr', {
      /** 中文：STT 一次表单提交使用可区分的凭据档案元数据。 */
      credentialId: 'credential-test-uuid',
      operation: 'create',
      credentialLabel: 'Default',
      secretsProfileId: 'profile-at-submit',
      credentialValues: {
        appId: 'tencent-app-id',
        secretId: 'tencent-secret-id',
        secretKey: 'tencent-secret-key',
      },
    });
  });

  it('编辑已有 STT 凭据时保留原凭据 ID，不根据显示名另建档案', async () => {
    const input = createCommonInput();
    input.validateSttProviderById.mockResolvedValue({ ok: true });

    const result = await submitByokAdd({
      ...input,
      provider: 'tencent-asr',
      editingCredentialId: 'account-a',
      editingSecretsProfileId: 'settings-profile-a',
    });

    expect(result).toMatchObject({
      ok: true,
      credentialId: 'account-a',
      secretsProfileId: 'settings-profile-a',
    });
    expect(input.validateSttProviderById).toHaveBeenCalledWith(
      'tencent-asr',
      expect.objectContaining({
        credentialId: 'account-a',
        operation: 'update',
        secretsProfileId: 'settings-profile-a',
        credentialValues: {
          appId: 'tencent-app-id',
          secretId: 'tencent-secret-id',
          secretKey: 'tencent-secret-key',
        },
      })
    );
  });

  it('编辑 AI 凭据时使用精确 ID 且不触发新增后的设置选择副作用', async () => {
    const input = createCommonInput();
    input.validateProvider.mockResolvedValue({ ok: true });

    const result = await submitByokAdd({
      ...input,
      provider: 'openai',
      editingCredentialId: 'credential-existing',
      editingSecretsProfileId: 'settings-profile-a',
    });

    expect(result).toMatchObject({
      ok: true,
      credentialId: 'credential-existing',
      secretsProfileId: 'settings-profile-a',
    });
    expect(input.validateProvider).toHaveBeenCalledWith(
      'openai',
      expect.objectContaining({
        persistMeta: expect.objectContaining({
          operation: 'update',
          credentialId: 'credential-existing',
          secretsProfileId: 'settings-profile-a',
        }),
      })
    );
    expect(input.onApplyOpenAiByok).not.toHaveBeenCalled();
  });

  it('编辑缺少冻结安全配置档引用时拒绝验证和保存', async () => {
    const input = createCommonInput();
    const result = await submitByokAdd({
      ...input,
      provider: 'openai',
      editingCredentialId: 'credential-existing',
    });

    expect(result).toEqual({
      ok: false,
      message: input.resolveErrorMessage('saved_credential_unavailable'),
    });
    expect(input.validateProvider).not.toHaveBeenCalled();
    expect(input.validateSttProviderById).not.toHaveBeenCalled();
  });

  it('uses aliyun provider validate flow with config override and apply callback', async () => {
    const input = createCommonInput();
    input.validateProvider.mockResolvedValue({ ok: true });

    const result = await submitByokAdd({
      ...input,
      provider: 'aliyun',
    });

    expect(result).toMatchObject({
      ok: true,
      credentialId: 'credential-test-uuid',
      secretsProfileId: 'profile-at-submit',
    });
    expect(input.validateProvider).toHaveBeenCalledWith(
      'aliyun',
      expect.objectContaining({
        persistByok: true,
      })
    );
    expect(input.onApplyAliyunByok).toHaveBeenCalledOnce();
    expect(input.onPersistSuccess).toHaveBeenCalledOnce();
  });
});
