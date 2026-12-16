// Parser for auth provider catalog response.
import {
  normalizeAiProviderId,
  normalizeBuiltinAiProviderList,
} from 'shared/ai/providerId';
import type {
  AuthAiReserveEstimate,
  AuthAiReservePolicy,
  AuthDomainProviderCatalog,
  AuthModelCapabilities,
  AuthModelCapability,
  AuthProviderCatalogSnapshot,
} from 'shared/auth/types';

/**
 * Parses the provider catalog response payload.
 */
export const parseProviderCatalogResponse = (
  payload: unknown
): AuthProviderCatalogSnapshot | null => {
  if (!payload || typeof payload !== 'object') {
    return null;
  }
  const body = payload as {
    sttProviders?: unknown;
    aiProviders?: unknown;
    aiProviderConfigs?: unknown;
    providersByDomain?: unknown;
  };
  if (!Array.isArray(body.sttProviders)) {
    return null;
  }
  if (!Array.isArray(body.aiProviders)) {
    return null;
  }
  const sttProviders = body.sttProviders.filter(
    (value): value is string => typeof value === 'string'
  );
  const normalizedAiProviders = body.aiProviders.filter(
    (value): value is string => typeof value === 'string'
  );
  const aiProviders = normalizeBuiltinAiProviderList(normalizedAiProviders);
  const aiProviderConfigs: NonNullable<
    AuthProviderCatalogSnapshot['aiProviderConfigs']
  > = {};
  const rawConfigs =
    body.aiProviderConfigs &&
    typeof body.aiProviderConfigs === 'object' &&
    !Array.isArray(body.aiProviderConfigs)
      ? (body.aiProviderConfigs as Record<string, unknown>)
      : null;
  const parseReserveEstimate = (
    value: unknown
  ): AuthAiReserveEstimate | undefined => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return undefined;
    }
    const raw = value as {
      defaultAmount?: unknown;
      modelAmounts?: unknown;
    };
    if (
      typeof raw.defaultAmount !== 'number' ||
      !Number.isFinite(raw.defaultAmount) ||
      raw.defaultAmount <= 0
    ) {
      return undefined;
    }
    const modelAmounts: Record<string, number> = {};
    if (
      raw.modelAmounts &&
      typeof raw.modelAmounts === 'object' &&
      !Array.isArray(raw.modelAmounts)
    ) {
      for (const [model, amount] of Object.entries(raw.modelAmounts)) {
        if (
          typeof amount === 'number' &&
          Number.isFinite(amount) &&
          amount > 0
        ) {
          modelAmounts[model] = amount;
        }
      }
    }
    return {
      defaultAmount: raw.defaultAmount,
      modelAmounts,
    };
  };
  const parseAllowedModels = (value: unknown): string[] | undefined => {
    if (!Array.isArray(value)) {
      return undefined;
    }
    const models = value.filter(
      (entry): entry is string =>
        typeof entry === 'string' && entry.trim().length > 0
    );
    return models.length > 0 ? models : undefined;
  };
  const parseModelCapabilities = (
    value: unknown
  ): AuthModelCapabilities | undefined => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return undefined;
    }
    const capabilities: AuthModelCapabilities = {};
    const parseFiniteNumber = (raw: unknown): number | undefined =>
      typeof raw === 'number' && Number.isFinite(raw) ? raw : undefined;
    const parsePositiveInteger = (raw: unknown): number | undefined => {
      const value = parseFiniteNumber(raw);
      return value !== undefined && Number.isSafeInteger(value) && value > 0
        ? value
        : undefined;
    };
    const parseParameterCapability = (
      raw: unknown
    ): { supported: boolean; min?: number; max?: number } | undefined => {
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
        return undefined;
      }
      const record = raw as Record<string, unknown>;
      if (typeof record.supported !== 'boolean') {
        return undefined;
      }
      const min = parseFiniteNumber(record.min);
      const max = parseFiniteNumber(record.max);
      return {
        supported: record.supported,
        ...(min !== undefined ? { min } : {}),
        ...(max !== undefined ? { max } : {}),
      };
    };
    const parseReasoning = (raw: unknown): AuthModelCapability['reasoning'] => {
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
        return undefined;
      }
      const record = raw as Record<string, unknown>;
      if (
        record.supported !== undefined &&
        typeof record.supported !== 'boolean'
      ) {
        return undefined;
      }
      const efforts = Array.isArray(record.efforts)
        ? Array.from(
            new Set(
              record.efforts.filter(
                (entry): entry is 'low' | 'medium' | 'high' | 'max' =>
                  entry === 'low' ||
                  entry === 'medium' ||
                  entry === 'high' ||
                  entry === 'max'
              )
            )
          )
        : [];
      const control = ['toggle', 'fixed_on', 'fixed_off'].includes(
        String(record.control)
      )
        ? (record.control as 'toggle' | 'fixed_on' | 'fixed_off')
        : undefined;
      const maxBudgetTokens = parsePositiveInteger(record.maxBudgetTokens);
      const maxOutputTokens = parsePositiveInteger(record.maxOutputTokens);
      const defaultEffort = efforts.find(
        effort => effort === record.defaultEffort
      );
      if (
        record.supported === undefined &&
        !efforts.length &&
        maxBudgetTokens === undefined &&
        maxOutputTokens === undefined
      )
        return undefined;
      return {
        ...(typeof record.supported === 'boolean'
          ? { supported: record.supported }
          : {}),
        ...(typeof record.defaultEnabled === 'boolean'
          ? { defaultEnabled: record.defaultEnabled }
          : {}),
        ...(control ? { control } : {}),
        ...(efforts.length > 0 ? { efforts } : {}),
        ...(maxBudgetTokens !== undefined ? { maxBudgetTokens } : {}),
        ...(maxOutputTokens !== undefined ? { maxOutputTokens } : {}),
        ...(defaultEffort ? { defaultEffort } : {}),
      };
    };
    const parseGeneration = (
      raw: unknown
    ): AuthModelCapability['generation'] => {
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
        return undefined;
      }
      const record = raw as Record<string, unknown>;
      const temperature = parseParameterCapability(record.temperature);
      const topP = parseParameterCapability(record.topP);
      const stop =
        record.stop &&
        typeof record.stop === 'object' &&
        !Array.isArray(record.stop) &&
        typeof (record.stop as { supported?: unknown }).supported === 'boolean'
          ? {
              supported: (record.stop as { supported: boolean }).supported,
            }
          : undefined;
      if (!temperature && !topP && !stop) {
        return undefined;
      }
      return {
        ...(temperature ? { temperature } : {}),
        ...(topP ? { topP } : {}),
        ...(stop ? { stop } : {}),
      };
    };
    for (const [model, rawCapability] of Object.entries(
      value as Record<string, unknown>
    )) {
      if (
        typeof model !== 'string' ||
        model.trim().length === 0 ||
        !rawCapability ||
        typeof rawCapability !== 'object' ||
        Array.isArray(rawCapability)
      ) {
        continue;
      }
      const capabilityRecord = rawCapability as Record<string, unknown>;
      const rawModalities = capabilityRecord.inputModalities;
      const inputModalities = Array.isArray(rawModalities)
        ? Array.from(
            new Set(
              rawModalities.filter(
                (entry): entry is 'text' | 'image' =>
                  entry === 'text' || entry === 'image'
              )
            )
          )
        : undefined;
      const contextWindowTokens = parsePositiveInteger(
        capabilityRecord.contextWindowTokens
      );
      const maxOutputTokens = parsePositiveInteger(
        capabilityRecord.maxOutputTokens
      );
      const structuredOutput = [
        'json_schema',
        'json_object',
        'prompt_only',
      ].includes(String(capabilityRecord.structuredOutput))
        ? (capabilityRecord.structuredOutput as
            | 'json_schema'
            | 'json_object'
            | 'prompt_only')
        : undefined;
      const runtimeContextWindowConfigurable =
        typeof capabilityRecord.runtimeContextWindowConfigurable === 'boolean'
          ? capabilityRecord.runtimeContextWindowConfigurable
          : undefined;
      const reasoning = parseReasoning(capabilityRecord.reasoning);
      const generation = parseGeneration(capabilityRecord.generation);
      const parsedCapability = {
        ...(inputModalities && inputModalities.length > 0
          ? { inputModalities }
          : {}),
        ...(contextWindowTokens !== undefined ? { contextWindowTokens } : {}),
        ...(maxOutputTokens !== undefined ? { maxOutputTokens } : {}),
        ...(structuredOutput ? { structuredOutput } : {}),
        ...(runtimeContextWindowConfigurable !== undefined
          ? { runtimeContextWindowConfigurable }
          : {}),
        ...(reasoning ? { reasoning } : {}),
        ...(generation && Object.keys(generation).length > 0
          ? { generation }
          : {}),
      };
      if (Object.keys(parsedCapability).length > 0) {
        capabilities[model.trim()] = parsedCapability;
      }
    }
    return Object.keys(capabilities).length > 0 ? capabilities : undefined;
  };
  const parseReservePolicy = (
    value: unknown
  ): AuthAiReservePolicy | undefined => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return undefined;
    }
    const raw = value as {
      defaultOutputTokens?: unknown;
      modelOutputTokens?: unknown;
    };
    if (
      typeof raw.defaultOutputTokens !== 'number' ||
      !Number.isFinite(raw.defaultOutputTokens) ||
      raw.defaultOutputTokens < 0
    ) {
      return undefined;
    }
    const modelOutputTokens: Record<string, number> = {};
    if (
      raw.modelOutputTokens &&
      typeof raw.modelOutputTokens === 'object' &&
      !Array.isArray(raw.modelOutputTokens)
    ) {
      for (const [model, amount] of Object.entries(raw.modelOutputTokens)) {
        if (
          typeof amount === 'number' &&
          Number.isFinite(amount) &&
          amount >= 0
        ) {
          modelOutputTokens[model] = amount;
        }
      }
    }
    return {
      defaultOutputTokens: raw.defaultOutputTokens,
      modelOutputTokens,
    };
  };
  const parseDomainProviderCatalog = (
    value: unknown
  ): AuthDomainProviderCatalog | null => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return null;
    }
    const raw = value as {
      providers?: unknown;
      serverManagedProviders?: unknown;
      providerConfigs?: unknown;
    };
    if (!Array.isArray(raw.providers)) {
      return null;
    }
    const providers = raw.providers.filter(
      (entry): entry is string => typeof entry === 'string'
    );
    const serverManagedProviders = Array.isArray(raw.serverManagedProviders)
      ? raw.serverManagedProviders.filter(
          (entry): entry is string => typeof entry === 'string'
        )
      : [];
    const providerConfigs: AuthDomainProviderCatalog['providerConfigs'] = {};
    if (
      raw.providerConfigs &&
      typeof raw.providerConfigs === 'object' &&
      !Array.isArray(raw.providerConfigs)
    ) {
      for (const [providerId, configValue] of Object.entries(
        raw.providerConfigs
      )) {
        if (
          !configValue ||
          typeof configValue !== 'object' ||
          Array.isArray(configValue)
        ) {
          continue;
        }
        const config = configValue as {
          serviceIds?: unknown;
          url?: unknown;
          allowedModels?: unknown;
          defaultModel?: unknown;
          modelCapabilities?: unknown;
        };
        const nextConfig: AuthDomainProviderCatalog['providerConfigs'][string] =
          {};
        if (Array.isArray(config.serviceIds)) {
          nextConfig.serviceIds = Array.from(
            new Set(
              config.serviceIds
                .filter(
                  (serviceId): serviceId is string =>
                    typeof serviceId === 'string'
                )
                .map(serviceId => serviceId.trim())
                .filter(Boolean)
            )
          );
        }
        if (typeof config.url === 'string' && /^https?:\/\//.test(config.url)) {
          nextConfig.url = config.url;
        }
        const allowedModels = parseAllowedModels(config.allowedModels);
        if (allowedModels) {
          nextConfig.allowedModels = allowedModels;
        }
        if (
          typeof config.defaultModel === 'string' &&
          config.defaultModel.trim().length > 0
        ) {
          nextConfig.defaultModel = config.defaultModel.trim();
        }
        const modelCapabilities = parseModelCapabilities(
          config.modelCapabilities
        );
        if (modelCapabilities) {
          nextConfig.modelCapabilities = modelCapabilities;
        }
        providerConfigs[providerId] = nextConfig;
      }
    }
    return {
      providers,
      serverManagedProviders,
      providerConfigs,
    };
  };
  for (const providerId of aiProviders) {
    const normalizedProviderId = normalizeAiProviderId(providerId);
    if (!normalizedProviderId) {
      continue;
    }
    const configValue = rawConfigs?.[normalizedProviderId];
    if (!configValue || typeof configValue !== 'object') {
      continue;
    }
    const providerConfig = configValue as {
      url?: unknown;
      dualChannelPricing?: unknown;
      reserveEstimate?: unknown;
      allowedModels?: unknown;
      defaultModel?: unknown;
      reservePolicy?: unknown;
      modelCapabilities?: unknown;
    };
    if (
      typeof providerConfig.url !== 'string' ||
      !/^https?:\/\//.test(providerConfig.url)
    ) {
      continue;
    }
    aiProviderConfigs[normalizedProviderId] = {
      url: providerConfig.url,
    };
    if (providerConfig.dualChannelPricing === true) {
      const nextConfig = aiProviderConfigs[normalizedProviderId];
      if (nextConfig) {
        nextConfig.dualChannelPricing = true;
      }
    }
    const reserveEstimate = parseReserveEstimate(
      providerConfig.reserveEstimate
    );
    if (reserveEstimate) {
      const nextConfig = aiProviderConfigs[normalizedProviderId];
      if (nextConfig) {
        nextConfig.reserveEstimate = reserveEstimate;
      }
    }
    const allowedModels = parseAllowedModels(providerConfig.allowedModels);
    if (allowedModels) {
      const nextConfig = aiProviderConfigs[normalizedProviderId];
      if (nextConfig) {
        nextConfig.allowedModels = allowedModels;
      }
    }
    if (
      typeof providerConfig.defaultModel === 'string' &&
      providerConfig.defaultModel.trim().length > 0
    ) {
      const nextConfig = aiProviderConfigs[normalizedProviderId];
      if (nextConfig) {
        nextConfig.defaultModel = providerConfig.defaultModel;
      }
    }
    const reservePolicy = parseReservePolicy(providerConfig.reservePolicy);
    if (reservePolicy) {
      const nextConfig = aiProviderConfigs[normalizedProviderId];
      if (nextConfig) {
        nextConfig.reservePolicy = reservePolicy;
      }
    }
    const modelCapabilities = parseModelCapabilities(
      providerConfig.modelCapabilities
    );
    if (modelCapabilities) {
      const nextConfig = aiProviderConfigs[normalizedProviderId];
      if (nextConfig) {
        nextConfig.modelCapabilities = modelCapabilities;
      }
    }
  }
  const providersByDomain = (() => {
    if (
      !body.providersByDomain ||
      typeof body.providersByDomain !== 'object' ||
      Array.isArray(body.providersByDomain)
    ) {
      return undefined;
    }
    const raw = body.providersByDomain as Record<string, unknown>;
    const ai = parseDomainProviderCatalog(raw.ai);
    const embedding = parseDomainProviderCatalog(raw.embedding);
    const stt = parseDomainProviderCatalog(raw.stt);
    const ocr = parseDomainProviderCatalog(raw.ocr);
    const tts = parseDomainProviderCatalog(raw.tts) ?? { providers: [], serverManagedProviders: [], providerConfigs: {} };
    if (!ai || !embedding || !stt || !ocr) {
      return undefined;
    }
    return { ai, embedding, stt, tts, ocr };
  })();

  return { sttProviders, aiProviders, aiProviderConfigs, providersByDomain };
};
