type ProviderConfigValue = {
  baseUrl?: string;
  model?: string;
};

/** 中文：旧快照允许携带明文密钥；只用于迁移读取，不得进入归一化结果。 */
type LegacyProviderConfigValue = ProviderConfigValue & {
  /** 中文：旧版持久化的 API Key，仅用于识别并丢弃。 */
  apiKey?: string;
};

type LegacyStringFieldKey =
  | 'openAiApiKey'
  | 'openAiBaseUrl'
  | 'openAiModel'
  | 'claudeApiKey'
  | 'claudeBaseUrl'
  | 'claudeModel'
  | 'ollamaApiKey'
  | 'ollamaBaseUrl'
  | 'ollamaModel'
  | 'volcengineApiKey'
  | 'volcengineBaseUrl'
  | 'volcengineModel'
  | 'aliyunApiKey'
  | 'aliyunBaseUrl'
  | 'aliyunModel';

export type AiProviderLegacySnapshotFields = {
  openAiApiKey?: string;
  openAiBaseUrl?: string;
  openAiModel?: string;
  claudeApiKey?: string;
  claudeBaseUrl?: string;
  claudeModel?: string;
  ollamaApiKey?: string;
  ollamaBaseUrl?: string;
  ollamaModel?: string;
  volcengineApiKey?: string;
  volcengineBaseUrl?: string;
  volcengineModel?: string;
  aliyunApiKey?: string;
  aliyunBaseUrl?: string;
  aliyunModel?: string;
  providerConfigs?: Record<string, LegacyProviderConfigValue | undefined>;
};

type LegacyProviderConfigFieldMap = Record<
  string,
  {
    apiKey?: LegacyStringFieldKey;
    baseUrl?: LegacyStringFieldKey;
    model?: LegacyStringFieldKey;
  }
>;

export const AI_PROVIDER_LEGACY_CONFIG_FIELDS: LegacyProviderConfigFieldMap = {
  openai: {
    apiKey: 'openAiApiKey',
    baseUrl: 'openAiBaseUrl',
    model: 'openAiModel',
  },
  claude: {
    apiKey: 'claudeApiKey',
    baseUrl: 'claudeBaseUrl',
    model: 'claudeModel',
  },
  ollama: {
    apiKey: 'ollamaApiKey',
    baseUrl: 'ollamaBaseUrl',
    model: 'ollamaModel',
  },
  volcengine: {
    apiKey: 'volcengineApiKey',
    baseUrl: 'volcengineBaseUrl',
    model: 'volcengineModel',
  },
  aliyun: {
    apiKey: 'aliyunApiKey',
    baseUrl: 'aliyunBaseUrl',
    model: 'aliyunModel',
  },
};

const readLegacyProviderConfig = (
  snapshot: AiProviderLegacySnapshotFields,
  providerId: string
): ProviderConfigValue => {
  const fields = AI_PROVIDER_LEGACY_CONFIG_FIELDS[providerId];
  if (!fields) {
    return {};
  }
  return {
    baseUrl: fields.baseUrl ? snapshot[fields.baseUrl] : undefined,
    model: fields.model ? snapshot[fields.model] : undefined,
  };
};

/**
 * 中文注释：把历史顶层 provider 字段折叠进 providerConfigs，迁移边界只保留在 shared helper。
 */
export const normalizeAiProviderConfigsFromSnapshot = (input: {
  snapshot: AiProviderLegacySnapshotFields;
  normalizeProviderId: (providerId: unknown) => string;
  preferLegacyValues?: boolean;
}): Record<string, ProviderConfigValue> => {
  const normalized: Record<string, ProviderConfigValue> = {};
  for (const [providerId, config] of Object.entries(
    input.snapshot.providerConfigs ?? {}
  )) {
    if (!config || typeof config !== 'object') {
      continue;
    }
    normalized[input.normalizeProviderId(providerId)] = {
      baseUrl: config.baseUrl,
      model: config.model,
    };
  }

  for (const providerId of Object.keys(AI_PROVIDER_LEGACY_CONFIG_FIELDS)) {
    const normalizedProviderId = input.normalizeProviderId(providerId);
    const previous = normalized[normalizedProviderId] ?? {};
    const legacyConfig = readLegacyProviderConfig(
      input.snapshot,
      normalizedProviderId
    );
    const preferLegacyValues = input.preferLegacyValues ?? false;
    normalized[normalizedProviderId] = {
      baseUrl: preferLegacyValues
        ? (legacyConfig.baseUrl ?? previous.baseUrl)
        : (previous.baseUrl ?? legacyConfig.baseUrl),
      model: preferLegacyValues
        ? (legacyConfig.model ?? previous.model)
        : (previous.model ?? legacyConfig.model),
    };
  }

  return normalized;
};

export const hasLegacyAiProviderConfigFields = (
  snapshot: AiProviderLegacySnapshotFields
): boolean =>
  Object.values(AI_PROVIDER_LEGACY_CONFIG_FIELDS).some(fields =>
    (['apiKey', 'baseUrl', 'model'] as const).some(fieldName => {
      const snapshotKey = fields[fieldName];
      return Boolean(snapshotKey && snapshot[snapshotKey]);
    })
  );
