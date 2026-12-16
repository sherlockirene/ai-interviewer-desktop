// Provider validation runners extracted from useProviderValidation.
import type { AiProviderId, AiProviderValidationConfig } from 'shared/ai/types';
import type { AppErrorCode } from 'shared/appError';
import type {
  AuthModelCapabilities,
  AuthModelCapability,
} from 'shared/auth/types';
import type {
  CapabilityCredentialIdentity,
  CapabilityModelCatalogSource,
} from 'shared/capabilities/modelCatalog';
import type { ModelCatalogsByDomain } from 'shared/capabilities/modelCatalog';

import type { SettingsApplicationService } from 'renderer/application/domain/settings/SettingsApplicationService';
import type { PreloadSettingsValidationFacade } from 'renderer/facade/domain/SettingsFacade';
import type { ByokCredentialPersistenceOperation } from './byokSecretsPersistence';
import {
  isProviderModelListRequiredAfterValidate,
  resolveProviderRuntimeConfig,
} from './providerValidationPolicies';

export type ByokPersistMeta = {
  /** 中文：创建新凭据或精确更新既有凭据的显式操作。 */
  operation?: ByokCredentialPersistenceOperation;
  /** 中文：目标安全凭据 ID；不从用户展示别名推导。 */
  credentialId?: string;
  /** 中文：能力卡片展示别名，不作为凭据身份。 */
  label?: string;
  /** 中文：编辑目标冻结的安全配置档 ID，防止跨档案写入。 */
  secretsProfileId?: string;
};

/** 中文：验证单个 Ollama 模型时可覆盖为刚验证保存的凭据配置。 */
export type OllamaModelValidationOptions = {
  /** 中文：本次单模型探测使用的 Ollama BYOK 连接参数。 */
  configOverride?: Partial<{ apiKey: string; baseUrl: string }>;
};

/** 中文：将安全凭据写入结果映射为不混淆 Provider 校验与本地保存的 UI 错误。 */
const resolveByokPersistenceErrorCode = (
  /** 中文：安全凭据 IPC 返回的脱敏错误码。 */
  code: string | undefined
): AppErrorCode => {
  if (code === 'encryption_unavailable' || code === 'api_unavailable') {
    return 'credential_storage_unavailable';
  }
  return 'credential_save_failed';
};

export const createValidateProviderRunner = (input: {
  providerService: SettingsApplicationService;
  setDomainProviderSource: (
    domain: 'ai',
    providerId: AiProviderId,
    source: 'byok' | 'server'
  ) => void;
  resolveByokSecretPayload: (
    providerId: AiProviderId
  ) => Record<string, string>;
  persistByokSecret?: (
    providerId: AiProviderId,
    secretPayload: Record<string, string>,
    meta?: ByokPersistMeta
  ) => Promise<{ ok: boolean; skipped?: boolean; code?: string }>;
  /** 中文：将目录完整替换到指定 Provider/source，避免 BYOK 与 Server 混写。 */
  setProviderModelCatalog?: (
    /** 中文：本次目录所属的 Provider。 */
    providerId: AiProviderId,
    /** 中文：本次目录的 BYOK 或 Server 来源。 */
    source: CapabilityModelCatalogSource,
    /** 中文：本次按能力域发现的目录；空对象表示清理该来源目录。 */
    modelCatalogsByDomain: ModelCatalogsByDomain,
    /** 中文：BYOK 目录所属的精确凭据身份；Server 目录不需要。 */
    credential?: CapabilityCredentialIdentity
  ) => void;
  /** 中文：读取当前 Provider 的设置来源，凭据新验证时始终使用 BYOK。 */
  resolveProviderSource?: (
    providerId: AiProviderId
  ) => CapabilityModelCatalogSource;
  /** 中文：读取当前正式 Binding 冻结的 BYOK 身份；非活动/未绑定时返回 null。 */
  resolveProviderCredentialIdentity?: (
    /** 中文：当前验证的 Provider。 */
    providerId: AiProviderId,
    /** 中文：本次验证使用的 BYOK 或 Server 来源。 */
    source: CapabilityModelCatalogSource
  ) => CapabilityCredentialIdentity | null;
  /** 中文：替换当前 Provider 的模型能力；传 null 表示清理旧缓存。 */
  setProviderModelCapabilities?: (
    /** 中文：当前验证的 Provider。 */
    providerId: AiProviderId,
    /** 中文：能力快照所属的 BYOK 或 Server 来源。 */
    source: CapabilityModelCatalogSource,
    /** 中文：本次验证发现的能力；null 表示删除旧快照。 */
    capabilities: AuthModelCapabilities | null,
    /** 中文：BYOK 能力快照所属的精确凭据身份；Server 不需要。 */
    credential?: CapabilityCredentialIdentity
  ) => void;
  providerRuntimeConfigs: Partial<
    Record<AiProviderId, { apiKey: string; baseUrl: string; model: string }>
  >;
}) => {
  return async (
    id: string,
    options?: {
      persistMeta?: ByokPersistMeta;
      persistByok?: boolean;
      configOverride?: Partial<
        Record<
          AiProviderId,
          Partial<{ apiKey: string; baseUrl: string; model: string }>
        >
      >;
      secretPayloadOverride?: Record<string, string>;
    }
  ): Promise<{ ok: boolean; errorCode?: AppErrorCode }> => {
    const providerId = id as AiProviderId;
    const modelCatalogSource = options?.persistByok
      ? 'byok'
      : (input.resolveProviderSource?.(providerId) ?? 'byok');
    const credentialIdentity =
      modelCatalogSource === 'byok'
        ? options?.persistByok &&
          options.persistMeta?.secretsProfileId?.trim() &&
          options.persistMeta.credentialId?.trim()
          ? {
              secretsProfileId: options.persistMeta.secretsProfileId.trim(),
              credentialId: options.persistMeta.credentialId.trim(),
            }
          : (input.resolveProviderCredentialIdentity?.(
              providerId,
              modelCatalogSource
            ) ?? undefined)
        : undefined;
    const providerConfig = {
      ...resolveProviderRuntimeConfig(providerId, input.providerRuntimeConfigs),
      ...(options?.configOverride?.[providerId] ?? {}),
    };
    const config: AiProviderValidationConfig = {
      providerConfigs: {
        [providerId]: providerConfig,
      } as AiProviderValidationConfig['providerConfigs'],
    };
    const validationResult = await input.providerService.validate(
      providerId,
      config
    );
    const providerState = input.providerService.getState();
    const status = providerState.validation[providerId]?.status;
    if (status === 'available') {
      const models =
        validationResult?.models ??
        providerState.validatedModels[
          providerId as keyof typeof providerState.validatedModels
        ] ??
        [];
      if (isProviderModelListRequiredAfterValidate(providerId)) {
        if (models.length === 0) {
          input.providerService.markProviderStale(providerId);
          if (!options?.persistByok) {
            input.setProviderModelCapabilities?.(
              providerId,
              modelCatalogSource,
              null,
              credentialIdentity
            );
            input.setProviderModelCatalog?.(
              providerId,
              modelCatalogSource,
              {},
              credentialIdentity
            );
          }
          return {
            ok: false,
            errorCode: 'provider_not_configured',
          };
        }
      }
      if (options?.persistByok) {
        if (!input.persistByokSecret) {
          return {
            ok: false,
            errorCode: 'credential_storage_unavailable',
          };
        }
        const secretPayload = {
          ...(options.secretPayloadOverride ??
            input.resolveByokSecretPayload(providerId)),
          // 中文：表单覆盖地址优先；否则保存本次验证实际使用的 Provider 默认地址。
          ...(providerConfig.baseUrl.trim()
            ? { baseUrl: providerConfig.baseUrl.trim() }
            : {}),
        };
        const persisted = await input.persistByokSecret(
          providerId,
          secretPayload,
          options.persistMeta
        );
        if (!persisted.ok) {
          return {
            ok: false,
            errorCode: resolveByokPersistenceErrorCode(persisted.code),
          };
        }
      }
      input.setProviderModelCapabilities?.(
        providerId,
        modelCatalogSource,
        validationResult?.modelCapabilities ?? null,
        credentialIdentity
      );
      // 中文：只有验证通过且 BYOK 凭据安全保存成功，才发布可选模型目录。
      input.setProviderModelCatalog?.(
        providerId,
        modelCatalogSource,
        validationResult?.modelCatalogsByDomain ?? {},
        credentialIdentity
      );
      if (options?.persistByok) {
        // 中文：显式分域目录按 ai 域决定切换；旧式未分域验证沿用原 AI 凭据激活行为。
        const hasAiModels = validationResult?.modelCatalogsByDomain
          ? (validationResult.modelCatalogsByDomain.ai?.length ?? 0) > 0
          : true;
        if (options.persistMeta?.operation !== 'update' && hasAiModels) {
          // 中文：只有已发现文本模型的新增凭据才沿用 AI 切换；TTS-only 凭据不改选其他能力。
          input.setDomainProviderSource('ai', providerId, 'byok');
        }
      }
      return { ok: true };
    }
    if (status !== 'validating') {
      if (!options?.persistByok) {
        input.setProviderModelCapabilities?.(
          providerId,
          modelCatalogSource,
          null,
          credentialIdentity
        );
        input.setProviderModelCatalog?.(
          providerId,
          modelCatalogSource,
          {},
          credentialIdentity
        );
      }
    }
    return {
      ok: false,
      errorCode:
        input.providerService.getState().validation[providerId]?.errorCode ??
        'retryable',
    };
  };
};

export const createValidateOllamaModelRunner = (input: {
  validationFacade: PreloadSettingsValidationFacade;
  resolveConfig: () => { apiKey: string; baseUrl: string };
  /** 中文：把单模型验证发现的能力合并到当前来源缓存。 */
  onModelCapability?: (model: string, capability: AuthModelCapability) => void;
  /** 中文：在首次异步等待前冻结回写凭据，防止结果进入后来选中的凭据。 */
  captureModelCapabilitySink?: () => (
    model: string,
    capability: AuthModelCapability
  ) => void;
}) => {
  return async (
    model: string,
    options?: OllamaModelValidationOptions
  ): Promise<{ ok: boolean; errorCode?: AppErrorCode }> => {
    const publishCapability =
      input.captureModelCapabilitySink?.() ?? input.onModelCapability;
    const config = {
      ...input.resolveConfig(),
      ...options?.configOverride,
    };
    const result = await input.validationFacade.validateProviderModel(
      'ollama',
      {
        providerConfigs: {
          ollama: {
            apiKey: config.apiKey,
            baseUrl: config.baseUrl,
            model,
          },
        },
      }
    );
    const capability = result.modelCapabilities?.[model];
    if (result.ok && capability) {
      publishCapability?.(model, capability);
    }
    return { ok: result.ok, errorCode: result.error?.code };
  };
};
