// @vitest-environment happy-dom
// 中文：回归验证 STT 凭据编辑、Service 移除及验证后的绑定状态。
import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createCapabilityBinding } from 'shared/capabilities/capabilitySelection';
import type { UseSttValidationInput } from './shared/useSttValidation.types';
import { useSttValidation } from './useSttValidation';

const permissionGate = vi.hoisted(() => ({
  macosAuthStatus: null,
  speechPermissionErrorCode: null,
  refreshSpeechAuthStatus: vi.fn(),
  requestSpeechAuthorization: vi.fn(),
}));

vi.mock('./shared/useProviderSpeechPermissionGate', () => ({
  useProviderSpeechPermissionGate: () => permissionGate,
}));

vi.mock('./stt/useSttValidation.effects', () => ({
  useSttValidationEffects: vi.fn(),
}));

describe('useSttValidation', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('移除当前 STT Service 的 BYOK 凭据与 Binding，但保留同 Service 的 Server 路由', async () => {
    const byokBinding = createCapabilityBinding({
      /** 中文：当前 Service 的凭据来源；移除动作只针对该绑定。 */
      domain: 'stt',
      providerId: 'tencent-asr',
      serviceId: 'tencent-sentence',
      source: 'byok',
      secretsProfileId: 'vault-profile',
      credentialId: 'default',
      validation: 'valid',
    });
    const secondByokBinding = createCapabilityBinding({
      /** 中文：同一 Service 的第二套用户凭据也应由一次移除操作处理。 */
      domain: 'stt',
      providerId: 'tencent-asr',
      serviceId: 'tencent-sentence',
      source: 'byok',
      secretsProfileId: 'vault-profile',
      credentialId: 'account-b',
      validation: 'valid',
    });
    const serverBinding = createCapabilityBinding({
      /** 中文：Server 对应同一 Service，但不能被 BYOK 移除动作影响。 */
      domain: 'stt',
      providerId: 'tencent-asr',
      serviceId: 'tencent-sentence',
      source: 'server',
      validation: 'valid',
    });
    const removeCredential = vi.fn().mockResolvedValue(undefined);
    const removeCapabilityBindingsById = vi.fn();
    const setAvailableProviders = vi.fn();
    const input = {
      sttProvider: 'tencent-asr',
      sttAvailableProviders: ['tencent-asr'],
      sttLastValidatedAt: {
        macos: null,
        openai: null,
        'tencent-asr': 1,
        'local-sherpa-onnx': null,
        'aliyun-stt-mock': null,
      },
      selectedSttSource: 'server',
      selectedSttSecretsProfileId: null,
      selectedSttCredentialId: null,
      selectedSttServiceId: 'tencent-sentence',
      selectedSttBindingValidation: 'valid',
      capabilityBindingsById: {
        [byokBinding.bindingId]: byokBinding,
        [secondByokBinding.bindingId]: secondByokBinding,
        [serverBinding.bindingId]: serverBinding,
      },
      removeCapabilityBindingsById,
      runtimeSttServiceKeys: [],
      credentialsByProvider: {
        'tencent-asr': {
          appId: '1000000000',
          secretId: 'AKID-test',
          secretKey: 'secret-test',
        },
      },
      setRestoredCredentialsByProvider: vi.fn(),
      tencentAppId: '1000000000',
      tencentSecretId: 'AKID-test',
      tencentSecretKey: 'secret-test',
      setAvailableProviders,
      clearCapabilitySelection: vi.fn(),
      setDomainProviderHealth: vi.fn(),
      upsertCapabilityBinding: vi.fn(),
      setSttLastValidatedAt: vi.fn(),
      setTencentAppId: vi.fn(),
      setTencentSecretId: vi.fn(),
      setTencentSecretKey: vi.fn(),
    } satisfies UseSttValidationInput;

    vi.stubGlobal('window', {
      App: {
        byokSecrets: {
          removeCredential,
        },
      },
    });

    const hook = renderHook(() => useSttValidation(input));
    await act(async () => {
      await hook.result.current.handleSttRemove(
        'tencent-asr',
        'tencent-sentence'
      );
    });

    expect(removeCredential).toHaveBeenCalledTimes(2);
    expect(removeCredential).toHaveBeenNthCalledWith(
      1,
      'tencent-asr',
      'default',
      'vault-profile'
    );
    expect(removeCredential).toHaveBeenNthCalledWith(
      2,
      'tencent-asr',
      'account-b',
      'vault-profile'
    );
    expect(removeCapabilityBindingsById).toHaveBeenCalledWith([
      byokBinding.bindingId,
      secondByokBinding.bindingId,
    ]);
    expect(setAvailableProviders).not.toHaveBeenCalled();

    const failedRemoveCredential = vi
      .fn()
      .mockRejectedValue({ code: 'io_error' });
    const failedBindingRemoval = vi.fn();
    vi.stubGlobal('window', {
      App: { byokSecrets: { removeCredential: failedRemoveCredential } },
    });
    const failedHook = renderHook(() =>
      useSttValidation({
        ...input,
        capabilityBindingsById: { [byokBinding.bindingId]: byokBinding },
        removeCapabilityBindingsById: failedBindingRemoval,
      })
    );

    await expect(
      act(async () =>
        failedHook.result.current.handleSttRemove(
          'tencent-asr',
          'tencent-sentence'
        )
      )
    ).rejects.toThrow('stt_byok_credential_remove_failed');
    expect(failedBindingRemoval).not.toHaveBeenCalled();
  });

  it('凭据已不存在时仍清理失效 Binding', async () => {
    const binding = createCapabilityBinding({
      domain: 'stt',
      providerId: 'tencent-asr',
      serviceId: 'tencent-sentence',
      source: 'byok',
      secretsProfileId: 'vault-profile',
      credentialId: 'missing-account',
      validation: 'valid',
    });
    const removeCapabilityBindingsById = vi.fn();
    const input = {
      sttProvider: 'tencent-asr',
      sttAvailableProviders: ['tencent-asr'],
      sttLastValidatedAt: {
        macos: null,
        openai: null,
        'tencent-asr': 1,
        'local-sherpa-onnx': null,
        'aliyun-stt-mock': null,
      },
      selectedSttSource: 'byok',
      selectedSttSecretsProfileId: 'vault-profile',
      selectedSttCredentialId: 'missing-account',
      selectedSttServiceId: 'tencent-sentence',
      selectedSttBindingValidation: 'valid',
      capabilityBindingsById: { [binding.bindingId]: binding },
      removeCapabilityBindingsById,
      runtimeSttServiceKeys: [],
      credentialsByProvider: {},
      setRestoredCredentialsByProvider: vi.fn(),
      tencentAppId: '',
      tencentSecretId: '',
      tencentSecretKey: '',
      setAvailableProviders: vi.fn(),
      clearCapabilitySelection: vi.fn(),
      setDomainProviderHealth: vi.fn(),
      upsertCapabilityBinding: vi.fn(),
      setSttLastValidatedAt: vi.fn(),
      setTencentAppId: vi.fn(),
      setTencentSecretId: vi.fn(),
      setTencentSecretKey: vi.fn(),
    } satisfies UseSttValidationInput;
    const removeCredential = vi.fn().mockRejectedValue({ code: 'not_found' });
    vi.stubGlobal('window', { App: { byokSecrets: { removeCredential } } });

    const hook = renderHook(() => useSttValidation(input));
    await act(async () => {
      await hook.result.current.handleSttRemove(
        'tencent-asr',
        'tencent-sentence'
      );
    });

    expect(removeCredential).toHaveBeenCalledWith(
      'tencent-asr',
      'missing-account',
      'vault-profile'
    );
    expect(removeCapabilityBindingsById).toHaveBeenCalledWith([
      binding.bindingId,
    ]);
  });

  it('移除共享凭据的一个 Service 时不清空仍被另一个 Service 使用的凭据', async () => {
    const sentenceBinding = createCapabilityBinding({
      /** 中文：本次删除的一句话 Service Binding。 */
      domain: 'stt',
      providerId: 'tencent-asr',
      serviceId: 'tencent-sentence',
      source: 'byok',
      secretsProfileId: 'vault-profile',
      credentialId: 'default',
      validation: 'valid',
    });
    const realtimeBinding = createCapabilityBinding({
      /** 中文：持续识别仍共享同一凭据档案，删除一句话能力不能清空它。 */
      domain: 'stt',
      providerId: 'tencent-asr',
      serviceId: 'tencent-realtime',
      source: 'byok',
      secretsProfileId: 'vault-profile',
      credentialId: 'default',
      validation: 'valid',
    });
    const setRestoredCredentialsByProvider = vi.fn();
    const removeCapabilityBindingsById = vi.fn();
    const input = {
      sttProvider: 'tencent-asr',
      sttAvailableProviders: ['tencent-asr'],
      sttLastValidatedAt: {
        macos: null,
        openai: null,
        'tencent-asr': 1,
        'local-sherpa-onnx': null,
        'aliyun-stt-mock': null,
      },
      selectedSttSource: 'byok',
      selectedSttSecretsProfileId: 'vault-profile',
      selectedSttCredentialId: 'default',
      selectedSttServiceId: 'tencent-sentence',
      selectedSttBindingValidation: 'valid',
      capabilityBindingsById: {
        [sentenceBinding.bindingId]: sentenceBinding,
        [realtimeBinding.bindingId]: realtimeBinding,
      },
      removeCapabilityBindingsById,
      runtimeSttServiceKeys: [],
      credentialsByProvider: {
        'tencent-asr': {
          appId: '1000000000',
          secretId: 'AKID-test',
          secretKey: 'secret-test',
        },
      },
      setRestoredCredentialsByProvider,
      tencentAppId: '1000000000',
      tencentSecretId: 'AKID-test',
      tencentSecretKey: 'secret-test',
      setAvailableProviders: vi.fn(),
      clearCapabilitySelection: vi.fn(),
      setDomainProviderHealth: vi.fn(),
      upsertCapabilityBinding: vi.fn(),
      setSttLastValidatedAt: vi.fn(),
      setTencentAppId: vi.fn(),
      setTencentSecretId: vi.fn(),
      setTencentSecretKey: vi.fn(),
    } satisfies UseSttValidationInput;

    vi.stubGlobal('window', {
      App: {
        byokSecrets: {
          removeCredential: vi.fn(),
        },
      },
    });

    const hook = renderHook(() => useSttValidation(input));
    await act(async () => {
      await hook.result.current.handleSttRemove(
        'tencent-asr',
        'tencent-sentence'
      );
    });

    expect(removeCapabilityBindingsById).toHaveBeenCalledWith([
      sentenceBinding.bindingId,
    ]);
    expect(setRestoredCredentialsByProvider).not.toHaveBeenCalled();
  });
});
