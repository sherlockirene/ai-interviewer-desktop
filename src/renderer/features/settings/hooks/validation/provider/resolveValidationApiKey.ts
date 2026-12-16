import {
  type ByokApiKeyReader,
  resolveByokApiKey,
  resolveByokCredentialReference,
} from 'renderer/application/domain/providers/byokCredentialResolver';
import type { CapabilityBinding } from 'shared/capabilities/capabilitySelection';

/** 中文：设置页验证所需的临时 API Key 结果；明文只供当前验证调用使用。 */
export type ValidationApiKeyResolution =
  | { status: 'resolved'; apiKey: string }
  | { status: 'invalid_frozen_binding' }
  | { status: 'missing_credential' };

/** 中文：为一次设置页 Provider 验证选择 API Key；不得写入全局 Store。 */
export const resolveValidationApiKey = async (input: {
  /** 中文：本次验证的 AI Provider。 */
  providerId: string;
  /** 中文：正式选择或验证动作确定的资源来源。 */
  source: 'byok' | 'server';
  /** 中文：Provider 是否要求必须提供 API Key。 */
  required: boolean;
  /** 中文：表单显式传入的 API Key；present 区分未提供与主动清空。 */
  explicitApiKey?: { present: boolean; value?: string };
  /** 中文：当前 AI 正式选择对应的 Binding；未选中时为空。 */
  selectedBinding?: Pick<
    CapabilityBinding,
    'domain' | 'providerId' | 'source' | 'secretsProfileId' | 'credentialId'
  > | null;
  /** 中文：非活动 Provider 使用的当前 BYOK 凭据档案。 */
  activeProfileId?: string | null;
  /** 中文：从系统安全凭据仓库读取密钥的只读接口。 */
  api?: ByokApiKeyReader;
}): Promise<ValidationApiKeyResolution> => {
  if (input.source === 'server') {
    return { status: 'resolved', apiKey: '' };
  }

  const explicitApiKey = input.explicitApiKey;
  if (explicitApiKey?.present) {
    return { status: 'resolved', apiKey: explicitApiKey.value ?? '' };
  }
  const reference = resolveByokCredentialReference({
    providerId: input.providerId,
    activeProfileId: input.activeProfileId,
    selectedBinding: input.selectedBinding,
  });
  if (reference.status === 'invalid_frozen_binding') {
    return reference;
  }

  const apiKey = input.api
    ? await resolveByokApiKey({
        providerId: input.providerId,
        profileId: reference.profileId,
        credentialId:
          reference.status === 'frozen' ? reference.credentialId : undefined,
        api: input.api,
      })
    : null;
  if (!apiKey && input.required) {
    return { status: 'missing_credential' };
  }
  return { status: 'resolved', apiKey: apiKey ?? '' };
};
