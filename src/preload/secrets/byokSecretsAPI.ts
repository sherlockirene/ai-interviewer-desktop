// Preload bridge for BYOK secure secrets IPC operations.
import { ipcRenderer } from 'electron';
import { BYOK_SECRETS_IPC_CHANNELS } from 'shared/secrets/ipc';
import type {
  ByokCredentialSaveMeta,
  ByokProfileProviderSnapshot,
  ByokSecretCredentialSummary,
} from 'shared/secrets/types';

export const createByokSecretsAPI = () => {
  return {
    listCredentialSummaries: (
      /** 中文：需要读取安全凭据摘要的 Provider。 */
      providerId: string,
      /** 中文：目标安全凭据配置档，必须由调用方显式提供。 */
      profileId: string
    ): Promise<ByokSecretCredentialSummary[]> =>
      ipcRenderer.invoke(
        BYOK_SECRETS_IPC_CHANNELS.listCredentialSummaries,
        providerId,
        profileId
      ),
    createCredentialPayload: (
      /** 中文：要保存凭据的 Provider 标识。 */
      providerId: string,
      /** 中文：本次新凭据的唯一安全存储 ID。 */
      credentialId: string,
      /** 中文：需要加密保存的凭据字段；不得写入日志或普通设置。 */
      payload: Record<string, string>,
      /** 中文：非敏感别名与验证时间。 */
      meta: ByokCredentialSaveMeta | undefined,
      /** 中文：凭据所属安全配置档，必须由调用方显式提供。 */
      profileId: string
    ): Promise<void> =>
      ipcRenderer.invoke(
        BYOK_SECRETS_IPC_CHANNELS.createCredentialPayload,
        providerId,
        credentialId,
        payload,
        meta,
        profileId
      ),
    updateCredentialPayload: (
      /** 中文：要更新凭据的 Provider 标识。 */
      providerId: string,
      /** 中文：能力 Binding 精确引用的既有凭据 ID。 */
      credentialId: string,
      /** 中文：验证通过后替换保存的凭据字段，不得进入普通设置。 */
      payload: Record<string, string>,
      /** 中文：非敏感别名与最近验证时间。 */
      meta: ByokCredentialSaveMeta | undefined,
      /** 中文：编辑目标安全配置档，必须由调用方显式提供。 */
      profileId: string
    ): Promise<void> =>
      ipcRenderer.invoke(
        BYOK_SECRETS_IPC_CHANNELS.updateCredentialPayload,
        providerId,
        credentialId,
        payload,
        meta,
        profileId
      ),
    removeCredential: (
      /** 中文：待删除凭据所属 Provider。 */
      providerId: string,
      /** 中文：只删除此 ID 对应的精确凭据。 */
      credentialId: string,
      /** 中文：凭据所属安全配置档，必须由调用方显式提供。 */
      profileId: string
    ): Promise<void> =>
      ipcRenderer.invoke(
        BYOK_SECRETS_IPC_CHANNELS.removeCredential,
        providerId,
        credentialId,
        profileId
      ),
    revealCredentialField: (
      /** 中文：待读取字段所属 Provider。 */
      providerId: string,
      /** 中文：只读取此 ID 对应凭据的字段。 */
      credentialId: string,
      /** 中文：本次显式读取的字段名。 */
      field: string,
      /** 中文：凭据所属安全配置档，必须由调用方显式提供。 */
      profileId: string
    ): Promise<{ value: string }> =>
      ipcRenderer.invoke(
        BYOK_SECRETS_IPC_CHANNELS.revealCredentialField,
        providerId,
        credentialId,
        field,
        profileId
      ),
    readDefaultCredentialValue: (
      /** 中文：用户明确选择的凭据所属 Provider。 */
      providerId: string,
      /** 中文：只读取此 ID 对应凭据的默认展示字段。 */
      credentialId: string,
      /** 中文：凭据所属安全配置档，必须由调用方显式提供。 */
      profileId: string
    ): Promise<{ value: string }> =>
      ipcRenderer.invoke(
        BYOK_SECRETS_IPC_CHANNELS.readDefaultCredentialValue,
        providerId,
        credentialId,
        profileId
      ),
    getLastUsedCredentialId: (
      /** 中文：查询最近选择记录的 Provider。 */
      providerId: string,
      /** 中文：查询该档案下最近选择，必须显式指定档案。 */
      profileId: string
    ): Promise<string | null> =>
      ipcRenderer.invoke(
        BYOK_SECRETS_IPC_CHANNELS.getLastUsedCredentialId,
        providerId,
        profileId
      ),
    setLastUsedCredentialId: (
      /** 中文：记忆最近选择的 Provider。 */
      providerId: string,
      /** 中文：需要记忆的精确凭据 ID。 */
      credentialId: string,
      /** 中文：记录该档案下最近选择，必须显式指定档案。 */
      profileId: string
    ): Promise<void> =>
      ipcRenderer.invoke(
        BYOK_SECRETS_IPC_CHANNELS.setLastUsedCredentialId,
        providerId,
        credentialId,
        profileId
      ),
    resolveAiRuntimeCredential: (
      /** 中文：本次请求冻结的 Provider 标识。 */
      providerId: string,
      /** 中文：本次请求冻结的安全凭据 ID。 */
      credentialId: string,
      /** 中文：旧凭据缺少地址时用于一次性迁移的历史运行地址。 */
      legacyBaseUrl: string,
      /** 中文：本次请求冻结的安全凭据配置档。 */
      profileId: string
    ): Promise<{ apiKey: string; baseUrl: string }> =>
      ipcRenderer.invoke(
        BYOK_SECRETS_IPC_CHANNELS.resolveAiRuntimeCredential,
        providerId,
        credentialId,
        legacyBaseUrl,
        profileId
      ),
    listProfileProviderSnapshots: (
      /** 中文：需要读取快照的安全凭据配置档。 */
      profileId: string
    ): Promise<ByokProfileProviderSnapshot[]> =>
      ipcRenderer.invoke(
        BYOK_SECRETS_IPC_CHANNELS.listProfileProviderSnapshots,
        profileId
      ),
    listProfiles: (): Promise<string[]> =>
      ipcRenderer.invoke(BYOK_SECRETS_IPC_CHANNELS.listProfiles),
    createProfile: (profileId: string): Promise<void> =>
      ipcRenderer.invoke(BYOK_SECRETS_IPC_CHANNELS.createProfile, profileId),
    renameProfile: (
      currentProfileId: string,
      nextProfileId: string
    ): Promise<void> =>
      ipcRenderer.invoke(
        BYOK_SECRETS_IPC_CHANNELS.renameProfile,
        currentProfileId,
        nextProfileId
      ),
    deleteProfile: (profileId: string): Promise<void> =>
      ipcRenderer.invoke(BYOK_SECRETS_IPC_CHANNELS.deleteProfile, profileId),
  };
};

export type ByokSecretsAPI = ReturnType<typeof createByokSecretsAPI>;
