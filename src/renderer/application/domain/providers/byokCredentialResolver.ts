import type { CapabilityBinding } from 'shared/capabilities/capabilitySelection';

/** 中文：仅声明 BYOK API Key 恢复所需的安全存储只读操作。 */
export type ByokApiKeyReader = {
  /** 中文：读取指定档案中最近选择的凭据 ID，不返回密钥明文。 */
  getLastUsedCredentialId: (
    /** 中文：凭据所属 Provider。 */
    providerId: string,
    /** 中文：BYOK 凭据所属档案。 */
    profileId: string
  ) => Promise<string | null>;
  /** 中文：按凭据 ID 读取指定字段的密钥明文，仅用于当前请求局部变量。 */
  revealCredentialField: (
    /** 中文：凭据所属 Provider。 */
    providerId: string,
    /** 中文：被冻结或最近选择的凭据 ID。 */
    credentialId: string,
    /** 中文：安全存储中要读取的凭据字段。 */
    field: string,
    /** 中文：BYOK 凭据所属档案。 */
    profileId: string
  ) => Promise<{ value: string }>;
};

/** 中文：设置恢复正式 BYOK 路由时，只读取当前档案最近选择的非敏感凭据 ID。 */
export type ResolveByokCredentialIdFn = (input: {
  /** 中文：待恢复 BYOK 能力所属 Provider。 */
  providerId: string;
  /** 中文：设置页当前选择的 BYOK 凭据档案。 */
  profileId: string;
}) => Promise<string | null>;

/** 中文：解析后的 BYOK 凭据引用，不包含密钥明文。 */
export type ByokCredentialReferenceResult =
  | {
      /** 中文：正式 AI/Embedding Binding 已冻结档案和具体凭据。 */
      status: 'frozen';
      /** 中文：正式 Binding 冻结的凭据档案 ID。 */
      profileId: string;
      /** 中文：正式 Binding 冻结的凭据 ID。 */
      credentialId: string;
    }
  | {
      /** 中文：非活动 Provider 使用当前档案，并由安全存储选择最近凭据。 */
      status: 'profile';
      /** 中文：当前设置选中的凭据档案 ID。 */
      profileId: string;
    }
  | {
      /** 中文：活动 BYOK Binding 缺少冻结引用，禁止回退到其他凭据。 */
      status: 'invalid_frozen_binding';
    };

/** 中文：为设置验证和目录刷新统一确定应读取的 BYOK 凭据引用。 */
export const resolveByokCredentialReference = (input: {
  /** 中文：本次验证或刷新目录的能力 Provider。 */
  providerId: string;
  /** 中文：非活动 Provider 使用的当前凭据档案 ID。 */
  activeProfileId?: string | null;
  /** 中文：当前能力域正式选择对应的 Binding；未选择时为空。 */
  selectedBinding?: Pick<
    CapabilityBinding,
    'domain' | 'providerId' | 'source' | 'secretsProfileId' | 'credentialId'
  > | null;
}): ByokCredentialReferenceResult => {
  const binding = input.selectedBinding;
  if (
    (binding?.domain === 'ai' || binding?.domain === 'embedding') &&
    binding.providerId === input.providerId &&
    binding.source === 'byok'
  ) {
    const profileId = binding.secretsProfileId?.trim();
    const credentialId = binding.credentialId?.trim();
    if (!profileId || !credentialId) {
      return { status: 'invalid_frozen_binding' };
    }
    return { status: 'frozen', profileId, credentialId };
  }

  return {
    status: 'profile',
    profileId: input.activeProfileId?.trim() || 'default',
  };
};

/** 中文：从安全凭据仓库恢复一个 Provider 的 API Key，不读写全局设置。 */
export const resolveByokApiKey = async (input: {
  /** 中文：需要验证或刷新目录的 Provider。 */
  providerId: string;
  /** 中文：凭据所在档案；由正式 Binding 或当前设置档案提供。 */
  profileId: string;
  /** 中文：正式 Binding 冻结的凭据 ID；缺省时查询该档案最近使用的 ID。 */
  credentialId?: string;
  /** 中文：安全存储只读接口，便于运行时注入和自动化测试。 */
  api: ByokApiKeyReader;
}): Promise<string | null> => {
  const profileId = input.profileId.trim();
  if (!profileId) {
    return null;
  }

  try {
    const credentialId =
      input.credentialId?.trim() ||
      (
        await input.api.getLastUsedCredentialId(input.providerId, profileId)
      )?.trim();
    if (!credentialId) {
      return null;
    }
    const result = await input.api.revealCredentialField(
      input.providerId,
      credentialId,
      'apiKey',
      profileId
    );
    const value = result.value.trim();
    return value || null;
  } catch {
    // 中文：安全存储缺项或读取失败时不尝试其他档案/凭据，交给调用方失败关闭。
    return null;
  }
};
