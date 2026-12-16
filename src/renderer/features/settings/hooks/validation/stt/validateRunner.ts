// Validation runner helpers for useSttValidation.
import type { Dispatch, SetStateAction } from 'react';
import { createValidProviderHealth } from 'renderer/application/domain/providers/providerHealthState';
import type { AppErrorCode } from 'shared/appError';
import {
  type CapabilityBinding,
  createCapabilityBindingId,
} from 'shared/capabilities/capabilitySelection';
import type { SttProviderId } from 'shared/stt/types';

import type {
  SttValidationPersistenceOptions,
  SttValidationProvider,
  SttValidationState,
} from '../shared/useSttValidation.types';

type SttServiceValidationResult = {
  /** 中文：该 Service 的独立凭证校验是否通过。 */
  ok: boolean;
  /** 中文：该 Service 的稳定错误码。 */
  errorCode?: AppErrorCode;
  /** 中文：该 Service 的具体诊断原因。 */
  errorReason?: string;
};

type PersistedSttCredential = {
  /** 中文：是否已经把凭据写入安全存储。 */
  ok: boolean;
  /** 中文：安全存储实际档案 ID，与展示档案 ID 分离。 */
  secretsProfileId?: string;
  /** 中文：安全存储实际凭据 ID。 */
  credentialId?: string;
  /** 中文：写入失败时的内部错误码。 */
  code?: string;
};

export const createHandleSttValidate = (input: {
  sttAvailableProviders: SttProviderId[];
  /** 中文：按声明顺序独立验证一个 Provider 的全部 BYOK Service。 */
  validateSttProviderServices: (
    providerId: SttProviderId,
    /** 中文：本次表单提交的显式凭据；用于隔离不同凭据档案。 */
    credentials?: Readonly<Record<string, unknown>>
  ) => Promise<Record<string, SttServiceValidationResult>>;
  /** 中文：验证成功后持久化 Provider 凭据；失败时不得发布可用状态。 */
  persistValidatedProvider?: (
    /** 中文：本次验证通过的 STT Provider 标识。 */
    providerId: SttProviderId,
    /** 中文：本次验证对应的用户凭据档案信息。 */
    options?: SttValidationPersistenceOptions
  ) => Promise<PersistedSttCredential>;
  /** 中文：把每个验证成功的 Provider Service 发布为独立能力绑定。 */
  upsertCapabilityBinding: (binding: CapabilityBinding) => void;
  /** 中文：把校验结果写回能力域的可用 Provider 列表。 */
  setAvailableProviders: (providers: SttProviderId[]) => void;
  /** 中文：验证成功后发布公共 Provider 健康状态，供路由边界使用。 */
  setDomainProviderHealth: (
    domain: 'stt',
    providerId: SttProviderId,
    value: ReturnType<typeof createValidProviderHealth>
  ) => void;
  setSttValidationState: Dispatch<SetStateAction<SttValidationState>>;
}) => {
  const runWithProvider = async (
    providerId: SttProviderId,
    persistenceOptions?: SttValidationPersistenceOptions
  ): Promise<{
    ok: boolean;
    errorCode?: AppErrorCode;
    errorReason?: string;
  }> => {
    input.setSttValidationState(state => ({
      ...state,
      validation: {
        ...state.validation,
        [providerId]: { status: 'validating' },
      },
    }));
    const serviceResults = await input.validateSttProviderServices(
      providerId,
      persistenceOptions?.credentialValues
    );
    const validServiceIds = Object.entries(serviceResults)
      .filter(([, result]) => result.ok)
      .map(([serviceId]) => serviceId);
    const firstFailure = Object.values(serviceResults).find(
      result => !result.ok
    );
    const result =
      validServiceIds.length > 0
        ? { ok: true as const }
        : {
            ok: false as const,
            errorCode: firstFailure?.errorCode ?? 'provider_not_configured',
            errorReason: firstFailure?.errorReason,
          };
    if (result.ok) {
      const persisted = await input.persistValidatedProvider?.(
        providerId,
        persistenceOptions
      );
      if (persisted && !persisted.ok) {
        input.setSttValidationState(state => ({
          ...state,
          validation: {
            ...state.validation,
            [providerId]: {
              status: 'error',
              errorCode: 'retryable',
              errorReason: 'credential_persist_failed',
            },
          },
        }));
        return {
          ok: false,
          errorCode: 'retryable',
          errorReason: 'credential_persist_failed',
        };
      }
      const credentialId =
        persisted?.credentialId ?? persistenceOptions?.credentialId;
      const secretsProfileId =
        persisted?.secretsProfileId ?? persistenceOptions?.secretsProfileId;
      if (!credentialId?.trim() || !secretsProfileId?.trim()) {
        input.setSttValidationState(state => ({
          ...state,
          validation: {
            ...state.validation,
            [providerId]: {
              status: 'error',
              errorCode: 'provider_not_configured',
              errorReason: 'frozen_credential_reference_missing',
            },
          },
        }));
        return {
          ok: false,
          errorCode: 'provider_not_configured',
          errorReason: 'frozen_credential_reference_missing',
        };
      }
      for (const [serviceId, serviceResult] of Object.entries(serviceResults)) {
        const bindingId = createCapabilityBindingId({
          domain: 'stt',
          providerId,
          serviceId,
          source: 'byok',
          secretsProfileId,
          credentialId,
        });
        input.upsertCapabilityBinding({
          /** 中文：完整 Provider + Service + 凭据组合的稳定 ID。 */
          bindingId,
          /** 中文：该绑定属于 STT 能力域。 */
          domain: 'stt',
          /** 中文：绑定所属 Provider。 */
          providerId,
          /** 中文：每个 Service 独立保存验证事实，失败项不会覆盖成功项。 */
          serviceId,
          /** 中文：绑定来源固定为用户自有 BYOK。 */
          source: 'byok',
          /** 中文：多个 Service 共享档案引用，但验证状态独立。 */
          secretsProfileId,
          credentialId,
          /** 中文：绑定状态严格来自当前 Service 的独立验证结果。 */
          validation: serviceResult.ok ? 'valid' : 'invalid',
          ...(serviceResult.errorReason
            ? { validationReason: serviceResult.errorReason }
            : {}),
        });
      }
      // 中文：验证成功的统一结果必须清除旧 invalid，否则请求路由仍会拒绝 Provider。
      input.setDomainProviderHealth(
        'stt',
        providerId,
        createValidProviderHealth('byok')
      );
      input.setAvailableProviders(
        Array.from(new Set([...input.sttAvailableProviders, providerId]))
      );
      input.setSttValidationState(state => ({
        ...state,
        validation: {
          ...state.validation,
          [providerId]: { status: 'available', errorCode: undefined },
        },
        lastValidatedAt: {
          ...state.lastValidatedAt,
          [providerId]: Date.now(),
        },
      }));
      return { ok: true };
    }
    input.setSttValidationState(state => ({
      ...state,
      validation: {
        ...state.validation,
        [providerId]: {
          status: 'error',
          errorCode: result.errorCode ?? 'retryable',
          errorReason: result.errorReason,
        },
      },
    }));
    return {
      ok: false,
      errorCode: result.errorCode ?? 'retryable',
      errorReason: result.errorReason,
    };
  };

  const runCurrentSelection = async (
    sttValidationProvider: SttValidationProvider,
    /** 中文：当前正式 Binding 冻结的凭据引用；重验不得重新猜档案。 */
    persistenceOptions?: Pick<
      SttValidationPersistenceOptions,
      'secretsProfileId' | 'credentialId'
    >
  ): Promise<{
    ok: boolean;
    errorCode?: AppErrorCode;
    errorReason?: string;
  }> => {
    if (sttValidationProvider === 'none') {
      return { ok: false, errorCode: 'provider_not_configured' };
    }
    return runWithProvider(sttValidationProvider, persistenceOptions);
  };

  return {
    runWithProvider,
    runCurrentSelection,
  };
};
