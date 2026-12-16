// Resolve runtime BYOK credentials for preload AI execution.
import { ipcRenderer } from 'electron';
import { BYOK_SECRETS_IPC_CHANNELS } from 'shared/secrets/ipc';
import type { ByokRuntimeCredentialPayload } from 'shared/secrets/types';
import { preloadLogger } from '../../logger';

/**
 * 中文注释：仅在请求期按冻结的 profile + credentialId 读取运行凭据。
 */
export const resolveByokProviderRuntimeCredential = async (
  /** 中文：设置正式 Binding 已冻结的 Provider 标识。 */
  providerId: string,
  /** 中文：设置正式 Binding 已冻结的凭据档案 ID。 */
  secretsProfileId: string,
  /** 中文：设置正式 Binding 已冻结的具体凭据 ID。 */
  credentialId: string,
  /** 中文：旧凭据首次迁移地址时使用的当前 Provider 默认地址。 */
  legacyBaseUrl: string
): Promise<{ apiKey: string; baseUrl: string } | null> => {
  const profileId = secretsProfileId.trim();
  const keyId = credentialId.trim();
  const fallbackBaseUrl = legacyBaseUrl.trim();
  if (!providerId.trim() || !profileId || !keyId || !fallbackBaseUrl) {
    return null;
  }
  try {
    const revealed = await ipcRenderer.invoke(
      BYOK_SECRETS_IPC_CHANNELS.resolveAiRuntimeCredential,
      providerId,
      keyId,
      fallbackBaseUrl,
      profileId
    );
    if (!revealed || typeof revealed !== 'object') {
      return null;
    }
    const runtimeCredential = revealed as {
      apiKey?: unknown;
      baseUrl?: unknown;
    };
    const apiKey = String(runtimeCredential.apiKey ?? '').trim();
    const baseUrl = String(runtimeCredential.baseUrl ?? '').trim();
    return baseUrl ? { apiKey, baseUrl } : null;
  } catch (error) {
    preloadLogger.warn('[ai] byok runtime credential resolve failed', {
      providerId,
      errorName: error instanceof Error ? error.name : 'UnknownError',
      errorMessage:
        error instanceof Error
          ? error.message.slice(0, 120)
          : String(error).slice(0, 120),
    });
    return null;
  }
};

/**
 * 中文注释：按冻结的 Provider/档案/凭据引用读取声明字段，明文只留在 Preload。
 */
export const resolveByokProviderRuntimeCredentialPayload = async (
  /** 中文：本次运行所选安全凭据归属的 Provider。 */
  providerId: string,
  /** 中文：运行请求冻结的 BYOK 安全档案 ID。 */
  secretsProfileId: string,
  /** 中文：运行请求冻结的 Provider 凭据 ID。 */
  credentialId: string,
  /** 中文：旧凭据迁移时补全服务地址使用的默认地址。 */
  legacyBaseUrl: string
): Promise<ByokRuntimeCredentialPayload | null> => {
  const normalizedProviderId = providerId.trim();
  const profileId = secretsProfileId.trim();
  const keyId = credentialId.trim();
  const fallbackBaseUrl = legacyBaseUrl.trim();
  if (!normalizedProviderId || !profileId || !keyId || !fallbackBaseUrl) {
    return null;
  }
  try {
    const revealed: unknown = await ipcRenderer.invoke(
      BYOK_SECRETS_IPC_CHANNELS.resolveProviderRuntimeCredential,
      normalizedProviderId,
      keyId,
      fallbackBaseUrl,
      profileId
    );
    if (!revealed || typeof revealed !== 'object' || Array.isArray(revealed)) {
      return null;
    }
    const payload = revealed as {
      credentialFields?: unknown;
      baseUrl?: unknown;
    };
    if (
      !payload.credentialFields ||
      typeof payload.credentialFields !== 'object' ||
      Array.isArray(payload.credentialFields)
    ) {
      return null;
    }
    const credentialFields: Record<string, string> = {};
    for (const [field, value] of Object.entries(payload.credentialFields)) {
      if (typeof value !== 'string' || !value.trim()) return null;
      credentialFields[field] = value.trim();
    }
    const baseUrl =
      typeof payload.baseUrl === 'string' ? payload.baseUrl.trim() : '';
    if (Object.keys(credentialFields).length === 0 || !baseUrl) return null;
    return { credentialFields, baseUrl };
  } catch (error) {
    preloadLogger.warn('[ai] byok provider runtime credential resolve failed', {
      providerId: normalizedProviderId,
      errorName: error instanceof Error ? error.name : 'UnknownError',
    });
    return null;
  }
};
