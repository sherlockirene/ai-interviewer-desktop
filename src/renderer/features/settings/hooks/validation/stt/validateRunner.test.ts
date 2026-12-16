import { describe, expect, it, vi } from 'vitest';
import { createHandleSttValidate } from './validateRunner';

describe('createHandleSttValidate', () => {
  it('does not freeze a provider selection during validation success', async () => {
    const setAvailableProviders = vi.fn();
    const setSttValidationState = vi.fn();
    const setDomainProviderHealth = vi.fn();
    const validateSttProviderServices = vi
      .fn()
      .mockResolvedValue({ 'openai-window': { ok: true } });
    const upsertCapabilityBinding = vi.fn();

    const runner = createHandleSttValidate({
      sttAvailableProviders: ['macos'],
      validateSttProviderServices,
      upsertCapabilityBinding,
      setAvailableProviders,
      setSttValidationState,
      setDomainProviderHealth,
    });

    await runner.runWithProvider('openai', {
      secretsProfileId: 'profile-a',
      credentialId: 'openai-key-a',
    });

    expect(setDomainProviderHealth).toHaveBeenCalledWith(
      'stt',
      'openai',
      expect.objectContaining({ status: 'valid', source: 'byok' })
    );
    expect(upsertCapabilityBinding).toHaveBeenCalledWith(
      expect.objectContaining({
        domain: 'stt',
        providerId: 'openai',
        serviceId: 'openai-window',
        source: 'byok',
        validation: 'valid',
      })
    );
  });

  it('does not expose Tencent when its validated credential cannot be persisted', async () => {
    const setAvailableProviders = vi.fn();
    const setSttValidationState = vi.fn();
    const setDomainProviderHealth = vi.fn();
    const validateSttProviderServices = vi
      .fn()
      .mockResolvedValue({ 'tencent-sentence': { ok: true } });
    const persistValidatedProvider = vi.fn().mockResolvedValue({
      ok: false,
      code: 'io_error',
    });
    const upsertCapabilityBinding = vi.fn();

    const runner = createHandleSttValidate({
      sttAvailableProviders: ['macos'],
      validateSttProviderServices,
      persistValidatedProvider,
      upsertCapabilityBinding,
      setAvailableProviders,
      setSttValidationState,
      setDomainProviderHealth,
    });

    const result = await runner.runWithProvider('tencent-asr');

    expect(result).toEqual({
      ok: false,
      errorCode: 'retryable',
      errorReason: 'credential_persist_failed',
    });
    expect(setAvailableProviders).not.toHaveBeenCalled();
  });

  it('only publishes capability bindings for independently valid services', async () => {
    const upsertCapabilityBinding = vi.fn();
    const runner = createHandleSttValidate({
      sttAvailableProviders: [],
      validateSttProviderServices: vi.fn().mockResolvedValue({
        'tencent-sentence': { ok: true },
        'tencent-realtime': {
          ok: false,
          errorCode: 'provider_not_configured',
          errorReason: 'tencent_realtime_not_enabled',
        },
      }),
      upsertCapabilityBinding,
      setAvailableProviders: vi.fn(),
      setDomainProviderHealth: vi.fn(),
      setSttValidationState: vi.fn(),
    });

    await expect(
      runner.runWithProvider('tencent-asr', {
        secretsProfileId: 'profile-a',
        credentialId: 'tencent-key-a',
      })
    ).resolves.toEqual({ ok: true });
    expect(upsertCapabilityBinding).toHaveBeenCalledTimes(2);
    expect(upsertCapabilityBinding).toHaveBeenCalledWith(
      expect.objectContaining({ serviceId: 'tencent-sentence' })
    );
    expect(upsertCapabilityBinding).toHaveBeenCalledWith(
      expect.objectContaining({
        serviceId: 'tencent-realtime',
        validation: 'invalid',
        validationReason: 'tencent_realtime_not_enabled',
      })
    );
  });

  it('把本次编辑的凭据草稿用于校验和安全存储，不混用全局凭据', async () => {
    const credentialValues = {
      appId: 'draft-app-id',
      secretId: 'draft-secret-id',
      secretKey: 'draft-secret-key',
    };
    const validateSttProviderServices = vi.fn().mockResolvedValue({
      'tencent-sentence': { ok: true },
      'tencent-realtime': { ok: true },
    });
    const persistValidatedProvider = vi.fn().mockResolvedValue({
      ok: true,
      secretsProfileId: 'profile-a',
      credentialId: 'account-a',
    });
    const upsertCapabilityBinding = vi.fn();
    const runner = createHandleSttValidate({
      sttAvailableProviders: [],
      validateSttProviderServices,
      persistValidatedProvider,
      upsertCapabilityBinding,
      setAvailableProviders: vi.fn(),
      setDomainProviderHealth: vi.fn(),
      setSttValidationState: vi.fn(),
    });

    await runner.runWithProvider('tencent-asr', {
      credentialId: 'account-a',
      credentialLabel: 'Account A',
      credentialValues,
    });

    expect(validateSttProviderServices).toHaveBeenCalledWith(
      'tencent-asr',
      credentialValues
    );
    expect(persistValidatedProvider).toHaveBeenCalledWith(
      'tencent-asr',
      expect.objectContaining({
        credentialId: 'account-a',
        credentialValues,
      })
    );
    expect(upsertCapabilityBinding).toHaveBeenCalledWith(
      expect.objectContaining({
        serviceId: 'tencent-sentence',
        secretsProfileId: 'profile-a',
        credentialId: 'account-a',
      })
    );
  });
});
