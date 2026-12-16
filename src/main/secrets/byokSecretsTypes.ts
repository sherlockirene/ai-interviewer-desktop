// BYOK secrets store shared types.
export type ByokProviderId = string;
export type ByokProfileId = string;
export type ByokKeyId = string;
export type ByokCredentialId = string;
export type ByokCredentialField = string;

export type ByokSecretsStoreErrorCode =
  | 'encryption_unavailable'
  | 'invalid_args'
  | 'io_error'
  | 'not_found'
  | 'already_exists';

export type ByokCredentialPayload = Record<ByokCredentialField, string>;

export type ByokCredentialRecord = {
  payload: ByokCredentialPayload;
  label?: string;
  createdAt: number;
  updatedAt: number;
  lastVerifiedAt?: number;
};

export type ByokProviderRecord = {
  byokCredentials: Record<ByokCredentialId, ByokCredentialRecord>;
  lastUsedCredentialId?: ByokCredentialId;
};

export type ByokProfileRecord = {
  providers: Record<ByokProviderId, ByokProviderRecord>;
};

/** 中文：当前安全库格式只保存档案与凭据，不记录 UI 活动档案。 */
export type ByokSecretsStateV3 = {
  /** 中文：安全库数据结构版本。 */
  schemaVersion: 3;
  /** 中文：凭据档案内容；活动档案只由设置 Store 决定。 */
  profiles: Record<ByokProfileId, ByokProfileRecord>;
};

/** 中文：旧版单 Key 安全库格式；迁移时忽略活动档案字段。 */
export type ByokSecretsStateV1 = {
  version: 1;
  activeProfileId: ByokProfileId;
  profiles: Record<
    ByokProfileId,
    {
      providers: Record<
        ByokProviderId,
        {
          byokKeys: Record<
            ByokKeyId,
            {
              value: string;
              label?: string;
              createdAt: number;
              updatedAt: number;
              lastVerifiedAt?: number;
            }
          >;
          lastUsedKeyId?: ByokKeyId;
        }
      >;
    }
  >;
};
