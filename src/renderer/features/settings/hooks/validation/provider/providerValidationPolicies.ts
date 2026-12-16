// Shared provider validation policy registry for settings validation hooks.
import type { AiProviderId } from 'shared/ai/types';
import {
  BUILTIN_AI_PROVIDER_IDS,
  BUILTIN_AI_PROVIDER_MANIFESTS,
} from 'shared/providers';

export type RuntimeConfig = { apiKey: string; baseUrl: string; model: string };
/** 中文：设置层可持久化的 Provider 配置，不含 API Key 等敏感字段。 */
export type ProviderRuntimeConfigSettings = Partial<
  Pick<RuntimeConfig, 'baseUrl' | 'model'>
>;

/**
 * Derive default base URLs from manifest runtimeDefaults.
 */
const deriveProviderDefaultBaseUrls = (): Record<
  AiProviderId,
  string | undefined
> => {
  const result: Record<AiProviderId, string | undefined> = {} as Record<
    AiProviderId,
    string | undefined
  >;
  for (const providerId of BUILTIN_AI_PROVIDER_IDS) {
    const manifest = BUILTIN_AI_PROVIDER_MANIFESTS[providerId];
    result[providerId] = manifest?.runtimeDefaults?.baseUrl;
  }
  return result;
};

const PROVIDER_DEFAULT_BASE_URLS = deriveProviderDefaultBaseUrls();

/**
 * Derive model-list-required flag from manifest.validationAdapter.modelListRequired.
 */
const deriveModelListRequiredAfterValidate = (): Record<
  AiProviderId,
  boolean
> => {
  const result: Record<AiProviderId, boolean> = {} as Record<
    AiProviderId,
    boolean
  >;
  for (const providerId of BUILTIN_AI_PROVIDER_IDS) {
    const manifest = BUILTIN_AI_PROVIDER_MANIFESTS[providerId];
    result[providerId] =
      manifest?.validationAdapter?.modelListRequired ?? false;
  }
  return result;
};

const MODEL_LIST_REQUIRED_AFTER_VALIDATE =
  deriveModelListRequiredAfterValidate();

/** 中文：从 Manifest 声明推导可由运行时拉取模型目录的 Server Provider。 */
const SERVER_MODEL_CATALOG_PROVIDERS: Partial<Record<AiProviderId, true>> =
  Object.fromEntries(
    BUILTIN_AI_PROVIDER_IDS.filter(providerId => {
      const manifest = BUILTIN_AI_PROVIDER_MANIFESTS[providerId];
      return Boolean(
        manifest?.sourceCapabilities.server &&
          manifest.validationAdapter.listModels?.supported &&
          manifest.validationAdapter.listModels?.capabilityDiscovery
      );
    }).map(providerId => [providerId, true])
  );

/**
 * Derive secret fields from manifest.ui.byokAdd.fields or manifest.secretFields.
 * The encrypted credential also retains the endpoint used during validation so
 * a frozen credential reference always resolves to the same provider address.
 */
const deriveProviderByokSecretFields = (): Record<
  AiProviderId,
  Array<keyof RuntimeConfig>
> => {
  const result: Record<AiProviderId, Array<keyof RuntimeConfig>> = {} as Record<
    AiProviderId,
    Array<keyof RuntimeConfig>
  >;
  for (const providerId of BUILTIN_AI_PROVIDER_IDS) {
    const manifest = BUILTIN_AI_PROVIDER_MANIFESTS[providerId];
    const fields: Array<keyof RuntimeConfig> = [];

    if (manifest?.ui?.byokAdd?.fields?.includes('apiKey')) {
      fields.push('apiKey');
    }
    // 中文：连接地址与凭据一起加密保存，避免多个凭据共享可变 Provider 全局地址。
    if (manifest?.runtimeDefaults?.baseUrl) {
      fields.push('baseUrl');
    }

    result[providerId] = fields;
  }
  return result;
};

const PROVIDER_BYOK_SECRET_FIELDS = deriveProviderByokSecretFields();

const PROVIDER_REMOVE_RESET_POLICIES: Partial<
  Record<
    AiProviderId,
    {
      resetFields: Array<{
        field: 'baseUrl' | 'model';
        value: string;
      }>;
      clearModelWhenByokOnly: boolean;
      clearAvailableModelsWhenByokOnly: boolean;
    }
  >
> = {
  ollama: {
    resetFields: [{ field: 'baseUrl', value: 'http://localhost:11434' }],
    clearModelWhenByokOnly: true,
    clearAvailableModelsWhenByokOnly: true,
  },
};

export const resolveProviderRuntimeConfig = (
  providerId: AiProviderId,
  providerRuntimeConfigs: Partial<Record<AiProviderId, Partial<RuntimeConfig>>>
): RuntimeConfig => {
  const storedConfig = providerRuntimeConfigs[providerId] ?? {};
  const config: RuntimeConfig = {
    apiKey: storedConfig.apiKey ?? '',
    baseUrl: storedConfig.baseUrl ?? '',
    model: storedConfig.model ?? '',
  };
  const defaultBaseUrl = PROVIDER_DEFAULT_BASE_URLS[providerId];
  if (defaultBaseUrl && config.baseUrl.trim().length === 0) {
    return {
      ...config,
      baseUrl: defaultBaseUrl,
    };
  }
  return config;
};

export const isProviderModelListRequiredAfterValidate = (
  providerId: AiProviderId
): boolean => !!MODEL_LIST_REQUIRED_AFTER_VALIDATE[providerId];

export const isProviderServerModelCatalogEnabled = (
  providerId: AiProviderId
): boolean => Boolean(SERVER_MODEL_CATALOG_PROVIDERS[providerId]);

export const resolveProviderByokSecretPayload = (
  providerId: AiProviderId,
  providerRuntimeConfigs: Partial<Record<AiProviderId, Partial<RuntimeConfig>>>
): Record<string, string> => {
  const config = resolveProviderRuntimeConfig(
    providerId,
    providerRuntimeConfigs
  );
  const fields = PROVIDER_BYOK_SECRET_FIELDS[providerId] || [];
  const payload = fields.reduce(
    (payload, field) => {
      payload[field] = config[field];
      return payload;
    },
    {} as Record<string, string>
  );
  // 中文：即使 Provider 的添加表单不展示地址，也冻结验证时使用的默认地址。
  if (config.baseUrl.trim()) {
    payload.baseUrl = config.baseUrl.trim();
  }
  return payload;
};

export const resolveProviderServerCatalogConfig = (input: {
  providerId: AiProviderId;
  providerRuntimeConfigs: Partial<Record<AiProviderId, Partial<RuntimeConfig>>>;
  providerServerBaseUrls: Partial<Record<AiProviderId, string>>;
  aiProviderSource: Partial<Record<AiProviderId, 'byok' | 'server'>>;
  aiServerManagedProviders: AiProviderId[];
}): { apiKey: string; baseUrl: string } => {
  const runtimeConfig = resolveProviderRuntimeConfig(
    input.providerId,
    input.providerRuntimeConfigs
  );
  const useServerSource =
    input.aiProviderSource[input.providerId] === 'server' &&
    input.aiServerManagedProviders.includes(input.providerId);
  const serverBaseUrl = input.providerServerBaseUrls[input.providerId] ?? '';
  return {
    apiKey: useServerSource ? '' : runtimeConfig.apiKey,
    baseUrl: useServerSource ? serverBaseUrl : runtimeConfig.baseUrl,
  };
};

export const resolveProviderRemoveResetPolicy = (input: {
  providerId: AiProviderId;
  keepAsServerManaged: boolean;
}) => PROVIDER_REMOVE_RESET_POLICIES[input.providerId] ?? null;
