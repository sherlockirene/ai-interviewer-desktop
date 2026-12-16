// IPC channel constants for BYOK secure secrets operations.
export const BYOK_SECRETS_IPC_CHANNELS = {
  listCredentialSummaries: 'byok-secrets:list-credential-summaries',
  createCredentialPayload: 'byok-secrets:create-credential-payload',
  updateCredentialPayload: 'byok-secrets:update-credential-payload',
  removeCredential: 'byok-secrets:remove-credential',
  revealCredentialField: 'byok-secrets:reveal-credential-field',
  readDefaultCredentialValue: 'byok-secrets:read-default-credential-value',
  getLastUsedCredentialId: 'byok-secrets:get-last-used-credential-id',
  setLastUsedCredentialId: 'byok-secrets:set-last-used-credential-id',
  resolveAiRuntimeCredential: 'byok-secrets:resolve-ai-runtime-credential',
  resolveProviderRuntimeCredential:
    'byok-secrets:resolve-provider-runtime-credential',
  listProfileProviderSnapshots: 'byok-secrets:list-profile-provider-snapshots',
  listProfiles: 'byok-secrets:list-profiles',
  createProfile: 'byok-secrets:create-profile',
  renameProfile: 'byok-secrets:rename-profile',
  deleteProfile: 'byok-secrets:delete-profile',
} as const;
