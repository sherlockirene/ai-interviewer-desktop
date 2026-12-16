import type { CapabilityBinding } from 'shared/capabilities/capabilitySelection';
import { STT_PROVIDER_CAPABILITIES } from 'shared/stt/providerCapabilities';
// Derived state builders for STT validation provider and source models.
import type { SttProviderId } from 'shared/stt/types';

import type {
  SttValidationProvider,
  SttValidationState,
} from '../hooks/validation/shared/useSttValidation.types';

export const resolveInitialValidationProvider = (
  sttProvider: SttProviderId | null
): SttValidationProvider => {
  if (!sttProvider) {
    return 'none';
  }
  const capability = STT_PROVIDER_CAPABILITIES[sttProvider];
  return capability?.services.some(service =>
    service.supportedSources.includes('byok')
  )
    ? sttProvider
    : 'none';
};

export const buildValidationStateFromAvailableProviders = (
  state: SttValidationState,
  sttAvailableProviders: SttProviderId[]
): SttValidationState['validation'] => {
  const validation = Object.fromEntries(
    (Object.keys(STT_PROVIDER_CAPABILITIES) as SttProviderId[]).map(
      providerId => {
        const current = state.validation[providerId] ?? { status: 'idle' };
        const shouldPreserveCurrent =
          current.status === 'validating' || current.status === 'error';
        return [
          providerId,
          shouldPreserveCurrent
            ? current
            : sttAvailableProviders.includes(providerId)
              ? { status: 'available' as const }
              : { status: 'idle' as const },
        ];
      }
    )
  ) as SttValidationState['validation'];
  return validation;
};

export const resolveActiveSttValidation = (
  sttValidationProvider: SttValidationProvider,
  sttValidationState: SttValidationState
) => {
  return sttValidationProvider === 'none'
    ? { status: 'idle' as const, errorCode: undefined }
    : (sttValidationState.validation[sttValidationProvider] ?? {
        status: 'idle' as const,
        errorCode: undefined,
      });
};

export const hasTencentByokCredentials = (input: {
  /** 中文：Tencent BYOK SecretId；仅用于判断是否已配置，不返回明文。 */
  secretId?: string | null;
  /** 中文：Tencent BYOK SecretKey；仅用于判断是否已配置，不返回明文。 */
  secretKey?: string | null;
}): boolean =>
  Boolean(input.secretId?.trim().length && input.secretKey?.trim().length);

/** 中文：生成“移除一个 STT Service 的 BYOK”计划，避免误删 Server 或共享凭据。 */
export const resolveSttByokServiceRemovalPlan = (input: {
  /** 中文：设置单例中的完整 Binding 集合，包含其他能力对凭据的引用。 */
  bindings: readonly CapabilityBinding[];
  /** 中文：本次移除操作对应的 STT Provider。 */
  providerId: SttProviderId;
  /** 中文：本次移除操作对应的 Provider 内具体 Service。 */
  serviceId: string;
}): {
  /** 中文：应从正式能力目录中移除的目标 Service BYOK Binding ID。 */
  bindingIdsToRemove: string[];
  /** 中文：删除后不再被剩余 Binding 引用的精确安全凭据。 */
  credentialsToDelete: Array<{
    /** 中文：安全存储凭据所属的 Provider。 */
    providerId: string;
    /** 中文：安全存储中的档案 ID。 */
    secretsProfileId: string;
    /** 中文：安全存储中的凭据 ID。 */
    credentialId: string;
  }>;
  /** 中文：不属于本次删除范围的能力绑定快照。 */
  remainingBindings: CapabilityBinding[];
} => {
  const targetBindings = input.bindings.filter(
    binding =>
      binding.domain === 'stt' &&
      binding.providerId === input.providerId &&
      binding.serviceId === input.serviceId &&
      binding.source === 'byok'
  );
  const bindingIdsToRemove = targetBindings.map(binding => binding.bindingId);
  const bindingIdSet = new Set(bindingIdsToRemove);
  const remainingBindings = input.bindings.filter(
    binding => !bindingIdSet.has(binding.bindingId)
  );
  const targetCredentialKeys = new Map<
    string,
    { providerId: string; secretsProfileId: string; credentialId: string }
  >();
  for (const binding of targetBindings) {
    if (!binding.secretsProfileId || !binding.credentialId) {
      continue;
    }
    const key = [
      binding.providerId,
      binding.secretsProfileId,
      binding.credentialId,
    ].join(':');
    targetCredentialKeys.set(key, {
      providerId: binding.providerId,
      secretsProfileId: binding.secretsProfileId,
      credentialId: binding.credentialId,
    });
  }
  const credentialsToDelete = Array.from(targetCredentialKeys.entries())
    .filter(
      ([key]) =>
        !remainingBindings.some(
          binding =>
            binding.providerId === targetCredentialKeys.get(key)?.providerId &&
            binding.secretsProfileId ===
              targetCredentialKeys.get(key)?.secretsProfileId &&
            binding.credentialId === targetCredentialKeys.get(key)?.credentialId
        )
    )
    .map(([, credential]) => credential);

  return {
    bindingIdsToRemove,
    credentialsToDelete,
    remainingBindings,
  };
};
