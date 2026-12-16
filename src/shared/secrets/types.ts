// Shared BYOK secrets IPC data contracts (summary-first, no value by default).
export type ByokSecretProviderId = string;

export type ByokSecretCredentialId = string;

/** 中文：凭据管理动作的精确目标，不含密钥或能力选择状态。 */
export type ByokSecretCredentialReference = {
  /** 中文：安全存储中的 Provider。 */
  providerId: ByokSecretProviderId;
  /** 中文：本次操作冻结的安全档案。 */
  secretsProfileId: string;
  /** 中文：档案内唯一凭据身份。 */
  credentialId: ByokSecretCredentialId;
};

/** 中文：安全存储向设置页公开的非敏感凭据摘要；凭据身份统一使用 credentialId。 */
export type ByokSecretCredentialSummary = {
  /** 中文：安全存储中凭据的稳定 ID，不是密钥明文。 */
  credentialId: ByokSecretCredentialId;
  /** 中文：用户为凭据设置的展示别名。 */
  label?: string;
  /** 中文：脱敏后的凭据摘要。 */
  displayMask: string;
  /** 中文：凭据创建时间戳。 */
  createdAt: number;
  /** 中文：凭据最近更新时间戳。 */
  updatedAt: number;
  /** 中文：凭据最近一次验证成功的时间戳。 */
  lastVerifiedAt?: number;
};

export type ByokProfileProviderSnapshot = {
  providerId: ByokSecretProviderId;
  /** 中文：存储层最近使用的稳定凭据 ID。 */
  lastUsedCredentialId: ByokSecretCredentialId | null;
  /** 中文：不含秘密明文的规范凭据摘要列表。 */
  credentialSummaries: ByokSecretCredentialSummary[];
};

export type ByokSecretErrorCode =
  | 'encryption_unavailable'
  | 'invalid_args'
  | 'io_error'
  | 'not_found'
  | 'already_exists';

export type ByokSecretError = {
  code: ByokSecretErrorCode;
  message: string;
};

export type ByokCredentialSaveMeta = {
  /** 中文：能力卡片展示的凭据别名，不用于凭据身份识别。 */
  label?: string;
  /** 中文：最近一次成功验证时间，不包含密钥内容。 */
  lastVerifiedAt?: number;
};

/** 中文：Preload 按 Provider 凭据声明投影的运行时认证材料。 */
export type ByokRuntimeCredentialPayload = Readonly<{
  /** 中文：只含 Provider Manifest 声明字段的凭据明文，不跨入 Renderer。 */
  credentialFields: Readonly<Record<string, string>>;
  /** 中文：凭据专属服务地址；旧记录缺失时由安全存储一次性迁入。 */
  baseUrl: string;
}>;
