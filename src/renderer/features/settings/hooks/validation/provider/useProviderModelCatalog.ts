/** 中文：按能力域、来源和凭据同步模型目录，BYOK 发现复用既有刷新器。 */
import { useCallback, useMemo } from 'react';
import { replaceProviderModelCatalogs } from 'renderer/application/domain/providers/modelCatalogSync';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import type { PreloadSettingsValidationFacade } from 'renderer/facade/domain/SettingsFacade';
import type { AiProviderId } from 'shared/ai/types';
import type {
  CapabilityCredentialIdentity,
  CapabilityModelCatalogSource,
  CapabilityModelCatalogWrite,
  ModelCatalogsByDomain,
} from 'shared/capabilities/modelCatalog';
import type {
  UseProviderValidationInput,
  ProviderValidationRuntimeConfigs,
} from '../providerValidationTypes';
import type { useProviderModelCapabilities } from './useProviderModelCapabilities';
import { createByokModelCatalogRefresher } from './byokModelCatalogRefresh';
import { resolveProviderRuntimeConfig } from './providerValidationPolicies';
import { resolveSelectedByokCredentialIdentity } from './selectedByokCredentialIdentity';
/** 中文：目录 IO 与写入共用精确身份，不影响当前选中的业务路由。 */
export const useProviderModelCatalog = (
  /** 中文：来源选择与目录 Store 写入端口。 */ input: Pick<
    UseProviderValidationInput,
    | 'aiProviderSourceByDomain'
    | 'setCapabilityModelCatalog'
    | 'providerRuntimeConfigs'
  >,
  /** 中文：组合根推导出的运行地址。 */ providerRuntimeConfigById: ProviderValidationRuntimeConfigs,
  /** 中文：受限目录发现 IO。 */ validationFacade: PreloadSettingsValidationFacade,
  /** 中文：能力元数据共用写入入口。 */ syncProviderModelCapabilities: ReturnType<
    typeof useProviderModelCapabilities
  >['syncProviderModelCapabilities']
) => {
  const {
    aiProviderSourceByDomain,
    setCapabilityModelCatalog,
    providerRuntimeConfigs,
  } = input;
  const syncProviderModelCatalog = useCallback(
    (
      providerId: AiProviderId,
      modelCatalogsByDomain: ModelCatalogsByDomain,
      source: CapabilityModelCatalogSource = aiProviderSourceByDomain[
        providerId
      ] ?? 'byok',
      credential?: CapabilityCredentialIdentity
    ) => {
      const exactCredential =
        source === 'byok'
          ? (credential ?? resolveSelectedByokCredentialIdentity(providerId))
          : undefined;
      if (source === 'byok' && !exactCredential) {
        // 中文：未冻结具体 BYOK 凭据时拒绝发布/清理共享缓存。
        return;
      }
      const writeCatalog = (write: CapabilityModelCatalogWrite) => {
        if (
          write.domain !== 'ai' &&
          write.domain !== 'embedding' &&
          write.domain !== 'tts'
        ) {
          return;
        }
        setCapabilityModelCatalog(
          write.domain,
          write.providerId as AiProviderId,
          write.source,
          write.models,
          write.source === 'byok' ? write.credential : undefined
        );
      };
      if (source === 'server') {
        replaceProviderModelCatalogs({
          providerId,
          source,
          modelCatalogsByDomain,
          domains: Object.keys(modelCatalogsByDomain).length
            ? (Object.keys(
                modelCatalogsByDomain
              ) as (keyof ModelCatalogsByDomain)[])
            : undefined,
          setCapabilityModelCatalog: writeCatalog,
        });
      } else if (exactCredential) {
        replaceProviderModelCatalogs({
          providerId,
          source,
          credential: exactCredential,
          modelCatalogsByDomain,
          domains: Object.keys(modelCatalogsByDomain).length
            ? (Object.keys(
                modelCatalogsByDomain
              ) as (keyof ModelCatalogsByDomain)[])
            : undefined,
          setCapabilityModelCatalog: writeCatalog,
        });
      }
    },
    [
      aiProviderSourceByDomain,
      resolveSelectedByokCredentialIdentity,
      setCapabilityModelCatalog,
    ]
  );
  const refreshByokModelCatalog = useMemo(
    () =>
      createByokModelCatalogRefresher({
        getModelCatalogs: () =>
          useSettingsStore.getState().capabilityModelCatalogs,
        getModelCapabilities: () =>
          useSettingsStore.getState().aiModelCapabilitiesBySource,
        resolveRuntimeCredential: ({
          providerId,
          credentialId,
          secretsProfileId,
          legacyBaseUrl,
        }) => {
          const secretsApi = window.App?.byokSecrets;
          return secretsApi?.resolveAiRuntimeCredential
            ? secretsApi.resolveAiRuntimeCredential(
                providerId,
                credentialId,
                legacyBaseUrl,
                secretsProfileId
              )
            : Promise.resolve(null);
        },
        listProviderModels: (providerId, config) =>
          validationFacade.listProviderModels(providerId, config),
        replaceModelCatalogs: (providerId, source, catalogs, credential) =>
          syncProviderModelCatalog(providerId, catalogs, source, credential),
        replaceModelCapabilities: (providerId, capabilities, credential) =>
          syncProviderModelCapabilities(
            providerId,
            capabilities,
            'byok',
            credential
          ),
        getLegacyBaseUrl: providerId =>
          providerRuntimeConfigById[providerId]?.baseUrl?.trim() ||
          resolveProviderRuntimeConfig(providerId, providerRuntimeConfigs)
            .baseUrl,
      }),
    [
      providerRuntimeConfigById,
      providerRuntimeConfigs,
      syncProviderModelCapabilities,
      syncProviderModelCatalog,
      validationFacade,
    ]
  );
  return { syncProviderModelCatalog, refreshByokModelCatalog };
};
