/** 中文：Server 模型目录订阅拥有异步失效边界，不接触 BYOK 凭据。 */
import { useMemo, useEffect } from 'react';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import { getCapabilityModelCatalog } from 'shared/capabilities/modelCatalog';
import type { PreloadSettingsValidationFacade } from 'renderer/facade/domain/SettingsFacade';
import type {
  UseProviderValidationInput,
  ProviderValidationRuntimeConfigs,
} from '../providerValidationTypes';
import type { useProviderModelCatalog } from './useProviderModelCatalog';
import type { useProviderModelCapabilities } from './useProviderModelCapabilities';
import {
  isProviderServerModelCatalogEnabled,
  resolveProviderServerCatalogConfig,
} from './providerValidationPolicies';
/** 中文：只同步已声明且已授权的 Server 来源，卸载后丢弃迟到响应。 */
export const useProviderServerCatalogSync = (options: {
  /** 中文：已授权的 Provider 及 Server 地址。 */ input: Pick<
    UseProviderValidationInput,
    | 'aiAvailableProviders'
    | 'aiServerManagedProviders'
    | 'aiProviderSourceByDomain'
    | 'providerServerBaseUrls'
  >;
  /** 中文：本实例的运行配置。 */ providerRuntimeConfigById: ProviderValidationRuntimeConfigs;
  /** 中文：目录 IO。 */ validationFacade: PreloadSettingsValidationFacade;
  /** 中文：目录写入入口。 */ syncProviderModelCatalog: ReturnType<
    typeof useProviderModelCatalog
  >['syncProviderModelCatalog'];
  /** 中文：能力元数据写入入口。 */ syncProviderModelCapabilities: ReturnType<
    typeof useProviderModelCapabilities
  >['syncProviderModelCapabilities'];
}) => {
  const {
    providerRuntimeConfigById,
    validationFacade,
    syncProviderModelCatalog,
    syncProviderModelCapabilities,
  } = options;
  const {
    aiAvailableProviders,
    aiServerManagedProviders,
    aiProviderSourceByDomain,
    providerServerBaseUrls,
  } = options.input;
  const serverCatalogWatchKey = useMemo(
    () =>
      aiAvailableProviders
        .filter(providerId => isProviderServerModelCatalogEnabled(providerId))
        .map(
          providerId =>
            `${providerId}:${aiProviderSourceByDomain[providerId] ?? 'byok'}:${
              providerServerBaseUrls[providerId] ?? ''
            }:${
              aiServerManagedProviders.includes(providerId) ? 'server' : 'byok'
            }`
        )
        .join('|'),
    [
      aiAvailableProviders,
      aiProviderSourceByDomain,
      providerServerBaseUrls,
      aiServerManagedProviders,
    ]
  );

  useEffect(() => {
    const providerIds = aiAvailableProviders.filter(
      providerId =>
        isProviderServerModelCatalogEnabled(providerId) &&
        aiServerManagedProviders.includes(providerId) &&
        aiProviderSourceByDomain[providerId] === 'server'
    );
    if (providerIds.length === 0) {
      return;
    }
    let cancelled = false;
    void (async () => {
      await Promise.all(
        providerIds.map(async providerId => {
          if (getCapabilityModelCatalog({ catalogs: useSettingsStore.getState().capabilityModelCatalogs, domain: 'ai', providerId, source: 'server' }) !== undefined) return;
          const config = resolveProviderServerCatalogConfig({
            providerId,
            providerRuntimeConfigs: providerRuntimeConfigById,
            providerServerBaseUrls,
            aiProviderSource: aiProviderSourceByDomain,
            aiServerManagedProviders,
          });
          if (!config.baseUrl.trim()) {
            return;
          }
          const result = await validationFacade.listProviderModels(providerId, {
            providerConfigs: {
              [providerId]: {
                baseUrl: config.baseUrl.trim(),
              },
            },
          }).catch(() => null);
          if (cancelled) {
            return;
          }
          if (!result?.ok || !result.models) {
            return;
          }
          syncProviderModelCatalog(
            providerId,
            result.modelCatalogsByDomain ?? {},
            'server'
          );
          syncProviderModelCapabilities(
            providerId,
            result.modelCapabilities ?? null,
            'server'
          );
        })
      );
    })();
    return () => {
      cancelled = true;
    };
  }, [
    serverCatalogWatchKey,
    syncProviderModelCatalog,
    syncProviderModelCapabilities,
    validationFacade,
  ]);
};
