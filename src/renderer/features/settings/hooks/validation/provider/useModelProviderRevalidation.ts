/** 中文：重验卡片冻结的 Binding，目录发布与能力同步保持独立端口。 */
import { useCallback } from 'react';
import { capabilityHealthRegistry } from 'renderer/application/domain/providers/capabilityHealthRegistry';
import { publishModelCatalogProbe } from 'renderer/application/domain/providers/providerHealthState';
import type { PreloadSettingsValidationFacade } from 'renderer/facade/domain/SettingsFacade';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import type { AiProviderId } from 'shared/ai/types';
import type { CapabilityBinding } from 'shared/capabilities/capabilitySelection';
import { BUILTIN_AI_PROVIDER_MANIFESTS } from 'shared/providers';
import type {
  ModelProviderRevalidationResult,
  ProviderValidationRuntimeConfigs,
} from '../providerValidationTypes';
import type { useProviderModelCapabilities } from './useProviderModelCapabilities';
import type { useProviderModelCatalog } from './useProviderModelCatalog';
import { capabilityRuntimeHealthKey } from '../../capabilityRuntimeHealthKey';
/** 中文：重验依赖不持有选择写入权限。 */
export const useModelProviderRevalidation = (input: {
  /** 中文：默认服务地址。 */ providerRuntimeConfigById: ProviderValidationRuntimeConfigs;
  /** 中文：受限模型目录 IO。 */ validationFacade: PreloadSettingsValidationFacade;
  /** 中文：精确目录发布入口。 */ syncProviderModelCatalog: ReturnType<
    typeof useProviderModelCatalog
  >['syncProviderModelCatalog'];
  /** 中文：精确能力元数据入口。 */ syncProviderModelCapabilities: ReturnType<
    typeof useProviderModelCapabilities
  >['syncProviderModelCapabilities'];
}) => {
  const {
    providerRuntimeConfigById,
    validationFacade,
    syncProviderModelCatalog,
    syncProviderModelCapabilities,
  } = input;
  const revalidateModelProvider = useCallback(
    async (
      /** 中文：卡片对应的 Provider。 */
      providerId: AiProviderId,
      /** 中文：卡片冻结的准确身份；不要求它仍处于选中状态。 */
      target: CapabilityBinding
    ): Promise<ModelProviderRevalidationResult> => {
      const settings = useSettingsStore.getState();
      const binding = target;
      if (
        !binding ||
        (binding.domain !== 'embedding' && binding.domain !== 'ai') ||
        binding.providerId !== providerId ||
        binding.source !== 'byok'
      ) {
        return { status: 'no_active_binding' };
      }

      const modelId = (binding.modelId ?? '').trim();
      const credentialId = binding.credentialId?.trim();
      const secretsProfileId = binding.secretsProfileId?.trim();
      if (!credentialId || !secretsProfileId) {
        return { status: 'credentials_missing' };
      }
      /** 中文：探测结果只传播到这份凭据的已保存绑定，不触碰其他来源和选择。 */
      const publishFailure = (
        failure:
          | 'validation_failed'
          | 'service_unreachable'
          | 'catalog_refresh_failed'
          | 'credentials_missing'
      ) => {
        publishModelCatalogProbe({
          settings: useSettingsStore.getState(),
          providerId,
          credential: { credentialId, secretsProfileId },
          failure,
        });
        return { status: failure };
      };

      const manifest = BUILTIN_AI_PROVIDER_MANIFESTS[providerId];
      if (
        !manifest?.sourceCapabilities.byok ||
        !manifest.domains.includes(binding.domain) ||
        !manifest.validationAdapter.listModels?.supported
      ) {
        return { status: 'validation_failed' };
      }

      const resolveRuntimeCredential =
        window.App?.byokSecrets?.resolveAiRuntimeCredential;
      if (!resolveRuntimeCredential) {
        return { status: 'credentials_missing' };
      }
      const legacyBaseUrl =
        providerRuntimeConfigById[providerId]?.baseUrl?.trim() ?? '';
      let runtimeCredential: { apiKey: string; baseUrl: string } | null;
      try {
        runtimeCredential = await resolveRuntimeCredential(
          providerId,
          credentialId,
          legacyBaseUrl,
          secretsProfileId
        );
      } catch {
        return publishFailure('validation_failed');
      }
      if (!runtimeCredential) {
        return publishFailure('credentials_missing');
      }
      if (
        manifest.requestPolicy.byokApiKeyRequired &&
        !runtimeCredential.apiKey.trim()
      ) {
        return { status: 'credentials_missing' };
      }

      let result: Awaited<
        ReturnType<typeof validationFacade.listProviderModels>
      >;
      try {
        result = await validationFacade.listProviderModels(providerId, {
          modelDomain: binding.domain,
          providerConfigs: {
            [providerId]: {
              apiKey: runtimeCredential.apiKey.trim(),
              baseUrl: runtimeCredential.baseUrl.trim() || legacyBaseUrl,
              model: '',
            },
          },
        });
      } catch {
        return publishFailure('catalog_refresh_failed');
      }
      if (!result.ok) {
        return publishFailure(
          result.error?.reason === 'ollama_connection_refused'
            ? 'service_unreachable'
            : !result.error ||
                ['retryable', 'timeout'].includes(result.error.code)
              ? 'catalog_refresh_failed'
              : 'validation_failed'
        );
      }

      const credential = { secretsProfileId, credentialId };
      const modelCatalogsByDomain = result.modelCatalogsByDomain ?? {};
      publishModelCatalogProbe({
        settings: useSettingsStore.getState(),
        providerId,
        credential,
        catalogs: modelCatalogsByDomain,
      });
      // 中文：目录和能力元数据都按当前 Binding 的凭据身份隔离保存。
      syncProviderModelCatalog(
        providerId,
        modelCatalogsByDomain,
        'byok',
        credential
      );
      syncProviderModelCapabilities(
        providerId,
        result.modelCapabilities ?? null,
        'byok',
        credential
      );

      const latestSettings = useSettingsStore.getState();
      const latestBinding =
        latestSettings.capabilityBindingsById[binding.bindingId];
      if (
        settings.capabilityBindingsById[binding.bindingId] &&
        (!latestBinding || latestBinding.modelId !== binding.modelId)
      ) {
        return { status: 'no_active_binding' };
      }
      const models = modelCatalogsByDomain[binding.domain] ?? [];
      const healthKey =
        latestBinding && modelId
          ? capabilityRuntimeHealthKey(
              latestBinding,
              modelId,
              latestSettings.providerConfigs
            )
          : '';
      if (healthKey && models.length)
        capabilityHealthRegistry.record(
          healthKey,
          models.includes(modelId) ? 'healthy' : 'unavailable',
          models.includes(modelId) ? null : 'model_missing',
          Date.now()
        );
      if (models.length === 0) return { status: 'catalog_empty' };
      if (!modelId) return { status: 'model_missing' };
      if (!models.includes(modelId)) return { status: 'model_unavailable' };
      // 中文：验证时间只写入请求开始时冻结的精确绑定，不覆盖其他凭据或能力。
      if (latestBinding)
        latestSettings.upsertCapabilityBinding({
          ...latestBinding,
          lastVerifiedAt: Date.now(),
        });
      return { status: 'valid' };
    },
    [
      providerRuntimeConfigById,
      syncProviderModelCapabilities,
      syncProviderModelCatalog,
      validationFacade,
    ]
  );
  return revalidateModelProvider;
};
