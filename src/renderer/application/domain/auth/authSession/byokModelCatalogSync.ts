import type { Logger } from 'lib/logger/Logger';
import {
  type ResolveByokCredentialIdFn,
  resolveByokCredentialReference,
} from 'renderer/application/domain/providers/byokCredentialResolver';
import { replaceProviderModelCatalogs } from 'renderer/application/domain/providers/modelCatalogSync';
import {
  applyProviderHealth,
  createInvalidProviderHealth,
  publishModelCatalogProbe,
  resolveAiProviderHealth,
} from 'renderer/application/domain/providers/providerHealthState';
import {
  type AiModelCapabilitiesBySource,
  replaceModelCapabilitiesForSource,
} from 'shared/ai/modelCapabilities';
// Refreshes BYOK model catalogs during authenticated provider sync.
import type { AiProviderId, AiProviderValidationConfig } from 'shared/ai/types';
import type { AppError } from 'shared/appError';
import type { AuthModelCapabilities } from 'shared/auth/types';
import type {
  CapabilityCredentialIdentity,
  ModelCatalogsByDomain,
} from 'shared/capabilities/modelCatalog';
import { getCapabilityModelCatalog } from 'shared/capabilities/modelCatalog';
import {
  BUILTIN_AI_PROVIDER_MANIFESTS,
  type BuiltinAiProviderManifest,
} from 'shared/providers';
import type { NotificationCenter } from '../../notification/core/NotificationCenter';
import { mapErrorToNotification } from '../../notification/mappings/shared/notificationMappings';

type SettingsStore = ReturnType<
  typeof import(
    'renderer/store/settings/useSettingsStore'
  ).useSettingsStore.getState
>;

const replaceProviderByokModelCatalogs = (
  settings: SettingsStore,
  providerId: AiProviderId,
  credential: CapabilityCredentialIdentity,
  modelCatalogsByDomain: ModelCatalogsByDomain
): void => {
  replaceProviderModelCatalogs({
    providerId,
    source: 'byok',
    credential,
    modelCatalogsByDomain,
    // 中文：部分域没有权限时保留其旧目录；只有显式空数组才清理该域。
    domains: Object.keys(modelCatalogsByDomain).length
      ? (Object.keys(modelCatalogsByDomain) as (keyof ModelCatalogsByDomain)[])
      : undefined,
    setCapabilityModelCatalog: write =>
      settings.setCapabilityModelCatalog(
        write.domain,
        write.providerId,
        write.source,
        write.models,
        write.source === 'byok' ? write.credential : undefined
      ),
  });
};

export type ListProviderModelsFn = (
  providerId: AiProviderId,
  config?: AiProviderValidationConfig
) => Promise<{
  ok: boolean;
  models?: string[];
  /** 中文：本次发现按能力域拆分的模型目录。 */
  modelCatalogsByDomain?: ModelCatalogsByDomain;
  modelCapabilities?: AuthModelCapabilities;
  /** 中文：适配器归一化的错误；消息正文不得转交诊断日志或通知。 */
  error?: AppError;
}>;

/** 中文：按安全存储引用读取 BYOK 密钥；明文只在本次目录请求局部使用。 */
export type ResolveByokApiKeyFn = (input: {
  /** 中文：需要刷新的 AI Provider。 */
  providerId: AiProviderId;
  /** 中文：凭据所属档案，活动 Binding 存在时使用其冻结档案。 */
  profileId: string;
  /** 中文：活动 Binding 冻结的凭据 ID；非活动 Provider 使用档案最近选择。 */
  credentialId?: string;
}) => Promise<string | null>;

const resolveValidationConfig = (input: {
  providerId: AiProviderId;
  settings: SettingsStore;
  manifest: BuiltinAiProviderManifest;
  apiKey: string;
}): AiProviderValidationConfig => {
  const runtimeConfig = input.settings.providerConfigs[input.providerId] ?? {};
  return {
    providerConfigs: {
      [input.providerId]: {
        apiKey: input.apiKey,
        baseUrl:
          runtimeConfig.baseUrl?.trim() ??
          input.manifest.runtimeDefaults.baseUrl,
        model: runtimeConfig.model ?? '',
      },
    },
  };
};

const resolveCurrentModel = (
  providerId: AiProviderId,
  settings: SettingsStore
): string => {
  const selection = settings.capabilitySelectionByDomain?.ai;
  const binding = selection
    ? settings.capabilityBindingsById?.[selection.bindingId]
    : undefined;
  if (
    binding?.domain === 'ai' &&
    binding.providerId === providerId &&
    binding.source === 'byok'
  ) {
    return binding.modelId ?? '';
  }
  return (
    settings.selectedModelByDomain.ai[providerId] ??
    settings.providerConfigs[providerId]?.model ??
    ''
  );
};

/**
 * 中文：按 Provider 原子替换模型能力，成功发现没有能力时删除旧快照。
 * 能力快照是本次目录结果，不允许和上一次结果做残留合并。
 */
const replaceByokModelCapabilities = (input: {
  /** 中文：当前设置状态及其能力快照写入动作。 */
  settings: SettingsStore;
  /** 中文：需要替换或清理能力快照的 Provider。 */
  providerId: AiProviderId;
  /** 中文：需要替换或清理能力快照的精确 BYOK 凭据。 */
  credential: CapabilityCredentialIdentity;
  /** 中文：本次目录请求发现的能力；缺失或为空表示清理。 */
  capabilities?: AuthModelCapabilities;
}): void => {
  if (typeof input.settings.setAiModelCapabilitiesBySource !== 'function') {
    return;
  }
  const next = replaceModelCapabilitiesForSource({
    current: input.settings
      .aiModelCapabilitiesBySource as AiModelCapabilitiesBySource,
    providerId: input.providerId,
    source: 'byok',
    credential: input.credential,
    capabilities: input.capabilities ?? null,
  });
  input.settings.setAiModelCapabilitiesBySource(next);
};

export const refreshByokModelCatalogs = async (input: {
  settings: SettingsStore;
  providers: AiProviderId[];
  listProviderModels: ListProviderModelsFn;
  resolveByokApiKey?: ResolveByokApiKeyFn;
  /** 中文：按当前凭据档案解析最近使用的具体凭据 ID，不返回密钥明文。 */
  resolveByokCredentialId?: ResolveByokCredentialIdFn;
  /** 中文：只提示当前选中路由的刷新失败，不泄露凭据或改变选择。 */
  notificationCenter?: NotificationCenter;
  /** 中文：只记录 Provider、受影响能力域和缓存处理，不记录异常正文或秘密。 */
  logger?: Logger;
  /** 启动同步仅补齐缺失目录；手动刷新仍可明确请求。 */
  onlyMissing?: boolean;
}): Promise<ReadonlySet<string>> => {
  // 中文：本次刷新失败的活动 Binding ID，仅供调用方避免重复配置误报。
  const failedBindingIds = new Set<string>();
  for (const providerId of input.providers) {
    // Ollama 的启动查询由共享本地健康运行时负责。
    if (input.onlyMissing && providerId === 'ollama') continue;
    const manifest = BUILTIN_AI_PROVIDER_MANIFESTS[providerId];
    if (
      !manifest ||
      !manifest.sourceCapabilities.byok ||
      !manifest.validationAdapter.listModels?.supported
    ) {
      continue;
    }
    const selection = input.settings.capabilitySelectionByDomain?.ai;
    const selectedBinding = selection
      ? input.settings.capabilityBindingsById?.[selection.bindingId]
      : undefined;
    // 中文：后台刷新 BYOK 目录时，不覆盖同 Provider 当前正式 Server 路由的健康状态。
    const selectedRouteUsesAnotherSource =
      selectedBinding?.domain === 'ai' &&
      selectedBinding.providerId === providerId &&
      selectedBinding.source !== 'byok';
    const credentialReference = resolveByokCredentialReference({
      providerId,
      activeProfileId: input.settings.byokActiveProfileId,
      selectedBinding,
    });
    const frozenCredentialIsInvalid =
      credentialReference.status === 'invalid_frozen_binding';
    if (frozenCredentialIsInvalid) {
      // 中文：无效的正式 Binding 没有可安全定位的目录身份，不猜其他凭据，也不清缓存。
      continue;
    }
    const credentialId =
      credentialReference.status === 'frozen'
        ? credentialReference.credentialId
        : (
            await input.resolveByokCredentialId?.({
              providerId,
              profileId: credentialReference.profileId,
            })
          )?.trim();
    if (!credentialId) {
      // 中文：没有精确凭据 ID 时既不发起验证，也不清理可能属于另一份凭据的快照。
      continue;
    }
    const credential: CapabilityCredentialIdentity = {
      secretsProfileId: credentialReference.profileId,
      credentialId,
    };
    if (
      input.onlyMissing && providerId !== 'ollama' &&
      getCapabilityModelCatalog({ catalogs: input.settings.capabilityModelCatalogs, domain: 'ai', providerId, source: 'byok', credential }) !== undefined
    ) continue;
    const apiKey = await input.resolveByokApiKey?.({
      providerId,
      profileId: credentialReference.profileId,
      credentialId,
    });
    const config = resolveValidationConfig({
      providerId,
      settings: input.settings,
      manifest,
      apiKey: apiKey ?? '',
    });
    if (manifest.requestPolicy.byokApiKeyRequired && !apiKey?.trim()) {
      replaceProviderByokModelCatalogs(
        input.settings,
        providerId,
        credential,
        {}
      );
      replaceByokModelCapabilities({
        settings: input.settings,
        providerId,
        credential,
      });
      continue;
    }
    // 中文：失败不是空目录；单个 Provider 异常不能中断其他目录的同步。
    const result = await input
      .listProviderModels(providerId, config)
      .catch(
        () => ({ ok: false }) as Awaited<ReturnType<ListProviderModelsFn>>
      );
    if (!result.ok) {
      /** 中文：仅使用适配器稳定错误码，未知失败不猜测为连接拒绝。 */
      const healthCode =
        result.error?.reason === 'ollama_connection_refused'
          ? 'service_unreachable'
          : !result.error ||
              ['retryable', 'timeout'].includes(result.error.code)
            ? 'catalog_refresh_failed'
            : 'validation_failed';
      publishModelCatalogProbe({
        settings: input.settings,
        providerId,
        credential,
        failure: healthCode,
      });
      const affectedDomains: ('ai' | 'embedding')[] = [];
      for (const domain of ['ai', 'embedding'] as const) {
        const selected = input.settings.capabilitySelectionByDomain?.[domain];
        const binding = selected
          ? input.settings.capabilityBindingsById?.[selected.bindingId]
          : undefined;
        if (
          binding?.domain !== domain ||
          binding.providerId !== providerId ||
          binding.source !== 'byok' ||
          binding.secretsProfileId !== credential.secretsProfileId ||
          binding.credentialId !== credential.credentialId
        )
          continue;
        failedBindingIds.add(binding.bindingId);
        affectedDomains.push(domain);
        const notification = mapErrorToNotification({
          source: 'ai',
          // 中文：临时失败使用目录刷新提示；确定的配置/鉴权错误沿用公共映射。
          error:
            !result.error ||
            ['retryable', 'timeout'].includes(result.error.code)
              ? { code: 'retryable', reason: 'model_catalog_refresh_failed' }
              : { code: result.error.code, reason: result.error.reason },
          capabilityContext: {
            domain,
            providerId,
            providerDisplayName: manifest.ui.displayName,
            source: 'byok',
            serviceId: binding.serviceId,
          },
        }).notification;
        if (notification) input.notificationCenter?.notify(notification);
      }
      input.logger?.warn('byok.catalog.refresh.failed', {
        providerId,
        affectedDomains,
        cachedCatalogPreserved: true,
      });
      continue;
    }
    const modelCatalogsByDomain = result.modelCatalogsByDomain ?? {};
    publishModelCatalogProbe({
      settings: input.settings,
      providerId,
      credential,
      catalogs: modelCatalogsByDomain,
    });
    replaceProviderByokModelCatalogs(
      input.settings,
      providerId,
      credential,
      modelCatalogsByDomain
    );
    replaceByokModelCapabilities({
      settings: input.settings,
      providerId,
      credential,
      capabilities: result.modelCapabilities,
    });
    if ((modelCatalogsByDomain.ai ?? []).length === 0) {
      if (!selectedRouteUsesAnotherSource) {
        applyProviderHealth({
          settings: input.settings,
          domain: 'ai',
          providerId,
          health: createInvalidProviderHealth('catalog_empty', 'byok'),
        });
      }
      continue;
    }
    const currentModel = resolveCurrentModel(providerId, input.settings).trim();
    if (!selectedRouteUsesAnotherSource) {
      applyProviderHealth({
        settings: input.settings,
        domain: 'ai',
        providerId,
        health: resolveAiProviderHealth({
          providerId,
          source: 'byok',
          selectedModel: currentModel,
          availableModels: modelCatalogsByDomain.ai ?? [],
          lastValidatedAt: input.settings.aiLastValidatedAt?.[providerId],
          serverManagedProviders: input.settings.aiServerManagedProviders ?? [],
        }),
      });
    }
  }
  return failedBindingIds;
};
