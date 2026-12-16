// Registers main-process IPC handlers for BYOK secure secret operations.
import { ipcMain } from 'electron';
import type { Logger } from 'lib/logger/Logger';
import { BYOK_SECRETS_IPC_CHANNELS } from 'shared/secrets/ipc';
import { ByokSecretsStoreError } from './byokSecretsErrors';
import {
  logByokOperationFailed,
  logByokOperationOk,
  redactByokLogMeta,
} from './byokSecretsLogFns';
import { createMainByokSecretsService } from './mainByokSecretsService';

const normalizeRequired = (value: unknown, field: string): string => {
  const trimmed = typeof value === 'string' ? value.trim() : '';
  if (!trimmed) {
    throw new ByokSecretsStoreError('invalid_args', `${field} is required`);
  }
  return trimmed;
};

const toIpcError = (error: unknown): { code: string; message: string } => {
  if (error instanceof ByokSecretsStoreError) {
    return { code: error.code, message: error.message };
  }
  return {
    code: 'io_error',
    message: 'byok secrets operation failed',
  };
};

// 中文注释：统一包装 handler，保证返回错误码稳定且日志不包含明文密钥。
const withByokIpcGuard = <T extends unknown[]>(
  logger: Logger | undefined,
  op: string,
  projectMeta: (...args: T) => Record<string, unknown>,
  run: (...args: T) => Promise<unknown>
) => {
  return async (_event: unknown, ...args: T): Promise<unknown> => {
    const meta = redactByokLogMeta(projectMeta(...args));
    try {
      const result = await run(...args);
      logByokOperationOk(logger, { op, ...meta }, 'ipc');
      return result;
    } catch (error) {
      const mapped = toIpcError(error);
      logByokOperationFailed(logger, { op, ...meta }, mapped, 'ipc');
      throw mapped;
    }
  };
};

export const registerByokSecretsIpc = (logger?: Logger): void => {
  const service = createMainByokSecretsService({ logger });

  ipcMain.handle(
    BYOK_SECRETS_IPC_CHANNELS.listCredentialSummaries,
    withByokIpcGuard(
      logger,
      'listCredentialSummaries',
      (providerId: string, profileId: string) => ({
        providerId: providerId.trim(),
        profileId: profileId?.trim(),
      }),
      async (providerId: string, profileId: string) =>
        service.listCredentialSummaries(
          normalizeRequired(providerId, 'providerId'),
          normalizeRequired(profileId, 'profileId')
        )
    )
  );

  ipcMain.handle(
    BYOK_SECRETS_IPC_CHANNELS.createCredentialPayload,
    withByokIpcGuard(
      logger,
      'createCredentialPayload',
      (
        /** 中文：新凭据所属 Provider。 */
        providerId: string,
        /** 中文：本次新凭据的唯一 ID。 */
        credentialId: string,
        /** 中文：不记录到审计日志的秘密字段载荷。 */
        _payload: Record<string, string>,
        /** 中文：非敏感别名和验证时间。 */
        _meta: { label?: string; lastVerifiedAt?: number } | undefined,
        /** 中文：安全凭据配置档 ID。 */
        profileId: string
      ) => ({
        providerId: providerId.trim(),
        credentialId: credentialId.trim(),
        profileId: profileId?.trim(),
      }),
      async (
        /** 中文：新凭据所属 Provider。 */
        providerId: string,
        /** 中文：本次新凭据的唯一 ID。 */
        credentialId: string,
        /** 中文：验证通过后安全保存的字段载荷。 */
        payload: Record<string, string>,
        /** 中文：非敏感别名和验证时间。 */
        meta: { label?: string; lastVerifiedAt?: number } | undefined,
        /** 中文：安全凭据配置档 ID。 */
        profileId: string
      ) =>
        service.createCredentialPayload(
          normalizeRequired(providerId, 'providerId'),
          normalizeRequired(credentialId, 'credentialId'),
          payload,
          {
            label: meta?.label,
            lastVerifiedAt: meta?.lastVerifiedAt,
            profileId: normalizeRequired(profileId, 'profileId'),
          }
        )
    )
  );

  ipcMain.handle(
    BYOK_SECRETS_IPC_CHANNELS.updateCredentialPayload,
    withByokIpcGuard(
      logger,
      'updateCredentialPayload',
      (
        /** 中文：待更新凭据所属 Provider。 */
        providerId: string,
        /** 中文：Binding 精确引用的既有凭据 ID。 */
        credentialId: string,
        /** 中文：不记录到审计日志的秘密字段载荷。 */
        _payload: Record<string, string>,
        /** 中文：非敏感别名和验证时间。 */
        _meta: { label?: string; lastVerifiedAt?: number } | undefined,
        /** 中文：编辑目标冻结的安全凭据配置档 ID。 */
        profileId: string
      ) => ({
        providerId: providerId.trim(),
        credentialId: credentialId.trim(),
        profileId: profileId?.trim(),
      }),
      async (
        /** 中文：待更新凭据所属 Provider。 */
        providerId: string,
        /** 中文：Binding 精确引用的既有凭据 ID。 */
        credentialId: string,
        /** 中文：重新验证后替换保存的字段载荷。 */
        payload: Record<string, string>,
        /** 中文：非敏感别名和验证时间。 */
        meta: { label?: string; lastVerifiedAt?: number } | undefined,
        /** 中文：编辑目标冻结的安全凭据配置档 ID。 */
        profileId: string
      ) =>
        service.updateCredentialPayload(
          normalizeRequired(providerId, 'providerId'),
          normalizeRequired(credentialId, 'credentialId'),
          payload,
          {
            label: meta?.label,
            lastVerifiedAt: meta?.lastVerifiedAt,
            profileId: normalizeRequired(profileId, 'profileId'),
          }
        )
    )
  );

  ipcMain.handle(
    BYOK_SECRETS_IPC_CHANNELS.revealCredentialField,
    withByokIpcGuard(
      logger,
      'revealCredentialField',
      (
        providerId: string,
        credentialId: string,
        field: string,
        profileId: string
      ) => ({
        providerId: providerId.trim(),
        credentialId: credentialId.trim(),
        field: field.trim(),
        profileId: profileId?.trim(),
      }),
      async (
        providerId: string,
        credentialId: string,
        field: string,
        profileId: string
      ) =>
        service.revealCredentialField(
          normalizeRequired(providerId, 'providerId'),
          normalizeRequired(credentialId, 'credentialId'),
          normalizeRequired(field, 'field'),
          normalizeRequired(profileId, 'profileId')
        )
    )
  );

  ipcMain.handle(
    BYOK_SECRETS_IPC_CHANNELS.resolveAiRuntimeCredential,
    withByokIpcGuard(
      logger,
      'resolveAiRuntimeCredential',
      (
        /** 中文：本次请求冻结的 Provider 标识。 */
        providerId: string,
        /** 中文：本次请求冻结的安全凭据 ID。 */
        credentialId: string,
        /** 中文：仅用于一次性迁移旧凭据的历史地址，不写入日志。 */
        _legacyBaseUrl: string,
        /** 中文：本次请求冻结的安全凭据配置档。 */
        profileId: string
      ) => ({
        providerId: providerId.trim(),
        credentialId: credentialId.trim(),
        profileId: profileId?.trim(),
      }),
      async (
        /** 中文：本次请求冻结的 Provider 标识。 */
        providerId: string,
        /** 中文：本次请求冻结的安全凭据 ID。 */
        credentialId: string,
        /** 中文：仅用于一次性迁移旧凭据的历史地址。 */
        legacyBaseUrl: string,
        /** 中文：本次请求冻结的安全凭据配置档。 */
        profileId: string
      ) =>
        service.resolveAiRuntimeCredential(
          normalizeRequired(providerId, 'providerId'),
          normalizeRequired(credentialId, 'credentialId'),
          normalizeRequired(legacyBaseUrl, 'legacyBaseUrl'),
          normalizeRequired(profileId, 'profileId')
        )
    )
  );

  ipcMain.handle(
    BYOK_SECRETS_IPC_CHANNELS.resolveProviderRuntimeCredential,
    withByokIpcGuard(
      logger,
      'resolveProviderRuntimeCredential',
      (
        /** 中文：本次请求冻结的 Provider 标识。 */
        providerId: string,
        /** 中文：本次请求冻结的安全凭据 ID。 */
        credentialId: string,
        /** 中文：仅用于迁移旧记录的服务地址，不写入日志。 */
        _legacyBaseUrl: string,
        /** 中文：本次请求冻结的安全凭据配置档。 */
        profileId: string
      ) => ({
        providerId: providerId.trim(),
        credentialId: credentialId.trim(),
        profileId: profileId?.trim(),
      }),
      async (
        /** 中文：本次请求冻结的 Provider 标识。 */
        providerId: string,
        /** 中文：本次请求冻结的安全凭据 ID。 */
        credentialId: string,
        /** 中文：仅用于一次性迁移旧凭据的历史服务地址。 */
        legacyBaseUrl: string,
        /** 中文：本次请求冻结的安全凭据配置档。 */
        profileId: string
      ) =>
        service.resolveProviderRuntimeCredential(
          normalizeRequired(providerId, 'providerId'),
          normalizeRequired(credentialId, 'credentialId'),
          normalizeRequired(legacyBaseUrl, 'legacyBaseUrl'),
          normalizeRequired(profileId, 'profileId')
        )
    )
  );

  ipcMain.handle(
    BYOK_SECRETS_IPC_CHANNELS.removeCredential,
    withByokIpcGuard(
      logger,
      'removeCredential',
      (
        /** 中文：待删除凭据所属 Provider。 */
        providerId: string,
        /** 中文：只删除此 ID 对应的精确凭据。 */
        credentialId: string,
        /** 中文：目标安全凭据配置档。 */
        profileId: string
      ) => ({
        providerId: providerId.trim(),
        credentialId: credentialId.trim(),
        profileId: profileId?.trim(),
      }),
      async (
        /** 中文：待删除凭据所属 Provider。 */
        providerId: string,
        /** 中文：只删除此 ID 对应的精确凭据。 */
        credentialId: string,
        /** 中文：目标安全凭据配置档。 */
        profileId: string
      ) =>
        service.removeCredential(
          normalizeRequired(providerId, 'providerId'),
          normalizeRequired(credentialId, 'credentialId'),
          normalizeRequired(profileId, 'profileId')
        )
    )
  );

  ipcMain.handle(
    BYOK_SECRETS_IPC_CHANNELS.readDefaultCredentialValue,
    withByokIpcGuard(
      logger,
      'readDefaultCredentialValue',
      (
        /** 中文：待复制凭据所属 Provider。 */
        providerId: string,
        /** 中文：只读取此 ID 对应凭据的默认展示字段。 */
        credentialId: string,
        /** 中文：目标安全凭据配置档。 */
        profileId: string
      ) => ({
        providerId: providerId.trim(),
        credentialId: credentialId.trim(),
        profileId: profileId?.trim(),
      }),
      async (
        /** 中文：待复制凭据所属 Provider。 */
        providerId: string,
        /** 中文：只读取此 ID 对应凭据的默认展示字段。 */
        credentialId: string,
        /** 中文：目标安全凭据配置档。 */
        profileId: string
      ) =>
        service.readDefaultCredentialValue(
          normalizeRequired(providerId, 'providerId'),
          normalizeRequired(credentialId, 'credentialId'),
          normalizeRequired(profileId, 'profileId')
        )
    )
  );

  ipcMain.handle(
    BYOK_SECRETS_IPC_CHANNELS.getLastUsedCredentialId,
    withByokIpcGuard(
      logger,
      'getLastUsedCredentialId',
      (
        /** 中文：查询最近选择记录的 Provider。 */
        providerId: string,
        /** 中文：查询目标安全凭据配置档。 */
        profileId: string
      ) => ({
        providerId: providerId.trim(),
        profileId: profileId?.trim(),
      }),
      async (
        /** 中文：查询最近选择记录的 Provider。 */
        providerId: string,
        /** 中文：查询目标安全凭据配置档。 */
        profileId: string
      ) =>
        service.getLastUsedCredentialId(
          normalizeRequired(providerId, 'providerId'),
          normalizeRequired(profileId, 'profileId')
        )
    )
  );

  ipcMain.handle(
    BYOK_SECRETS_IPC_CHANNELS.setLastUsedCredentialId,
    withByokIpcGuard(
      logger,
      'setLastUsedCredentialId',
      (
        /** 中文：记忆最近选择的 Provider。 */
        providerId: string,
        /** 中文：需要记忆的精确凭据 ID。 */
        credentialId: string,
        /** 中文：目标安全凭据配置档。 */
        profileId: string
      ) => ({
        providerId: providerId.trim(),
        credentialId: credentialId.trim(),
        profileId: profileId?.trim(),
      }),
      async (
        /** 中文：记忆最近选择的 Provider。 */
        providerId: string,
        /** 中文：需要记忆的精确凭据 ID。 */
        credentialId: string,
        /** 中文：目标安全凭据配置档。 */
        profileId: string
      ) =>
        service.setLastUsedCredentialId(
          normalizeRequired(providerId, 'providerId'),
          normalizeRequired(credentialId, 'credentialId'),
          normalizeRequired(profileId, 'profileId')
        )
    )
  );

  ipcMain.handle(
    BYOK_SECRETS_IPC_CHANNELS.listProfileProviderSnapshots,
    withByokIpcGuard(
      logger,
      'listProfileProviderSnapshots',
      (profileId: string) => ({
        profileId: profileId?.trim(),
      }),
      async (profileId: string) =>
        service.listProfileProviderSnapshots(
          normalizeRequired(profileId, 'profileId')
        )
    )
  );

  ipcMain.handle(
    BYOK_SECRETS_IPC_CHANNELS.listProfiles,
    withByokIpcGuard(
      logger,
      'listProfiles',
      () => ({}),
      async () => service.listProfiles()
    )
  );

  ipcMain.handle(
    BYOK_SECRETS_IPC_CHANNELS.createProfile,
    withByokIpcGuard(
      logger,
      'createProfile',
      (profileId: string) => ({
        profileId: profileId.trim(),
      }),
      async (profileId: string) =>
        service.addProfile(normalizeRequired(profileId, 'profileId'))
    )
  );

  ipcMain.handle(
    BYOK_SECRETS_IPC_CHANNELS.renameProfile,
    withByokIpcGuard(
      logger,
      'renameProfile',
      (currentProfileId: string, nextProfileId: string) => ({
        profileId: currentProfileId.trim(),
        nextProfileId: nextProfileId.trim(),
      }),
      async (currentProfileId: string, nextProfileId: string) =>
        service.renameProfile(
          normalizeRequired(currentProfileId, 'currentProfileId'),
          normalizeRequired(nextProfileId, 'nextProfileId')
        )
    )
  );

  ipcMain.handle(
    BYOK_SECRETS_IPC_CHANNELS.deleteProfile,
    withByokIpcGuard(
      logger,
      'deleteProfile',
      (profileId: string) => ({
        profileId: profileId.trim(),
      }),
      async (profileId: string) =>
        service.removeProfile(normalizeRequired(profileId, 'profileId'))
    )
  );
};
