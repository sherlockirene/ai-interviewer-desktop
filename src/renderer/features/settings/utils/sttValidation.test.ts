import { describe, expect, it, vi } from 'vitest';
import { createSttValidator } from './sttValidation';

describe('createSttValidator', () => {
  it('returns configured for openai only when api key exists', async () => {
    const validatorWithoutKey = createSttValidator({
      credentialsByProvider: { openai: { apiKey: '' } },
    });
    await expect(validatorWithoutKey.validateProvider('openai')).resolves.toEqual({
      ok: false,
      errorCode: 'provider_not_configured',
    });

    const validatorWithKey = createSttValidator({
      credentialsByProvider: { openai: { apiKey: 'sk-test' } },
    });
    await expect(validatorWithKey.validateProvider('openai')).resolves.toEqual({
      ok: true,
    });
  });

  it('validates tencent by calling api3 verifier and maps reasons', async () => {
    const validateCredentials = vi.fn().mockResolvedValue({
      ok: false,
      error: {
        code: 'provider_not_configured',
        reason: 'tencent_secret_key_invalid',
      },
    });
    const validator = createSttValidator({
      credentialsByProvider: {
        'tencent-asr': {
          secretId: 'AKID123456789012',
          secretKey: 'secret-key-value-1234567890',
        },
      },
      validateCredentials,
    });

    const result = await validator.validateServices('tencent-asr');

    expect(validateCredentials).toHaveBeenNthCalledWith(1, {
      providerId: 'tencent-asr',
      serviceId: 'tencent-sentence',
      source: 'byok',
      credentials: {
        secretId: 'AKID123456789012',
        secretKey: 'secret-key-value-1234567890',
      },
    });
    expect(result).toEqual({
      'tencent-sentence': {
        ok: false,
        errorCode: 'provider_not_configured',
        errorReason: 'tencent_secret_key_invalid',
      },
      'tencent-realtime': {
        ok: false,
        errorCode: 'provider_not_configured',
      },
    });
  });

  it('reads credentials from the provider-neutral credential map', async () => {
    const validateCredentials = vi.fn().mockResolvedValue({ ok: true });
    const validator = createSttValidator({
      credentialsByProvider: {
        'tencent-asr': {
          secretId: 'AKID123456789012',
          secretKey: 'secret-key-value-1234567890',
        },
      },
      validateCredentials,
    });

    await expect(validator.validateProvider('tencent-asr')).resolves.toEqual({
      ok: true,
    });
    expect(validateCredentials).toHaveBeenCalledWith(
      expect.objectContaining({
        providerId: 'tencent-asr',
        source: 'byok',
        credentials: {
          secretId: 'AKID123456789012',
          secretKey: 'secret-key-value-1234567890',
        },
      })
    );
  });

  it('keeps independently valid Tencent services when another service fails', async () => {
    const validateCredentials = vi.fn().mockImplementation(async input =>
      input.serviceId === 'tencent-sentence'
        ? { ok: true }
        : {
            ok: false,
            error: {
              code: 'provider_not_configured',
              reason: 'tencent_realtime_not_enabled',
            },
          }
    );
    const validator = createSttValidator({
      credentialsByProvider: {
        'tencent-asr': {
          appId: '1234567890',
          secretId: 'AKID123456789012',
          secretKey: 'secret-key-value-1234567890',
        },
      },
      validateCredentials,
    });

    await expect(validator.validateServices('tencent-asr')).resolves.toEqual({
      'tencent-sentence': { ok: true },
      'tencent-realtime': {
        ok: false,
        errorCode: 'provider_not_configured',
        errorReason: 'tencent_realtime_not_enabled',
      },
    });
    await expect(validator.validateProvider('tencent-asr')).resolves.toEqual({
      ok: true,
    });
  });

  it('校验表单草稿时使用草稿凭据，不读取另一份全局腾讯凭据', async () => {
    const validateCredentials = vi.fn().mockResolvedValue({ ok: true });
    const validator = createSttValidator({
      /** 中文：模拟当前全局状态仍属于 credential-a。 */
      credentialsByProvider: {
        'tencent-asr': {
          appId: 'app-a',
          secretId: 'id-a',
          secretKey: 'key-a',
        },
      },
      validateCredentials,
    });
    const credentialValues = {
      appId: 'app-b',
      secretId: 'id-b',
      secretKey: 'key-b',
    };

    await validator.validateServices('tencent-asr', credentialValues);

    expect(validateCredentials).toHaveBeenCalledWith(
      expect.objectContaining({ credentials: credentialValues })
    );
    expect(validateCredentials).toHaveBeenCalledTimes(2);
  });

  it('returns not configured for unknown stt provider', async () => {
    const validator = createSttValidator({
      credentialsByProvider: { openai: { apiKey: 'sk-test' } },
    });
    const result = await validator.validateProvider('unknown-provider' as never);
    expect(result).toEqual({
      ok: false,
      errorCode: 'provider_not_configured',
    });
  });
});
