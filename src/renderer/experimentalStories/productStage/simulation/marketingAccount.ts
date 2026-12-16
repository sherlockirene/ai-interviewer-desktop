// 官网演示账户与凭据档案；不保存输入的密码、密钥，不访问安全存储或账户服务。
import type { PreloadAPI } from 'preload/api';
import type { AuthSessionSnapshot } from 'shared/auth/types';
import type { ByokProfileProviderSnapshot } from 'shared/secrets/types';

const demoValue = 'marketing-offline-demo';
/** 创建当前页面独占的演示账户和脱敏凭据目录。 */
export async function createMarketingAccount(base: PreloadAPI) {
  const profiles = new Map<string, ByokProfileProviderSnapshot[]>([
    ['default', await base.byokSecrets.listProfileProviderSnapshots('default')],
  ]);
  for (const snapshot of profiles.get('default') ?? [])
    for (const summary of snapshot.credentialSummaries)
      summary.label = '官网演示 · DashScope';
  let session: AuthSessionSnapshot = {
    status: 'authenticated',
    userId: 'marketing-demo',
    sessionId: 'marketing-demo-session',
    deviceId: 'marketing-demo-device',
    accessTokenExpiresAt: Date.now() + 86400000,
    lastAuthAt: Date.now(),
  };
  const authenticated = structuredClone(session);
  const logout = () => {
    session = {
      status: 'anonymous',
      userId: null,
      sessionId: null,
      deviceId: null,
      accessTokenExpiresAt: null,
      lastAuthAt: null,
    };
  };
  const auth: PreloadAPI['auth'] = {
    ...base.auth,
    getSessionSnapshot: async () => ({ ...session }),
    loginPassword: async () => {
      session = { ...authenticated };
      return { ...session };
    },
    refreshSession: async () => ({ ...session }),
    logout: async () => {
      logout();
      return { ok: true };
    },
    clearSession: async () => {
      logout();
    },
    getProfile: async () => ({
      userId: 'marketing-demo',
      email: 'demo@interviewpod.example',
      planId: 'pro',
      isBanned: false,
      bannedAt: null,
      banReason: null,
      balance: 100,
      recentLedger: [],
    }),
    completeOnboarding: async () => ({
      granted: true,
      amount: 20,
      balance: 100,
    }),
    removeRecentCredential: async () => undefined,
  };
  const getSnapshot = (providerId: string, profileId: string) => {
    const entries = profiles.get(profileId) ?? [];
    let snapshot = entries.find(item => item.providerId === providerId);
    if (!snapshot) {
      snapshot = {
        providerId,
        lastUsedCredentialId: null,
        credentialSummaries: [],
      };
      entries.push(snapshot);
      profiles.set(profileId, entries);
    }
    return snapshot;
  };
  const save: PreloadAPI['byokSecrets']['createCredentialPayload'] = async (
    provider,
    id,
    _payload,
    meta,
    profile
  ) => {
    const snapshot = getSnapshot(provider, profile);
    snapshot.credentialSummaries = snapshot.credentialSummaries.filter(
      item => item.credentialId !== id
    );
    snapshot.credentialSummaries.push({
      credentialId: id,
      label: meta?.label ?? '演示凭据',
      displayMask: '•••• Demo',
      createdAt: Date.now(),
      updatedAt: Date.now(),
      lastVerifiedAt: Date.now(),
    });
    snapshot.lastUsedCredentialId = id;
  };
  const byokSecrets: PreloadAPI['byokSecrets'] = {
    listProfiles: async () => [...profiles.keys()],
    createProfile: async id => {
      profiles.set(id, []);
    },
    renameProfile: async (current, next) => {
      profiles.set(next, profiles.get(current) ?? []);
      profiles.delete(current);
    },
    deleteProfile: async id => {
      profiles.delete(id);
    },
    listProfileProviderSnapshots: async profile =>
      structuredClone(profiles.get(profile) ?? []),
    listCredentialSummaries: async (provider, profile) =>
      structuredClone(getSnapshot(provider, profile).credentialSummaries),
    getLastUsedCredentialId: async (provider, profile) =>
      getSnapshot(provider, profile).lastUsedCredentialId,
    setLastUsedCredentialId: async (provider, id, profile) => {
      getSnapshot(provider, profile).lastUsedCredentialId = id;
    },
    createCredentialPayload: save,
    updateCredentialPayload: save,
    removeCredential: async (provider, id, profile) => {
      const snapshot = getSnapshot(provider, profile);
      snapshot.credentialSummaries = snapshot.credentialSummaries.filter(
        item => item.credentialId !== id
      );
      if (snapshot.lastUsedCredentialId === id)
        snapshot.lastUsedCredentialId = null;
    },
    readDefaultCredentialValue: async () => ({ value: demoValue }),
    revealCredentialField: async () => ({ value: demoValue }),
    resolveAiRuntimeCredential: async (_provider, _id, legacyBaseUrl) => ({
      apiKey: demoValue,
      baseUrl: legacyBaseUrl || 'https://dashscope.aliyuncs.com/api/v1',
    }),
  };
  return { auth, byokSecrets };
}
