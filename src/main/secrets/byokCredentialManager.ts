// Credential management for BYOK secrets.
import type { Logger } from 'lib/logger/Logger';
import { normalizeAiProviderId } from 'shared/ai/providerId';
import {
  resolveByokCredentialSchema,
  resolveDefaultRevealField,
} from 'shared/secrets/providerCredentialSchema';
import type {
  ByokProfileProviderSnapshot,
  ByokRuntimeCredentialPayload,
  ByokSecretCredentialSummary,
} from 'shared/secrets/types';
import { createByokSecretsError } from './byokSecretsErrors';
import type { ByokOperationMeta } from './byokSecretsLogFns';
import {
  ensureByokProfile,
  ensureByokProvider,
  listByokCredentialSummariesFromProvider,
} from './byokSecretsStateFns';
import {
  normalizeByokCredentialField,
  normalizeByokCredentialPayload,
  normalizeByokId,
  normalizeByokSecretValue,
} from './byokSecretsValidateFns';
import {
  loadMainByokSecretsState,
  saveMainByokSecretsState,
} from './mainByokSecretsPersistence';

type CreateByokCredentialManagerInput = {
  /** 中文：供凭据操作记录脱敏后的结构化日志。 */
  logger?: Logger;
  /** 中文：凭据时间戳生成器；生产使用系统时间，测试可注入确定值。 */
  now?: () => number;
};

type ByokOperationWrapper = {
  withMutation: <T>(
    /** 中文：需要串行执行的凭据库读改写操作。 */
    mutation: () => Promise<T>
  ) => Promise<T>;
  withOp: <T>(
    meta: ByokOperationMeta,
    run: () => Promise<T>,
    projectResultMeta?: (result: T) => Record<string, unknown>
  ) => Promise<T>;
};

type ByokCredentialPayloadMeta = {
  /** 中文：用户设置的非敏感展示别名。 */
  label?: string;
  /** 中文：最近一次凭据验证成功时间。 */
  lastVerifiedAt?: number;
  /** 中文：安全凭据所属配置档；所有写入都必须显式指定。 */
  profileId: string;
};

export const createByokCredentialManager = (
  wrapper: ByokOperationWrapper,
  input: CreateByokCredentialManagerInput = {}
) => {
  const now = input.now ?? (() => Date.now());
  const normalizeProviderId = (providerId: string): string =>
    normalizeAiProviderId(providerId) ?? providerId;

  const listCredentialSummaries = async (
    /** 中文：需要列出凭据摘要的 Provider。 */
    providerId: string,
    /** 中文：目标安全配置档，禁止按进程级默认值推断。 */
    profileId: string
  ): Promise<ByokSecretCredentialSummary[]> => {
    const normalizedProviderId = normalizeProviderId(
      normalizeByokId(providerId, 'providerId')
    );
    const normalizedProfileId = normalizeByokId(profileId, 'profileId');
    return wrapper.withOp(
      {
        op: 'listCredentialSummaries',
        providerId: normalizedProviderId,
        profileId: normalizedProfileId,
      },
      async () => {
        const state = await loadMainByokSecretsState();
        const profile = ensureByokProfile(state, normalizedProfileId);
        const provider = ensureByokProvider(profile, normalizedProviderId);
        return listByokCredentialSummariesFromProvider(
          normalizedProviderId,
          provider
        );
      }
    );
  };

  /** 中文：一次读取指定配置档的各 Provider 摘要，供设置首屏恢复使用。 */
  const listProfileProviderSnapshots = async (
    /** 中文：需要读取的安全凭据配置档。 */
    profileId: string
  ): Promise<ByokProfileProviderSnapshot[]> => {
    const normalizedProfileId = normalizeByokId(profileId, 'profileId');
    return wrapper.withOp(
      {
        op: 'listProfileProviderSnapshots',
        profileId: normalizedProfileId,
      },
      async () => {
        const state = await loadMainByokSecretsState();
        const profile = ensureByokProfile(state, normalizedProfileId);
        const snapshots: ByokProfileProviderSnapshot[] = [];
        for (const [providerId, provider] of Object.entries(
          profile.providers
        )) {
          const normalizedId = normalizeProviderId(providerId);
          const credentialSummaries = listByokCredentialSummariesFromProvider(
            normalizedId,
            provider
          );
          if (credentialSummaries.length === 0) {
            continue;
          }
          const storedLastUsed = provider.lastUsedCredentialId ?? null;
          const hasStoredLastUsed =
            storedLastUsed !== null &&
            credentialSummaries.some(
              item => item.credentialId === storedLastUsed
            );
          snapshots.push({
            providerId: normalizedId,
            lastUsedCredentialId: hasStoredLastUsed
              ? storedLastUsed
              : (credentialSummaries[0]?.credentialId ?? null),
            credentialSummaries,
          });
        }
        return snapshots;
      },
      result => ({
        providerCount: result.length,
        providerIds: result.map(item => item.providerId),
      })
    );
  };

  /** 中文：统一执行 create-only 与 exact-update 的持久化规则。 */
  const persistCredentialPayload = async (
    /** 中文：创建仅允许新 ID；更新仅允许命中既有 ID。 */
    operation: 'create' | 'update',
    /** 中文：安全凭据所属 Provider。 */
    providerId: string,
    /** 中文：凭据在 Provider 与配置档中的稳定 ID。 */
    credentialId: string,
    /** 中文：验证通过后要加密保存的 Provider 字段。 */
    payload: Record<string, string>,
    /** 中文：别名、最近验证时间及显式安全配置档。 */
    meta: ByokCredentialPayloadMeta
  ): Promise<void> => {
    const normalizedProviderId = normalizeProviderId(
      normalizeByokId(providerId, 'providerId')
    );
    const normalizedCredentialId = normalizeByokId(
      credentialId,
      'credentialId'
    );
    const normalizedPayload = normalizeByokCredentialPayload(payload);
    const normalizedProfileId = normalizeByokId(meta.profileId, 'profileId');
    return wrapper.withOp(
      {
        op:
          operation === 'create'
            ? 'createCredentialPayload'
            : 'updateCredentialPayload',
        providerId: normalizedProviderId,
        credentialId: normalizedCredentialId,
        profileId: normalizedProfileId,
      },
      () =>
        wrapper.withMutation(async () => {
          const state = await loadMainByokSecretsState();
          const profile = ensureByokProfile(state, normalizedProfileId);
          const provider = ensureByokProvider(profile, normalizedProviderId);
          const existing = provider.byokCredentials[normalizedCredentialId];
          if (operation === 'create' && existing) {
            throw createByokSecretsError(
              'already_exists',
              'credential already exists'
            );
          }
          if (operation === 'update' && !existing) {
            throw createByokSecretsError('not_found', 'credential not found');
          }
          const timestamp = now();
          provider.byokCredentials[normalizedCredentialId] = {
            payload: normalizedPayload,
            label: meta.label?.trim() || existing?.label,
            createdAt: existing?.createdAt ?? timestamp,
            updatedAt: timestamp,
            lastVerifiedAt: meta.lastVerifiedAt ?? existing?.lastVerifiedAt,
          };
          if (operation === 'create') {
            provider.lastUsedCredentialId = normalizedCredentialId;
          }
          await saveMainByokSecretsState(state);
        })
    );
  };

  /** 中文：只创建新凭据；冲突时拒绝写入，绝不覆盖已有密钥。 */
  const createCredentialPayload = (
    /** 中文：安全凭据所属 Provider。 */
    providerId: string,
    /** 中文：新凭据的稳定 ID，必须在目标配置档内唯一。 */
    credentialId: string,
    /** 中文：验证通过后要加密保存的 Provider 字段。 */
    payload: Record<string, string>,
    /** 中文：别名、最近验证时间及目标安全配置档。 */
    meta: ByokCredentialPayloadMeta
  ): Promise<void> =>
    persistCredentialPayload('create', providerId, credentialId, payload, meta);

  /** 中文：只更新已存在的精确凭据 ID；缺失时失败，不隐式新建。 */
  const updateCredentialPayload = (
    /** 中文：安全凭据所属 Provider。 */
    providerId: string,
    /** 中文：当前 Binding 指向且已存在的凭据稳定 ID。 */
    credentialId: string,
    /** 中文：重新验证通过后要替换保存的 Provider 字段。 */
    payload: Record<string, string>,
    /** 中文：别名、最近验证时间及目标安全配置档。 */
    meta: ByokCredentialPayloadMeta
  ): Promise<void> =>
    persistCredentialPayload('update', providerId, credentialId, payload, meta);

  const removeCredential = async (
    /** 中文：待删除凭据所属 Provider。 */
    providerId: string,
    /** 中文：只删除此 ID 对应的精确凭据。 */
    credentialId: string,
    /** 中文：目标安全凭据配置档。 */
    profileId: string
  ): Promise<void> => {
    const normalizedProviderId = normalizeProviderId(
      normalizeByokId(providerId, 'providerId')
    );
    const normalizedCredentialId = normalizeByokId(
      credentialId,
      'credentialId'
    );
    const normalizedProfileId = normalizeByokId(profileId, 'profileId');
    return wrapper.withOp(
      {
        op: 'removeCredential',
        providerId: normalizedProviderId,
        credentialId: normalizedCredentialId,
        profileId: normalizedProfileId,
      },
      () =>
        wrapper.withMutation(async () => {
          const state = await loadMainByokSecretsState();
          const profile = ensureByokProfile(state, normalizedProfileId);
          const provider = ensureByokProvider(profile, normalizedProviderId);
          if (!provider.byokCredentials[normalizedCredentialId]) {
            throw createByokSecretsError('not_found', 'credential not found');
          }
          delete provider.byokCredentials[normalizedCredentialId];
          if (provider.lastUsedCredentialId === normalizedCredentialId) {
            provider.lastUsedCredentialId = Object.keys(
              provider.byokCredentials
            )[0];
          }
          await saveMainByokSecretsState(state);
        })
    );
  };

  /** 中文：读取某 Provider 在指定配置档中最近使用的凭据 ID。 */
  const getLastUsedCredentialId = async (
    /** 中文：凭据所属 Provider。 */
    providerId: string,
    /** 中文：凭据安全配置档。 */
    profileId: string
  ): Promise<string | null> => {
    const normalizedProviderId = normalizeProviderId(
      normalizeByokId(providerId, 'providerId')
    );
    const normalizedProfileId = normalizeByokId(profileId, 'profileId');
    return wrapper.withOp(
      {
        op: 'getLastUsedCredentialId',
        providerId: normalizedProviderId,
        profileId: normalizedProfileId,
      },
      () =>
        wrapper.withMutation(async () => {
          const state = await loadMainByokSecretsState();
          const profile = ensureByokProfile(state, normalizedProfileId);
          const provider = ensureByokProvider(profile, normalizedProviderId);
          const current = provider.lastUsedCredentialId;
          if (!current) {
            return null;
          }
          if (!provider.byokCredentials[current]) {
            provider.lastUsedCredentialId = undefined;
            await saveMainByokSecretsState(state);
            return null;
          }
          return current;
        })
    );
  };

  /** 中文：记录当前配置档中用户最近选择的具体凭据 ID。 */
  const setLastUsedCredentialId = async (
    /** 中文：凭据所属 Provider。 */
    providerId: string,
    /** 中文：需要记忆的具体凭据 ID。 */
    credentialId: string,
    /** 中文：凭据安全配置档。 */
    profileId: string
  ): Promise<void> => {
    const normalizedProviderId = normalizeProviderId(
      normalizeByokId(providerId, 'providerId')
    );
    const normalizedCredentialId = normalizeByokId(
      credentialId,
      'credentialId'
    );
    const normalizedProfileId = normalizeByokId(profileId, 'profileId');
    return wrapper.withOp(
      {
        op: 'setLastUsedCredentialId',
        providerId: normalizedProviderId,
        credentialId: normalizedCredentialId,
        profileId: normalizedProfileId,
      },
      () =>
        wrapper.withMutation(async () => {
          const state = await loadMainByokSecretsState();
          const profile = ensureByokProfile(state, normalizedProfileId);
          const provider = ensureByokProvider(profile, normalizedProviderId);
          if (!provider.byokCredentials[normalizedCredentialId]) {
            throw createByokSecretsError('not_found', 'credential not found');
          }
          provider.lastUsedCredentialId = normalizedCredentialId;
          await saveMainByokSecretsState(state);
        })
    );
  };

  /** 中文：仅从本次已解密快照中读取指定字段，避免再次触碰磁盘上的秘密库。 */
  const readCredentialFieldFromState = (
    /** 中文：已经校验/解密的凭据库快照。 */
    state: Awaited<ReturnType<typeof loadMainByokSecretsState>>,
    /** 中文：目标安全凭据配置档。 */
    profileId: string,
    /** 中文：目标凭据所属 Provider。 */
    providerId: string,
    /** 中文：目标凭据的稳定 ID。 */
    credentialId: string,
    /** 中文：要读取的具体凭据字段。 */
    field: string
  ): { value: string } => {
    const profile = ensureByokProfile(state, profileId);
    const provider = ensureByokProvider(profile, providerId);
    const credential = provider.byokCredentials[credentialId];
    if (!credential) {
      throw createByokSecretsError('not_found', 'credential not found');
    }
    const value = credential.payload[field];
    if (!value) {
      // 中文：可选字段未填写时返回空值，供编辑表单展示；不误判为档案丢失。
      const schema = resolveByokCredentialSchema(providerId);
      if (schema.optionalFields.includes(field)) {
        return { value: '' };
      }
      throw createByokSecretsError('not_found', 'credential field not found');
    }
    return { value };
  };

  const revealCredentialField = async (
    /** 中文：待读取凭据所属 Provider。 */
    providerId: string,
    /** 中文：只读取此 ID 对应的精确凭据。 */
    credentialId: string,
    /** 中文：需要读取的凭据字段名。 */
    field: string,
    /** 中文：目标安全凭据配置档。 */
    profileId: string
  ): Promise<{ value: string }> => {
    const normalizedProviderId = normalizeProviderId(
      normalizeByokId(providerId, 'providerId')
    );
    const normalizedCredentialId = normalizeByokId(
      credentialId,
      'credentialId'
    );
    const normalizedField = normalizeByokCredentialField(field);
    const normalizedProfileId = normalizeByokId(profileId, 'profileId');
    return wrapper.withOp(
      {
        op: 'revealCredentialField',
        providerId: normalizedProviderId,
        credentialId: normalizedCredentialId,
        profileId: normalizedProfileId,
      },
      async () => {
        const state = await loadMainByokSecretsState();
        return readCredentialFieldFromState(
          state,
          normalizedProfileId,
          normalizedProviderId,
          normalizedCredentialId,
          normalizedField
        );
      }
    );
  };

  /** 中文：把凭据投影为 Provider 声明字段，排除存储中的未声明值。 */
  const projectRuntimeCredentialPayload = (
    /** 中文：运行时 Adapter 所属的 Provider 标识。 */
    providerId: string,
    /** 中文：安全存储中已解密的原始字段。 */
    payload: Record<string, string>,
    /** 中文：凭据专属或一次性迁移得到的服务地址。 */
    baseUrl: string
  ): ByokRuntimeCredentialPayload => {
    const credentialSchema = resolveByokCredentialSchema(providerId);
    const declaredFields = Array.from(
      new Set([
        ...credentialSchema.requiredFields,
        ...credentialSchema.optionalFields,
      ])
    ).filter(field => field !== 'baseUrl');
    const credentialFields = Object.fromEntries(
      declaredFields.flatMap(field => {
        const value = payload[field]?.trim();
        return value ? [[field, value]] : [];
      })
    );
    return { credentialFields, baseUrl };
  };

  /** 中文：按冻结引用安全解析 Provider 字段，并只在旧记录缺地址时迁入地址。 */
  const resolveRuntimeCredentialPayload = async (
    /** 中文：日志中使用的运行凭据操作名，不包含凭据内容。 */
    operation:
      | 'resolveAiRuntimeCredential'
      | 'resolveProviderRuntimeCredential',
    /** 中文：请求冻结的 Provider 标识。 */
    providerId: string,
    /** 中文：请求冻结的具体凭据 ID。 */
    credentialId: string,
    /** 中文：旧记录缺地址时用于一次性迁移的历史运行地址。 */
    legacyBaseUrl: string,
    /** 中文：请求冻结的安全凭据配置档。 */
    profileId: string
  ): Promise<ByokRuntimeCredentialPayload> => {
    const normalizedProviderId = normalizeProviderId(
      normalizeByokId(providerId, 'providerId')
    );
    const normalizedCredentialId = normalizeByokId(
      credentialId,
      'credentialId'
    );
    const normalizedProfileId = normalizeByokId(profileId, 'profileId');
    return wrapper.withOp(
      {
        op: operation,
        providerId: normalizedProviderId,
        credentialId: normalizedCredentialId,
        profileId: normalizedProfileId,
      },
      async () => {
        const state = await loadMainByokSecretsState({
          allowLocalOllamaInterviewFixture: normalizedProviderId === 'ollama',
        });
        const profile = ensureByokProfile(state, normalizedProfileId);
        const provider = ensureByokProvider(profile, normalizedProviderId);
        const credential = provider.byokCredentials[normalizedCredentialId];
        if (!credential) {
          throw createByokSecretsError('not_found', 'credential not found');
        }
        const storedBaseUrl = credential.payload.baseUrl?.trim();
        if (storedBaseUrl) {
          return projectRuntimeCredentialPayload(
            normalizedProviderId,
            credential.payload,
            storedBaseUrl
          );
        }

        // 中文：仅缺地址的旧凭据进入串行读改写；常规请求不排队写文件。
        const fallbackBaseUrl = normalizeByokSecretValue(legacyBaseUrl);
        return wrapper.withMutation(async () => {
          const currentState = await loadMainByokSecretsState();
          const currentProfile = ensureByokProfile(
            currentState,
            normalizedProfileId
          );
          const currentProvider = ensureByokProvider(
            currentProfile,
            normalizedProviderId
          );
          const currentCredential =
            currentProvider.byokCredentials[normalizedCredentialId];
          if (!currentCredential) {
            throw createByokSecretsError('not_found', 'credential not found');
          }
          const currentBaseUrl = currentCredential.payload.baseUrl?.trim();
          if (currentBaseUrl) {
            return projectRuntimeCredentialPayload(
              normalizedProviderId,
              currentCredential.payload,
              currentBaseUrl
            );
          }
          currentCredential.payload.baseUrl = fallbackBaseUrl;
          currentCredential.updatedAt = now();
          await saveMainByokSecretsState(currentState);
          return projectRuntimeCredentialPayload(
            normalizedProviderId,
            currentCredential.payload,
            fallbackBaseUrl
          );
        });
      }
    );
  };

  /** 中文：兼容既有 AI 运行入口，继续返回单 Key 与冻结地址。 */
  const resolveAiRuntimeCredential = async (
    /** 中文：本次 AI 请求冻结的 Provider 标识。 */
    providerId: string,
    /** 中文：本次 AI 请求冻结的具体凭据 ID。 */
    credentialId: string,
    /** 中文：旧凭据缺少独立地址时的历史运行地址。 */
    legacyBaseUrl: string,
    /** 中文：本次 AI 请求冻结的安全凭据配置档。 */
    profileId: string
  ): Promise<{ apiKey: string; baseUrl: string }> => {
    const runtimePayload = await resolveRuntimeCredentialPayload(
      'resolveAiRuntimeCredential',
      providerId,
      credentialId,
      legacyBaseUrl,
      profileId
    );
    return {
      apiKey: runtimePayload.credentialFields.apiKey ?? '',
      baseUrl: runtimePayload.baseUrl,
    };
  };

  /** 中文：返回声明字段集合供 Preload Provider Adapter 准备 BYOK 认证。 */
  const resolveProviderRuntimeCredential = (
    /** 中文：本次能力请求冻结的 Provider 标识。 */
    providerId: string,
    /** 中文：本次能力请求冻结的具体凭据 ID。 */
    credentialId: string,
    /** 中文：旧凭据缺少地址时的一次性迁移地址。 */
    legacyBaseUrl: string,
    /** 中文：本次能力请求冻结的安全凭据配置档。 */
    profileId: string
  ): Promise<ByokRuntimeCredentialPayload> =>
    resolveRuntimeCredentialPayload(
      'resolveProviderRuntimeCredential',
      providerId,
      credentialId,
      legacyBaseUrl,
      profileId
    );

  const readDefaultCredentialValue = async (
    /** 中文：待复制凭据所属 Provider。 */
    providerId: string,
    /** 中文：用户明确选择的凭据 ID。 */
    credentialId: string,
    /** 中文：凭据安全配置档。 */
    profileId: string
  ): Promise<{ value: string }> => {
    const normalizedProviderId = normalizeProviderId(
      normalizeByokId(providerId, 'providerId')
    );
    const normalizedCredentialId = normalizeByokId(
      credentialId,
      'credentialId'
    );
    const targetProfileId = normalizeByokId(profileId, 'profileId');
    return wrapper.withOp(
      {
        op: 'revealCredentialField',
        providerId: normalizedProviderId,
        credentialId: normalizedCredentialId,
        profileId: targetProfileId,
      },
      async () => {
        const state = await loadMainByokSecretsState();
        const profile = ensureByokProfile(state, targetProfileId);
        const provider = ensureByokProvider(profile, normalizedProviderId);
        const credential = provider.byokCredentials[normalizedCredentialId];
        if (!credential) {
          throw createByokSecretsError('not_found', 'credential not found');
        }
        const field = resolveDefaultRevealField(
          normalizedProviderId,
          credential.payload
        );
        return readCredentialFieldFromState(
          state,
          targetProfileId,
          normalizedProviderId,
          normalizedCredentialId,
          field
        );
      }
    );
  };

  return {
    listCredentialSummaries,
    listProfileProviderSnapshots,
    createCredentialPayload,
    updateCredentialPayload,
    removeCredential,
    revealCredentialField,
    getLastUsedCredentialId,
    setLastUsedCredentialId,
    resolveAiRuntimeCredential,
    resolveProviderRuntimeCredential,
    readDefaultCredentialValue,
  };
};

export type ByokCredentialManager = ReturnType<
  typeof createByokCredentialManager
>;
