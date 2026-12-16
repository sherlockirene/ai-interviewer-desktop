import type { AiProviderValidationResult } from 'renderer/facade/domain/SettingsFacade';
import {
  type AiModelCapabilitiesBySource,
  resolveModelCapabilitiesForSource,
} from 'shared/ai/modelCapabilities';
// Refreshes a missing provider model catalog for one exact BYOK credential.
import type { AiProviderId, AiProviderValidationConfig } from 'shared/ai/types';
import type { AuthModelCapabilities } from 'shared/auth/types';
import {
  type CapabilityCredentialIdentity,
  type CapabilityModelCatalogSource,
  type CapabilityModelCatalogs,
  type ModelCatalogsByDomain,
  getCapabilityModelCatalog,
} from 'shared/capabilities/modelCatalog';
import { resolveBuiltinAiProviderManifest } from 'shared/providers';

// 中文：不同设置页实例共享目录请求；失败冷却不保存密钥或模型目录。
const pendingCatalogRefreshes = new Map<string, Promise<void>>();
const catalogRetryAfter = new Map<string, number>();
const CATALOG_RETRY_DELAY_MS = 30_000;

/** 中文：精确恢复一份已保存凭据；密钥明文仅存在于本次调用局部变量。 */
type ResolveRuntimeCredential = (input: {
  /** 中文：安全存储中的凭据所属 Provider。 */
  providerId: AiProviderId;
  /** 中文：被设置页选中的稳定凭据 ID。 */
  credentialId: string;
  /** 中文：该凭据所属的安全档案 ID。 */
  secretsProfileId: string;
  /** 中文：旧凭据未保存地址时使用的 Provider 默认地址。 */
  legacyBaseUrl: string;
}) => Promise<{ apiKey: string; baseUrl: string } | null>;

/** 中文：为指定凭据补齐一个缺失能力域模型目录所需的依赖。 */
type ByokModelCatalogRefreshDependencies = {
  /** 中文：读取当前设置真相源的模型目录快照。 */
  getModelCatalogs: () => CapabilityModelCatalogs;
  /** 中文：读取同一设置真相源中的模型能力快照，不从其他凭据回退。 */
  getModelCapabilities: () => AiModelCapabilitiesBySource;
  /** 中文：从安全存储按精确档案和凭据 ID 恢复临时运行凭据。 */
  resolveRuntimeCredential: ResolveRuntimeCredential;
  /** 中文：调用 Provider 适配器列出并分类完整模型目录。 */
  listProviderModels: (
    providerId: AiProviderId,
    config: AiProviderValidationConfig
  ) => Promise<AiProviderValidationResult>;
  /** 中文：把完整目录写回对应凭据身份，不改变能力路由。 */
  replaceModelCatalogs: (
    providerId: AiProviderId,
    source: CapabilityModelCatalogSource,
    catalogs: ModelCatalogsByDomain,
    credential: CapabilityCredentialIdentity
  ) => void;
  /** 中文：同步本次目录发现的模型能力；不得反向选择模型。 */
  replaceModelCapabilities: (
    providerId: AiProviderId,
    capabilities: AuthModelCapabilities | null,
    credential: CapabilityCredentialIdentity
  ) => void;
  /** 中文：读取当前 Provider 的旧地址兜底值，不读取或缓存密钥。 */
  getLegacyBaseUrl: (providerId: AiProviderId) => string;
};

/**
 * 中文：创建按凭据隔离的目录补齐入口；缺失时才联网，失败后允许下次重试。
 * 成功只更新模型目录/能力快照，不改变当前 Binding、来源或模型选择。
 */
export const createByokModelCatalogRefresher = (
  dependencies: ByokModelCatalogRefreshDependencies
) => {
  const refreshStateByCredential = new Map<string, 'pending' | 'complete'>();

  return async (
    /** 中文：缺失模型目录的能力 Provider。 */
    providerId: AiProviderId,
    /** 中文：被选择的稳定凭据 ID，不是用户展示别名。 */
    credentialId: string,
    /** 中文：凭据所属安全档案。 */
    secretsProfileId: string,
    /** 中文：本次需要确保可见模型的能力域。 */
    domain: 'ai' | 'embedding' | 'tts',
    /** 中文：用户主动刷新时绕过已完成及目录缓存，仍复用进行中的请求。 */
    options?: { force?: boolean }
  ): Promise<void> => {
    const normalizedCredentialId = credentialId.trim();
    const normalizedProfileId = secretsProfileId.trim();
    if (!normalizedCredentialId || !normalizedProfileId) {
      return;
    }
    const manifest = resolveBuiltinAiProviderManifest(providerId);
    if (
      !manifest?.sourceCapabilities.byok ||
      !manifest.domains.includes(domain) ||
      !manifest.validationAdapter.listModels?.supported
    ) {
      return;
    }
    const fullCatalog = manifest.validationAdapter.listModels.modelCatalogResolver === 'dashscope';

    const identity: CapabilityCredentialIdentity = {
      secretsProfileId: normalizedProfileId,
      credentialId: normalizedCredentialId,
    };
    const existingCatalog = getCapabilityModelCatalog({
      catalogs: dependencies.getModelCatalogs(),
      domain,
      providerId,
      source: 'byok',
      credential: identity,
    });
    const capabilities = resolveModelCapabilitiesForSource({
      modelCapabilitiesBySource: dependencies.getModelCapabilities(),
      providerId,
      source: 'byok',
      credential: identity,
    });
    // 中文：空模型快照也代表已发现；仅列表协议提供元数据时补齐缺失快照。
    if (!options?.force && existingCatalog !== undefined) {
      return;
    }

    const refreshKey = JSON.stringify([
      providerId,
      normalizedProfileId,
      normalizedCredentialId,
      fullCatalog ? 'all' : domain,
      dependencies.getLegacyBaseUrl(providerId),
    ]);
    const sharedPending = pendingCatalogRefreshes.get(refreshKey);
    if (sharedPending) return sharedPending;
    const retryAfter = catalogRetryAfter.get(refreshKey);
    if (!options?.force && retryAfter && retryAfter > Date.now()) return;
    catalogRetryAfter.delete(refreshKey);
    const previousState = refreshStateByCredential.get(refreshKey);
    if (
      previousState === 'pending' ||
      (!options?.force && previousState === 'complete')
    ) {
      return;
    }
    refreshStateByCredential.set(refreshKey, 'pending');

    const task = (async () => {
      try {
        const legacyBaseUrl = dependencies.getLegacyBaseUrl(providerId);
        const runtimeCredential = await dependencies.resolveRuntimeCredential({
          providerId,
          credentialId: normalizedCredentialId,
          secretsProfileId: normalizedProfileId,
          legacyBaseUrl,
        });
        if (!runtimeCredential?.apiKey.trim()) {
          refreshStateByCredential.delete(refreshKey);
          return;
        }
        const result = await dependencies.listProviderModels(providerId, {
          ...(fullCatalog ? {} : { modelDomain: domain }),
          providerConfigs: {
            [providerId]: {
              apiKey: runtimeCredential.apiKey,
              baseUrl: runtimeCredential.baseUrl.trim() || legacyBaseUrl,
              model: '',
            },
          },
        });
        if (!result.ok || !result.modelCatalogsByDomain) {
          refreshStateByCredential.delete(refreshKey);
          const seconds = result.error?.retryAfterSeconds;
          const delay =
            typeof seconds === 'number' &&
            Number.isFinite(seconds) &&
            seconds >= 0
              ? Math.max(CATALOG_RETRY_DELAY_MS, seconds * 1000)
              : CATALOG_RETRY_DELAY_MS;
          catalogRetryAfter.set(refreshKey, Date.now() + delay);
          return;
        }
        dependencies.replaceModelCatalogs(
          providerId,
          'byok',
          fullCatalog ? result.modelCatalogsByDomain : { [domain]: result.modelCatalogsByDomain[domain] ?? [] },
          identity
        );
        dependencies.replaceModelCapabilities(
          providerId,
          { ...capabilities, ...result.modelCapabilities },
          identity
        );
        refreshStateByCredential.set(refreshKey, 'complete');
      } catch {
        refreshStateByCredential.delete(refreshKey);
        catalogRetryAfter.set(refreshKey, Date.now() + CATALOG_RETRY_DELAY_MS);
      }
    })();
    pendingCatalogRefreshes.set(refreshKey, task);
    try {
      await task;
    } finally {
      if (pendingCatalogRefreshes.get(refreshKey) === task)
        pendingCatalogRefreshes.delete(refreshKey);
    }
  };
};
