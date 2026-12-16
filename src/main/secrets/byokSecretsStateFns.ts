import type { ByokSecretCredentialSummary } from 'shared/secrets/types';
import { buildCredentialDisplayMask } from './byokSecretsMaskFns';

// Pure state-manipulation helpers for BYOK secret tree.
import type {
  ByokProfileRecord,
  ByokProviderRecord,
  ByokSecretsStateV3,
} from './byokSecretsTypes';

export const ensureByokProfile = (
  state: ByokSecretsStateV3,
  profileId: string
): ByokProfileRecord => {
  const existing = state.profiles[profileId];
  if (existing) {
    return existing;
  }
  const created: ByokProfileRecord = { providers: {} };
  state.profiles[profileId] = created;
  return created;
};

export const ensureByokProvider = (
  profile: ByokProfileRecord,
  providerId: string
): ByokProviderRecord => {
  const existing = profile.providers[providerId];
  if (existing) {
    return existing;
  }
  const created: ByokProviderRecord = { byokCredentials: {} };
  profile.providers[providerId] = created;
  return created;
};

export const listByokCredentialSummariesFromProvider = (
  providerId: string,
  provider: ByokProviderRecord
): ByokSecretCredentialSummary[] => {
  const result: ByokSecretCredentialSummary[] = [];
  for (const [credentialId, credential] of Object.entries(
    provider.byokCredentials
  )) {
    result.push({
      credentialId,
      label: credential.label,
      displayMask: buildCredentialDisplayMask({
        providerId,
        payload: credential.payload,
      }),
      createdAt: credential.createdAt,
      updatedAt: credential.updatedAt,
      lastVerifiedAt: credential.lastVerifiedAt,
    });
  }
  result.sort((a, b) => b.updatedAt - a.updatedAt);
  return result;
};
