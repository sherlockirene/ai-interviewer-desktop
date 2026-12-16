import type { AiProviderId } from 'shared/ai/types';
// Generic model capability helpers shared by renderer and provider adapters.
import type {
  AuthModelCapabilities,
  AuthModelCapability,
} from 'shared/auth/types';
import {
  type CapabilityCredentialIdentity,
  createCapabilityCredentialKey,
  isCapabilityCredentialKey,
} from 'shared/capabilities/modelCatalog';

/** 中文：AI 模型能力快照所属的执行来源；同一 Provider 的 BYOK/Server 必须隔离。 */
export type AiModelCapabilitySource = 'byok' | 'server';

/** 中文：快照只记录 endpoint 的 origin/path，不保存 URL 中的凭据、查询或 fragment。 */
export const normalizeModelCapabilityEndpoint = (value: string): string => {
  try {
    const url = new URL(value);
    return `${url.origin}${url.pathname}`.replace(/\/+$/, '');
  } catch {
    return '';
  }
};

/** 中文：发现结果按字段补齐；明确清理仍使用 replace API。 */
export const mergeDiscoveredModelCapabilitiesForSource = (
  input: Parameters<typeof replaceModelCapabilitiesForSource>[0]
): AiModelCapabilitiesBySource => {
  if (!input.capabilities || !Object.keys(input.capabilities).length)
    return input.current ?? {};
  const existing =
    resolveModelCapabilitiesForSource({
      ...input,
      modelCapabilitiesBySource: input.current,
    }) ?? {};
  const capabilities = { ...existing };
  for (const [model, capability] of Object.entries(input.capabilities)) {
    const previous = existing[model];
    capabilities[model] = {
      ...previous,
      ...capability,
      ...(capability.reasoning
        ? { reasoning: { ...previous?.reasoning, ...capability.reasoning } }
        : {}),
      ...(capability.generation
        ? { generation: { ...previous?.generation, ...capability.generation } }
        : {}),
    };
  }
  return replaceModelCapabilitiesForSource({ ...input, capabilities });
};

/** 中文：按 Provider 保存 Server 能力快照，并按凭据身份隔离 BYOK 能力快照。 */
export type AiModelCapabilitiesBySource = Partial<
  Record<
    AiProviderId,
    {
      /** 中文：同 Provider 的每份 BYOK 凭据各自发现的模型能力。 */
      byok?: Record<string, AuthModelCapabilities>;
      /** 中文：账户提供的服务端模型能力目录。 */
      server?: AuthModelCapabilities;
    }
  >
>;

/** 中文：迁移已持久化的能力快照；丢弃旧的共享 BYOK 缓存，保留 Server 和新凭据格式。 */
export const normalizeAiModelCapabilitiesBySource = (
  /** 中文：需要迁移的旧/新格式模型能力快照。 */
  value: unknown
): AiModelCapabilitiesBySource => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return {};
  }
  const next: AiModelCapabilitiesBySource = {};
  for (const [providerId, rawProvider] of Object.entries(
    value as Record<string, unknown>
  )) {
    if (
      !rawProvider ||
      typeof rawProvider !== 'object' ||
      Array.isArray(rawProvider)
    ) {
      continue;
    }
    const rawSources = rawProvider as Record<string, unknown>;
    const provider: NonNullable<AiModelCapabilitiesBySource[AiProviderId]> = {};
    const rawServer = rawSources.server;
    if (
      rawServer &&
      typeof rawServer === 'object' &&
      !Array.isArray(rawServer)
    ) {
      provider.server = rawServer as AuthModelCapabilities;
    }
    const rawByok = rawSources.byok;
    if (rawByok && typeof rawByok === 'object' && !Array.isArray(rawByok)) {
      const credentials: Record<string, AuthModelCapabilities> = {};
      for (const [credentialKey, rawCapabilities] of Object.entries(
        rawByok as Record<string, unknown>
      )) {
        if (
          isCapabilityCredentialKey(credentialKey) &&
          rawCapabilities &&
          typeof rawCapabilities === 'object' &&
          !Array.isArray(rawCapabilities)
        ) {
          credentials[credentialKey] = rawCapabilities as AuthModelCapabilities;
        }
      }
      if (Object.keys(credentials).length > 0) {
        provider.byok = credentials;
      }
    }
    if (provider.server || provider.byok) {
      next[providerId as AiProviderId] = provider;
    }
  }
  return next;
};

/** 中文：读取当前 Provider/来源对应的能力快照，禁止跨来源回退。 */
export const resolveModelCapabilitiesForSource = (input: {
  /** 中文：按 Provider 与具体 BYOK 凭据或 Server 隔离保存的能力快照。 */
  modelCapabilitiesBySource?: AiModelCapabilitiesBySource;
  /** 中文：本次请求冻结的 Provider 标识。 */
  providerId: AiProviderId;
  /** 中文：本次请求冻结的 BYOK 或 Server 来源。 */
  source: AiModelCapabilitySource;
  /** 中文：BYOK 请求冻结的凭据档案和凭据 ID；Server 不需要。 */
  credential?: CapabilityCredentialIdentity;
}): AuthModelCapabilities | undefined => {
  const providerCapabilities =
    input.modelCapabilitiesBySource?.[input.providerId];
  if (input.source === 'server') {
    return providerCapabilities?.server;
  }
  if (!input.credential) {
    return undefined;
  }
  return providerCapabilities?.byok?.[
    createCapabilityCredentialKey(input.credential)
  ];
};

/** 中文：只替换一个 Provider/来源的能力快照，不影响其他来源和 Provider。 */
export const replaceModelCapabilitiesForSource = (input: {
  /** 中文：当前完整能力快照；缺省表示从空快照开始。 */
  current?: AiModelCapabilitiesBySource;
  /** 中文：需要写入或清理能力快照的 Provider 标识。 */
  providerId: AiProviderId;
  /** 中文：需要写入或清理的 BYOK 或 Server 来源。 */
  source: AiModelCapabilitySource;
  /** 中文：BYOK 快照精确所属凭据；缺省时拒绝修改任何 BYOK 缓存。 */
  credential?: CapabilityCredentialIdentity;
  /** 中文：本次发现的能力；null/空对象表示清理该来源。 */
  capabilities?: AuthModelCapabilities | null;
}): AiModelCapabilitiesBySource => {
  const currentProvider = input.current?.[input.providerId] ?? {};
  const hasCapabilities =
    input.capabilities !== null &&
    input.capabilities !== undefined &&
    Object.keys(input.capabilities).length > 0;

  let nextProvider: NonNullable<AiModelCapabilitiesBySource[AiProviderId]>;
  if (input.source === 'server') {
    nextProvider = Object.fromEntries(
      Object.entries(currentProvider).filter(([source]) => source !== 'server')
    ) as NonNullable<AiModelCapabilitiesBySource[AiProviderId]>;
    if (hasCapabilities && input.capabilities) {
      nextProvider.server = input.capabilities;
    }
  } else {
    const credential = input.credential;
    if (!credential) {
      // 中文：没有精确凭据身份时，失败清理也不得误删同 Provider 的其他 BYOK 结果。
      return { ...(input.current ?? {}) };
    }
    const credentialKey = createCapabilityCredentialKey(credential);
    const currentByok = currentProvider.byok ?? {};
    const byok =
      hasCapabilities && input.capabilities
        ? { ...currentByok, [credentialKey]: input.capabilities }
        : Object.fromEntries(
            Object.entries(currentByok).filter(([key]) => key !== credentialKey)
          );
    nextProvider = Object.fromEntries(
      Object.entries(currentProvider).filter(([source]) => source !== 'byok')
    ) as NonNullable<AiModelCapabilitiesBySource[AiProviderId]>;
    if (hasCapabilities && input.capabilities) {
      nextProvider.byok = byok as Record<string, AuthModelCapabilities>;
    } else if (Object.keys(byok).length > 0) {
      nextProvider.byok = byok as Record<string, AuthModelCapabilities>;
    }
  }

  const next = Object.fromEntries(
    Object.entries(input.current ?? {}).filter(
      ([provider]) => provider !== input.providerId
    )
  ) as AiModelCapabilitiesBySource;
  if (Object.keys(nextProvider).length > 0) {
    next[input.providerId] = nextProvider;
  }
  return next;
};

/** 中文：只合并一个模型的能力，避免单模型验证覆盖同一来源的其他模型。 */
export const mergeModelCapabilityForSource = (input: {
  /** 中文：当前完整能力快照；缺省表示从空快照开始。 */
  current?: AiModelCapabilitiesBySource;
  /** 中文：需要写入能力快照的 Provider 标识。 */
  providerId: AiProviderId;
  /** 中文：需要写入的 BYOK 或 Server 来源。 */
  source: AiModelCapabilitySource;
  /** 中文：BYOK 单模型能力精确所属凭据；Server 不需要。 */
  credential?: CapabilityCredentialIdentity;
  /** 中文：本次单模型验证通过的模型标识。 */
  model: string;
  /** 中文：本次验证发现的统一模型能力。 */
  capability: AuthModelCapability;
}): AiModelCapabilitiesBySource => {
  const existing =
    resolveModelCapabilitiesForSource({
      modelCapabilitiesBySource: input.current,
      providerId: input.providerId,
      source: input.source,
      credential: input.credential,
    }) ?? {};
  return replaceModelCapabilitiesForSource({
    current: input.current,
    providerId: input.providerId,
    source: input.source,
    credential: input.credential,
    capabilities: {
      ...existing,
      [input.model]: input.capability,
    },
  });
};
