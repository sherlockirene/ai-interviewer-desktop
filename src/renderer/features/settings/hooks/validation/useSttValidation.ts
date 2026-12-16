// useSttValidation centralizes STT provider validation state.
import { useEffect, useState } from 'react';

import type { CapabilityBinding } from 'shared/capabilities/capabilitySelection';
import {
  STT_PROVIDER_CAPABILITIES,
  getSttCredentialRestoreFields,
} from 'shared/stt/providerCapabilities';
import type { SttProviderId } from 'shared/stt/types';

import {
  cacheValidatedSttCredentialSnapshot,
  removeValidatedSttCredentialSnapshot,
  restoreValidatedSttCredentials,
} from 'renderer/application/runtime/bootstrap/sttCredentialRuntime';
import { resolveSttCredentialAdapter } from 'renderer/features/settings/utils/sttCredentialAdapters';
import { createSttValidator } from 'renderer/features/settings/utils/sttValidation';
import {
  resolveActiveSttValidation,
  resolveInitialValidationProvider,
  resolveSttByokServiceRemovalPlan,
} from 'renderer/features/settings/utils/sttValidationDerived';
import { persistByokSecretAfterValidation } from './provider/byokSecretsPersistence';
import { useProviderSpeechPermissionGate } from './shared/useProviderSpeechPermissionGate';
import type {
  SttValidationProvider,
  SttValidationResult,
  SttValidationState,
  UseSttValidationInput,
} from './shared/useSttValidation.types';
import { useSttValidationEffects } from './stt/useSttValidation.effects';
import { createHandleSttValidate } from './stt/validateRunner';

export type {
  SttValidationProvider,
  SttValidationResult,
  SttValidationState,
  UseSttValidationInput,
} from './shared/useSttValidation.types';

/**
 * Provides STT validation handlers and derived validation state.
 */
export const useSttValidation = (
  input: UseSttValidationInput
): SttValidationResult => {
  const {
    sttProvider,
    sttAvailableProviders,
    sttLastValidatedAt,
    selectedSttSource,
    selectedSttSecretsProfileId,
    selectedSttCredentialId,
    selectedSttServiceId,
    selectedSttBindingValidation,
    capabilityBindingsById,
    removeCapabilityBindingsById,
    runtimeSttServiceKeys,
    credentialsByProvider,
    setRestoredCredentialsByProvider,
    tencentAppId = '',
    tencentSecretId,
    tencentSecretKey,
    setAvailableProviders,
    clearCapabilitySelection,
    setDomainProviderHealth,
    upsertCapabilityBinding,
    setSttLastValidatedAt,
    setTencentAppId,
    setTencentSecretId,
    setTencentSecretKey,
  } = input;
  const isMacPlatform =
    typeof navigator !== 'undefined' &&
    navigator.platform.toLowerCase().includes('mac');
  const [sttValidationProvider, setSttValidationProvider] =
    useState<SttValidationProvider>(
      resolveInitialValidationProvider(sttProvider)
    );
  const {
    macosAuthStatus,
    speechPermissionErrorCode,
    refreshSpeechAuthStatus,
    requestSpeechAuthorization,
  } = useProviderSpeechPermissionGate();
  const [sttValidationState, setSttValidationState] =
    useState<SttValidationState>(() => ({
      validation: Object.fromEntries(
        (Object.keys(STT_PROVIDER_CAPABILITIES) as SttProviderId[]).map(
          providerId => [providerId, { status: 'idle' as const }]
        )
      ) as SttValidationState['validation'],
      lastValidatedAt: sttLastValidatedAt,
    }));
  const sttValidator = createSttValidator({
    credentialsByProvider,
    validateCredentials: async input => {
      const validator = window.App?.stt?.validateCredentials;
      if (!validator) {
        return { ok: false, error: { code: 'provider_not_configured' } };
      }
      return validator(input);
    },
  });

  const refreshMacosAuthStatus = async () => {
    await refreshSpeechAuthStatus();
  };

  const requestMacosAuthorization = async () => {
    await requestSpeechAuthorization();
  };

  const persistValidatedProvider = async (
    providerId: SttProviderId,
    options?: {
      /** 中文：更新既有档案时指定其稳定 ID；新增时由设置层生成。 */
      credentialId?: string;
      /** 中文：本次设置动作的安全存储语义，编辑必须为 update。 */
      operation?: 'create' | 'update';
      /** 中文：编辑目标冻结的安全存储配置档 ID。 */
      secretsProfileId?: string;
      /** 中文：用于区分同一 Provider 多套凭据的展示别名。 */
      credentialLabel?: string;
      /** 中文：当前新增/编辑表单提交的字段值，优先于旧运行时快照。 */
      credentialValues?: Readonly<Record<string, unknown>>;
    }
  ) => {
    const credentialAdapter = resolveSttCredentialAdapter(providerId);
    const credentials = credentialAdapter?.resolveCredentials(
      options?.credentialValues
        ? {
            ...credentialsByProvider,
            [providerId]: options.credentialValues,
          }
        : credentialsByProvider
    );
    if (!credentialAdapter || credentialAdapter.storage !== 'secure') {
      return {
        ok: true,
        secretsProfileId: options?.secretsProfileId,
        credentialId: options?.credentialId,
      } as const;
    }
    if (!credentials) {
      return { ok: false, code: 'empty_secret' } as const;
    }
    const persisted = await persistByokSecretAfterValidation({
      providerId,
      secretPayload: credentialAdapter.toSecretPayload(credentials),
      credentialId: options?.credentialId,
      credentialLabel: options?.credentialLabel,
      operation: options?.operation,
      secretsProfileId: options?.secretsProfileId,
    });
    if (persisted.ok) {
      cacheValidatedSttCredentialSnapshot({
        /** 中文：本次设置验证成功的 STT Provider。 */
        providerId,
        /** 中文：运行时配置必须绑定到本次提交冻结的安全档案。 */
        secretsProfileId: options?.secretsProfileId ?? '',
        /** 中文：运行时配置必须绑定到本次提交冻结的凭据 ID。 */
        credentialId: options?.credentialId ?? '',
        /** 中文：Provider 协议字段只在内存中提供给对应冻结路由。 */
        config: credentials,
      });
    }
    return {
      ...persisted,
      ...(persisted.ok
        ? {
            secretsProfileId: options?.secretsProfileId,
            credentialId: options?.credentialId,
          }
        : {}),
    };
  };

  const sttValidateRunner = createHandleSttValidate({
    sttAvailableProviders,
    validateSttProviderServices: sttValidator.validateServices,
    persistValidatedProvider,
    setAvailableProviders,
    setDomainProviderHealth,
    upsertCapabilityBinding,
    setSttValidationState,
  });

  const handleSttValidate = async () => {
    if (sttValidationProvider === 'none') {
      return;
    }
    await sttValidateRunner.runCurrentSelection(sttValidationProvider, {
      /** 中文：重验必须沿用 Binding 冻结的安全配置档。 */
      secretsProfileId: selectedSttSecretsProfileId ?? undefined,
      /** 中文：重验必须沿用 Binding 冻结的具体凭据。 */
      credentialId: selectedSttCredentialId ?? undefined,
    });
  };

  const handleSttRemove = async (
    /** 中文：待移除 BYOK 凭据的 STT Provider。 */
    providerId: SttProviderId,
    /** 中文：移除只作用于当前 Service，不清理同 Provider 的其他能力。 */
    serviceId: string
  ) => {
    const removalPlan = resolveSttByokServiceRemovalPlan({
      /** 中文：从唯一设置单例读取完整绑定关系，保护其他能力的共享凭据。 */
      bindings: Object.values(capabilityBindingsById),
      /** 中文：按 UI 传入的具体 Provider 定位凭据。 */
      providerId,
      /** 中文：限定本次只移除一个 Service 的 BYOK 接入。 */
      serviceId,
    });
    if (removalPlan.bindingIdsToRemove.length === 0) {
      return;
    }
    const targetBindings = removalPlan.bindingIdsToRemove
      .map(bindingId => capabilityBindingsById[bindingId])
      .filter((binding): binding is CapabilityBinding => Boolean(binding));
    const remainingBindings = removalPlan.remainingBindings;
    const credentialAdapter = resolveSttCredentialAdapter(providerId);
    const byokSecrets = window.App?.byokSecrets;
    const credentialKey = (credential: {
      providerId: string;
      secretsProfileId: string;
      credentialId: string;
    }) =>
      JSON.stringify([
        credential.providerId,
        credential.secretsProfileId,
        credential.credentialId,
      ]);
    const failedCredentialKeys = new Set<string>();

    if (
      credentialAdapter?.storage === 'secure' &&
      removalPlan.credentialsToDelete.length > 0
    ) {
      if (!byokSecrets?.removeCredential) {
        for (const credential of removalPlan.credentialsToDelete) {
          failedCredentialKeys.add(credentialKey(credential));
        }
      } else {
        for (const credential of removalPlan.credentialsToDelete) {
          try {
            await byokSecrets.removeCredential(
              credential.providerId,
              credential.credentialId,
              credential.secretsProfileId
            );
          } catch (error) {
            const alreadyMissing =
              typeof error === 'object' &&
              error !== null &&
              'code' in error &&
              error.code === 'not_found';
            if (!alreadyMissing) {
              // 中文：真实删除错误时保留对应 Binding，避免 UI 与运行时不一致。
              failedCredentialKeys.add(credentialKey(credential));
            }
          }
        }
      }
    }

    const removableBindingIds = targetBindings
      .filter(binding => {
        if (!binding.secretsProfileId || !binding.credentialId) {
          return !failedCredentialKeys.size;
        }
        return !failedCredentialKeys.has(
          credentialKey({
            providerId: binding.providerId,
            secretsProfileId: binding.secretsProfileId,
            credentialId: binding.credentialId,
          })
        );
      })
      .map(binding => binding.bindingId);
    if (removableBindingIds.length === 0) {
      if (failedCredentialKeys.size > 0) {
        throw new Error('stt_byok_credential_remove_failed');
      }
      return;
    }

    const removableBindingIdSet = new Set(removableBindingIds);
    const retainedBindings = Object.values(capabilityBindingsById).filter(
      binding => !removableBindingIdSet.has(binding.bindingId)
    );
    const deletedCredentials = removalPlan.credentialsToDelete.filter(
      credential => !failedCredentialKeys.has(credentialKey(credential))
    );
    const hasRemainingSttBinding = retainedBindings.some(
      binding => binding.domain === 'stt' && binding.providerId === providerId
    );
    if (!hasRemainingSttBinding) {
      setAvailableProviders(
        sttAvailableProviders.filter(item => item !== providerId)
      );
    }

    removeCapabilityBindingsById(removableBindingIds);
    for (const credential of deletedCredentials) {
      removeValidatedSttCredentialSnapshot(credential);
    }

    const removedCredentialKeys = new Set(
      deletedCredentials.map(credentialKey)
    );
    if (
      selectedSttSource === 'byok' &&
      selectedSttSecretsProfileId &&
      selectedSttCredentialId &&
      removedCredentialKeys.has(
        credentialKey({
          providerId,
          secretsProfileId: selectedSttSecretsProfileId,
          credentialId: selectedSttCredentialId,
        })
      )
    ) {
      const currentCredentials = credentialsByProvider[providerId] ?? {};
      setRestoredCredentialsByProvider?.(
        providerId,
        Object.fromEntries(
          Object.keys(currentCredentials).map(field => [field, ''])
        )
      );
    }

    const hasRemainingByokBinding = retainedBindings.some(
      binding =>
        binding.domain === 'stt' &&
        binding.providerId === providerId &&
        binding.source === 'byok'
    );
    if (!hasRemainingByokBinding) {
      setSttValidationState(state => ({
        ...state,
        validation: {
          ...state.validation,
          [providerId]: { status: 'idle' },
        },
        lastValidatedAt: {
          ...state.lastValidatedAt,
          [providerId]: null,
        },
      }));
    }
    if (failedCredentialKeys.size > 0) {
      throw new Error('stt_byok_credential_remove_failed');
    }
  };

  const handleSttValidationProviderChange = (value: SttValidationProvider) => {
    setSttValidationProvider(value);
  };

  useEffect(() => {
    setSttLastValidatedAt(sttValidationState.lastValidatedAt);
  }, [sttValidationState.lastValidatedAt, setSttLastValidatedAt]);

  useSttValidationEffects({
    isMacPlatform,
    sttProvider,
    sttAvailableProviders,
    capabilityBindingsById,
    runtimeSttServiceKeys,
    sttLastValidatedAt: sttValidationState.lastValidatedAt,
    setSttValidationProvider,
    setAvailableProviders,
    clearCapabilitySelection,
    setSttLastValidatedAt,
    setSttValidationState,
    upsertCapabilityBinding,
  });

  const activeSttValidation = resolveActiveSttValidation(
    sttValidationProvider,
    sttValidationState
  );

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      if (
        selectedSttSource !== 'byok' ||
        !selectedSttSecretsProfileId ||
        !selectedSttCredentialId ||
        !selectedSttServiceId
      ) {
        return;
      }
      const snapshot = sttProvider
        ? await restoreValidatedSttCredentials({
            /** 中文：恢复当前正式选择的 STT Provider，不按厂商猜测。 */
            providerId: sttProvider,
            /** 中文：只允许从正式 Binding 派生出的 BYOK 来源恢复凭据。 */
            source: selectedSttSource ?? undefined,
            /** 中文：只恢复当前正式 Binding 冻结的安全档案。 */
            secretsProfileId: selectedSttSecretsProfileId,
            /** 中文：只恢复当前正式 Binding 冻结的具体凭据。 */
            credentialId: selectedSttCredentialId,
            /** 中文：凭据恢复只信任当前具体 Service Binding 的验证事实。 */
            bindingValidation: selectedSttBindingValidation ?? undefined,
            /** 中文：必需字段由当前冻结的 Service 能力声明推导。 */
            requiredFields: getSttCredentialRestoreFields(
              sttProvider,
              selectedSttServiceId
            ),
          })
        : null;
      if (cancelled || !snapshot) {
        return;
      }
      setRestoredCredentialsByProvider?.(snapshot.providerId, snapshot.config);
    })();
    return () => {
      cancelled = true;
    };
  }, [
    sttProvider,
    selectedSttSource,
    selectedSttSecretsProfileId,
    selectedSttCredentialId,
    selectedSttServiceId,
    selectedSttBindingValidation,
    setRestoredCredentialsByProvider,
    sttValidationState.lastValidatedAt,
  ]);

  return {
    sttValidationProvider,
    sttValidationState,
    activeSttValidation,
    handleSttValidate,
    validateSttProviderById: (providerId, options) =>
      sttValidateRunner.runWithProvider(providerId, options),
    handleSttRemove,
    handleSttValidationProviderChange,
    tencentAppId,
    tencentSecretId,
    tencentSecretKey,
    handleTencentAppIdChange: setTencentAppId,
    handleTencentSecretIdChange: setTencentSecretId,
    handleTencentSecretKeyChange: setTencentSecretKey,
    macosAuthStatus,
    macosAuthErrorCode: speechPermissionErrorCode,
    refreshMacosAuthStatus,
    requestMacosAuthorization,
  };
};
