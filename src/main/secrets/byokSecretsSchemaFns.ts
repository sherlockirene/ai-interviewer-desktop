import { normalizeAiProviderId } from 'shared/ai/providerId';
// Schema normalization/migration functions for BYOK secret state.
import { resolveLegacyValueField } from 'shared/secrets/providerCredentialSchema';
import type {
  ByokCredentialRecord,
  ByokProfileRecord,
  ByokProviderRecord,
  ByokSecretsStateV1,
  ByokSecretsStateV3,
} from './byokSecretsTypes';
export const DEFAULT_BYOK_PROFILE_ID = 'default';
export const BYOK_SECRETS_FILE = 'byok.secrets.secure';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

const normalizeProviderId = (providerId: string): string =>
  normalizeAiProviderId(providerId) ?? providerId;

export const createDefaultByokSecretsState = (): ByokSecretsStateV3 => ({
  schemaVersion: 3,
  profiles: {
    [DEFAULT_BYOK_PROFILE_ID]: {
      providers: {},
    },
  },
});

const normalizeCredentialPayload = (
  value: unknown
): Record<string, string> | null => {
  if (!isRecord(value)) {
    return null;
  }
  const payload: Record<string, string> = {};
  for (const [field, fieldValue] of Object.entries(value)) {
    if (typeof fieldValue !== 'string') {
      continue;
    }
    payload[field] = fieldValue;
  }
  if (Object.keys(payload).length === 0) {
    return null;
  }
  return payload;
};

const normalizeByokCredentialRecord = (
  value: unknown
): ByokCredentialRecord | null => {
  if (!isRecord(value)) {
    return null;
  }
  const payload = normalizeCredentialPayload(value.payload);
  if (
    !payload ||
    typeof value.createdAt !== 'number' ||
    typeof value.updatedAt !== 'number'
  ) {
    return null;
  }
  return {
    payload,
    label: typeof value.label === 'string' ? value.label : undefined,
    createdAt: value.createdAt,
    updatedAt: value.updatedAt,
    lastVerifiedAt:
      typeof value.lastVerifiedAt === 'number'
        ? value.lastVerifiedAt
        : undefined,
  };
};

const normalizeByokProviderRecord = (
  value: unknown
): ByokProviderRecord | null => {
  if (!isRecord(value)) {
    return null;
  }
  const byokCredentialsRaw = isRecord(value.byokCredentials)
    ? value.byokCredentials
    : {};
  const byokCredentials: ByokProviderRecord['byokCredentials'] = {};
  for (const [credentialId, credentialValue] of Object.entries(
    byokCredentialsRaw
  )) {
    const normalized = normalizeByokCredentialRecord(credentialValue);
    if (normalized) {
      byokCredentials[credentialId] = normalized;
    }
  }
  return {
    byokCredentials,
    lastUsedCredentialId:
      typeof value.lastUsedCredentialId === 'string'
        ? value.lastUsedCredentialId
        : undefined,
  };
};

const normalizeByokProfileRecord = (
  value: unknown
): ByokProfileRecord | null => {
  if (!isRecord(value)) {
    return null;
  }
  const providersRaw = isRecord(value.providers) ? value.providers : {};
  const providers: ByokProfileRecord['providers'] = {};
  for (const [providerId, providerValue] of Object.entries(providersRaw)) {
    const normalized = normalizeByokProviderRecord(providerValue);
    if (normalized) {
      const normalizedProviderId = normalizeProviderId(providerId);
      const existing = providers[normalizedProviderId];
      if (existing) {
        providers[normalizedProviderId] = {
          byokCredentials: {
            ...existing.byokCredentials,
            ...normalized.byokCredentials,
          },
          lastUsedCredentialId:
            normalized.lastUsedCredentialId ?? existing.lastUsedCredentialId,
        };
      } else {
        providers[normalizedProviderId] = normalized;
      }
    }
  }
  return { providers };
};

const migrateV1ProviderRecord = (
  providerId: string,
  value: unknown
): ByokProviderRecord => {
  if (!isRecord(value)) {
    return { byokCredentials: {} };
  }
  const byokKeysRaw = isRecord(value.byokKeys) ? value.byokKeys : {};
  const byokCredentials: ByokProviderRecord['byokCredentials'] = {};
  const legacyField = resolveLegacyValueField(providerId);
  for (const [keyId, keyValue] of Object.entries(byokKeysRaw)) {
    if (!isRecord(keyValue)) {
      continue;
    }
    if (
      typeof keyValue.value !== 'string' ||
      typeof keyValue.createdAt !== 'number' ||
      typeof keyValue.updatedAt !== 'number'
    ) {
      continue;
    }
    byokCredentials[keyId] = {
      payload: {
        [legacyField]: keyValue.value,
      },
      label: typeof keyValue.label === 'string' ? keyValue.label : undefined,
      createdAt: keyValue.createdAt,
      updatedAt: keyValue.updatedAt,
      lastVerifiedAt:
        typeof keyValue.lastVerifiedAt === 'number'
          ? keyValue.lastVerifiedAt
          : undefined,
    };
  }
  const lastUsedCredentialId =
    typeof value.lastUsedKeyId === 'string' ? value.lastUsedKeyId : undefined;
  return {
    byokCredentials,
    lastUsedCredentialId,
  };
};

const migrateV1ToV3 = (raw: ByokSecretsStateV1): ByokSecretsStateV3 => {
  const profiles: ByokSecretsStateV3['profiles'] = {};
  const rawProfiles = isRecord(raw.profiles) ? raw.profiles : {};
  for (const [profileId, profileValue] of Object.entries(rawProfiles)) {
    if (!isRecord(profileValue)) {
      continue;
    }
    const rawProviders = isRecord(profileValue.providers)
      ? profileValue.providers
      : {};
    const providers: ByokProfileRecord['providers'] = {};
    for (const [providerId, providerValue] of Object.entries(rawProviders)) {
      const normalizedProviderId = normalizeProviderId(providerId);
      const normalized = migrateV1ProviderRecord(
        normalizedProviderId,
        providerValue
      );
      const existing = providers[normalizedProviderId];
      if (existing) {
        providers[normalizedProviderId] = {
          byokCredentials: {
            ...existing.byokCredentials,
            ...normalized.byokCredentials,
          },
          lastUsedCredentialId:
            normalized.lastUsedCredentialId ?? existing.lastUsedCredentialId,
        };
      } else {
        providers[normalizedProviderId] = normalized;
      }
    }
    profiles[profileId] = { providers };
  }
  if (!profiles[DEFAULT_BYOK_PROFILE_ID]) {
    profiles[DEFAULT_BYOK_PROFILE_ID] = { providers: {} };
  }
  return { schemaVersion: 3, profiles };
};

const normalizeProfileState = (
  raw: Record<string, unknown>
): ByokSecretsStateV3 => {
  const profilesRaw = isRecord(raw.profiles) ? raw.profiles : {};
  const profiles: ByokSecretsStateV3['profiles'] = {};
  for (const [profileId, profileValue] of Object.entries(profilesRaw)) {
    const normalized = normalizeByokProfileRecord(profileValue);
    if (normalized) {
      profiles[profileId] = normalized;
    }
  }
  if (!profiles[DEFAULT_BYOK_PROFILE_ID]) {
    profiles[DEFAULT_BYOK_PROFILE_ID] = { providers: {} };
  }
  return { schemaVersion: 3, profiles };
};

// 中文注释：统一将 v1/v2/损坏数据都收敛为当前 v3 结构，避免读盘失败影响流程。
export const normalizeByokSecretsState = (raw: unknown): ByokSecretsStateV3 => {
  if (!isRecord(raw)) {
    return createDefaultByokSecretsState();
  }
  if (raw.schemaVersion === 3 || raw.schemaVersion === 2) {
    return normalizeProfileState(raw);
  }
  if (raw.version === 1) {
    return migrateV1ToV3(raw as ByokSecretsStateV1);
  }
  return createDefaultByokSecretsState();
};
