// STT Provider catalog synchronization logic.
import type { AuthProviderCatalogSnapshot } from 'shared/auth/types';
import {
  type CapabilityBinding,
  createCapabilityBindingId,
  isCapabilityBindingUsable,
} from 'shared/capabilities/capabilitySelection';
import { createLocalSttCapabilityBindingsToUpsert } from 'shared/stt/localCapabilityBindings';
import {
  STT_PROVIDER_CAPABILITIES,
  getSttServiceRuntimeBindingKey,
  isSttLocalOnlyProvider,
  isSttServerManagedProviderId,
} from 'shared/stt/providerCapabilities';
import type { SttProviderId } from 'shared/stt/types';
import { mergeServerProviders } from '../providerSelection';
import type { SettingsStore } from '../syncProviderCatalogTypes';

export type SttCatalogSyncInput = {
  catalog: AuthProviderCatalogSnapshot;
  settings: SettingsStore;
  getLatestSettings: () => SettingsStore;
  rememberedProvider?: string | null;
  rememberedSource?: 'byok' | 'server' | null;
  serverSyncedAt: number;
  /** 中文：当前 Preload Registry 已实际注册的 Provider:Service 复合键。 */
  runtimeSttServiceKeys?: readonly string[];
};

export type SttCatalogSyncResult = {
  sttServerProviders: SttProviderId[];
  nextSttProviders: SttProviderId[];
};

const includeRememberedByokProvider = <T extends string>(input: {
  providers: T[];
  rememberedProvider: string | null | undefined;
  rememberedSource: string | null | undefined;
  hasRequiredModel: boolean;
  domainProviders: string[] | undefined;
}): T[] => {
  if (input.rememberedSource !== 'byok') {
    return input.providers;
  }
  const provider = input.rememberedProvider?.trim();
  if (!provider || !input.hasRequiredModel) {
    return input.providers;
  }
  if (input.domainProviders && !input.domainProviders.includes(provider)) {
    return input.providers;
  }
  if (input.providers.includes(provider as T)) {
    return input.providers;
  }
  return [...input.providers, provider as T];
};

const normalizeRuntimeServiceKey = (value: string): string =>
  value.trim().toLowerCase();

/** 中文：从统一能力声明解析 Binding 对应的运行时 Service 键。 */
const resolveDeclaredRuntimeServiceKey = (
  /** 中文：Binding 所属 Provider 标识。 */
  providerId: string,
  /** 中文：Binding 指向的 Service 标识。 */
  serviceId: string
): string | null => {
  const capability = STT_PROVIDER_CAPABILITIES[providerId as SttProviderId];
  const service = capability?.services.find(
    item => item.serviceId === serviceId
  );
  return service
    ? normalizeRuntimeServiceKey(
        getSttServiceRuntimeBindingKey(providerId, service)
      )
    : null;
};

/**
 * 中文：从当前应用实例的 STT Registry 解析可用本地 Provider。
 *
 * 账户目录不包含本地能力；只有能力声明和实际 Registry 同时确认时，
 * 设置同步才允许生成本地 Provider/Service 卡片。
 */
const resolveRuntimeLocalProviders = (
  /** 中文：Preload Registry 已注册的 Provider:Service 复合键。 */
  runtimeSttServiceKeys: readonly string[]
): SttProviderId[] => {
  const runtimeKeys = new Set(
    runtimeSttServiceKeys.map(normalizeRuntimeServiceKey)
  );
  return Object.entries(STT_PROVIDER_CAPABILITIES)
    .filter(([providerId, capability]) =>
      capability.services.some(
        service =>
          service.supportedSources.includes('local') &&
          runtimeKeys.has(
            normalizeRuntimeServiceKey(
              getSttServiceRuntimeBindingKey(providerId, service)
            )
          )
      )
    )
    .map(([providerId]) => providerId as SttProviderId);
};

/**
 * Synchronizes STT provider catalog with settings.
 * Merges server-managed providers with current providers,
 * updates STT provider configurations.
 */
export const syncSttProviderCatalog = (
  input: SttCatalogSyncInput
): SttCatalogSyncResult => {
  const { catalog, settings, getLatestSettings, serverSyncedAt } = input;
  const initialSettings = settings;
  const runtimeSttServiceKeys = input.runtimeSttServiceKeys ?? [];
  const runtimeLocalProviders = resolveRuntimeLocalProviders(
    runtimeSttServiceKeys
  );
  const runtimeLocalServiceKeys = new Set(
    runtimeSttServiceKeys.map(normalizeRuntimeServiceKey)
  );

  const sttDomainCatalog = catalog.providersByDomain?.stt;
  const sttServerCatalog =
    sttDomainCatalog?.serverManagedProviders ?? catalog.sttProviders;

  const sttServerProviders = Array.from(
    new Set(
      sttServerCatalog
        .map(provider => provider.trim().toLowerCase())
        .filter(isSttServerManagedProviderId)
    )
  ) as SttProviderId[];

  const formalNonServerProviders = Object.values(
    initialSettings.capabilityBindingsById ?? {}
  )
    .filter(binding => {
      if (binding.domain !== 'stt' || !isCapabilityBindingUsable(binding)) {
        return false;
      }
      if (binding.source === 'byok') {
        return true;
      }
      if (binding.source !== 'local') {
        return false;
      }
      const runtimeServiceKey = resolveDeclaredRuntimeServiceKey(
        binding.providerId,
        binding.serviceId
      );
      return (
        runtimeServiceKey !== null &&
        runtimeLocalServiceKeys.has(runtimeServiceKey)
      );
    })
    .map(binding => binding.providerId as SttProviderId);
  const currentSttProviders = (
    initialSettings.availableProvidersByDomain.stt as SttProviderId[]
  ).filter(
    providerId =>
      !isSttLocalOnlyProvider(providerId) ||
      runtimeLocalProviders.includes(providerId)
  );
  const mergedSttProviders = mergeServerProviders({
    // 中文：已验证的 local/BYOK Binding 即使未出现在账户 Server 目录中，也必须保留。
    current: mergeServerProviders({
      current: currentSttProviders,
      incoming: [...formalNonServerProviders, ...runtimeLocalProviders],
    }),
    incoming: sttServerProviders,
  });

  // Include remembered BYOK provider if applicable
  const nextSttProviders = includeRememberedByokProvider<SttProviderId>({
    providers: mergedSttProviders,
    rememberedProvider: input.rememberedProvider,
    rememberedSource: input.rememberedSource,
    hasRequiredModel: true,
    domainProviders: sttDomainCatalog?.providers,
  });

  // Update STT provider settings
  settings.setDomainAvailableProviders('stt', nextSttProviders);
  settings.setDomainServerManagedProviders('stt', sttServerProviders);

  const syncStaticServiceBindings = (
    /** 中文：能力目录中需要生成 Binding 的 Provider。 */
    providerId: SttProviderId,
    /** 中文：服务端目录明确开放的 Service。 */
    declaredServiceIds: readonly string[]
  ): void => {
    const capability = STT_PROVIDER_CAPABILITIES[providerId];
    if (!capability || !capability.services.length) {
      return;
    }
    const latestSettings = getLatestSettings();
    for (const service of capability.services) {
      if (!service.supportedSources.includes('server')) {
        continue;
      }
      if (!declaredServiceIds.includes(service.serviceId)) {
        continue;
      }
      const bindingId = createCapabilityBindingId({
        domain: 'stt',
        providerId,
        serviceId: service.serviceId,
        source: 'server',
      });
      const binding: CapabilityBinding = {
        bindingId,
        domain: 'stt',
        providerId,
        serviceId: service.serviceId,
        source: 'server',
        validation: 'valid',
      };
      const existing = latestSettings.capabilityBindingsById?.[bindingId];
      if (
        !existing ||
        existing.validation !== 'valid' ||
        existing.providerId !== providerId ||
        existing.serviceId !== service.serviceId ||
        existing.source !== 'server'
      ) {
        // 中文：Server 目录已确认能力可用，生成不含长期密钥的静态 Binding。
        settings.upsertCapabilityBinding(binding);
      }
    }
  };

  for (const provider of sttServerProviders) {
    const declaredServiceIds =
      sttDomainCatalog?.providerConfigs?.[provider]?.serviceIds ?? [];
    syncStaticServiceBindings(provider, declaredServiceIds);
  }
  const declaredServerBindingIds = new Set<string>();
  for (const provider of sttServerProviders) {
    const declaredServiceIds =
      sttDomainCatalog?.providerConfigs?.[provider]?.serviceIds ?? [];
    for (const service of STT_PROVIDER_CAPABILITIES[provider]?.services ?? []) {
      if (
        service.supportedSources.includes('server') &&
        declaredServiceIds.includes(service.serviceId)
      ) {
        declaredServerBindingIds.add(
          createCapabilityBindingId({
            domain: 'stt',
            providerId: provider,
            serviceId: service.serviceId,
            source: 'server',
          })
        );
      }
    }
  }
  const latestBindings = getLatestSettings().capabilityBindingsById ?? {};
  const staleServerBindingIds = Object.values(latestBindings)
    .filter(
      binding =>
        binding.domain === 'stt' &&
        binding.source === 'server' &&
        !declaredServerBindingIds.has(binding.bindingId)
    )
    .map(binding => binding.bindingId);
  if (staleServerBindingIds.length > 0) {
    // 中文：移除精确 Binding 时同步清理其正式选择及旧 UI 投影，不影响其他来源。
    settings.removeCapabilityBindingsById(staleServerBindingIds);
  }
  const localBindingsToUpsert = createLocalSttCapabilityBindingsToUpsert({
    /** 中文：只尝试当前应用 Registry 已声明的本地 Provider。 */
    providerIds: runtimeLocalProviders,
    runtimeServiceKeys: runtimeSttServiceKeys,
    existingBindings: getLatestSettings().capabilityBindingsById ?? {},
  });
  for (const binding of localBindingsToUpsert) {
    settings.upsertCapabilityBinding(binding);
  }

  // Update last validated timestamps
  if (sttServerProviders.length > 0) {
    const latestSettings = getLatestSettings();
    const nextSttLastValidatedAt = {
      ...latestSettings.sttLastValidatedAt,
    };
    for (const provider of sttServerProviders) {
      nextSttLastValidatedAt[provider] = serverSyncedAt;
    }
    settings.setSttLastValidatedAt(nextSttLastValidatedAt);
  }

  return {
    sttServerProviders,
    nextSttProviders,
  };
};
