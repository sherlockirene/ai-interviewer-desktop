import {
  type AiCapabilityProviderRegistration,
  type AiCapabilityRegistry,
  createAiCapabilityRegistry,
} from '../../core/capabilityProviderRegistry';
import type { EmbeddingProviderAdapter } from './embeddingProviderAdapter';

/** 中文：单个 Embedding Provider 的领域运行时实现入口。 */
export type EmbeddingProviderRuntimeEntry = {
  /** 中文：负责该 Provider 协议转换和响应解析的 Adapter。 */
  adapter: EmbeddingProviderAdapter;
};

/** 中文：Embedding Provider 统一使用 providerId + entry 注册。 */
export type EmbeddingProviderRuntimeRegistration =
  AiCapabilityProviderRegistration<EmbeddingProviderRuntimeEntry>;

/** 中文：创建 Embedding Registry 时传入的完整运行时注册项。 */
export type CreateEmbeddingProviderRegistryOptions = {
  /** 中文：由唯一 ProviderPackage 装配根投影出的完整注册描述。 */
  providerRegistrations?: readonly EmbeddingProviderRuntimeRegistration[];
};

/** 中文：Embedding Registry 统一提供域标识、列举、存在性和 Adapter 解析。 */
export type EmbeddingProviderRegistry = AiCapabilityRegistry<
  string,
  string,
  EmbeddingProviderAdapter
>;

/**
 * 创建 Embedding Provider Registry。
 *
 * Registry 只做显式注册和查找；协议、请求体、响应解析和错误映射都在 Adapter。
 */
export const createEmbeddingProviderRegistry = (
  /** 中文：本次应用实例完整的 Embedding Provider 注册项。 */
  options: CreateEmbeddingProviderRegistryOptions = {}
): EmbeddingProviderRegistry => {
  const registrations = options.providerRegistrations ?? [];
  const adapters = new Map<string, EmbeddingProviderAdapter>();

  for (const registration of registrations) {
    const providerId = registration.providerId.trim().toLowerCase();
    const adapterProviderId = registration.entry.adapter.providerId
      .trim()
      .toLowerCase();
    if (!providerId) {
      throw new Error('Embedding provider registration id cannot be empty');
    }
    if (adapterProviderId !== providerId) {
      throw new Error(`Embedding provider adapter mismatch: ${providerId}`);
    }
    if (adapters.has(providerId)) {
      throw new Error(
        `Duplicate embedding provider registration: ${providerId}`
      );
    }
    adapters.set(providerId, registration.entry.adapter);
  }

  return createAiCapabilityRegistry<string, string, EmbeddingProviderAdapter>({
    /** 中文：Embedding Provider 注册表属于向量生成能力域。 */
    domain: 'embedding',
    /** 中文：Provider 键来自当前显式注册的协议 Adapter。 */
    keys: [...adapters.keys()],
    /** 中文：设置层 Provider 输入归一化为稳定小写键。 */
    normalizeQuery: query =>
      typeof query === 'string' ? query.trim().toLowerCase() : null,
    /** 中文：解析后的 Provider 只返回原有 Embedding 协议 Adapter。 */
    resolveKey: key => {
      const adapter = adapters.get(key);
      if (!adapter) {
        throw new Error(`Unsupported embedding provider: ${key}`);
      }
      return adapter;
    },
    /** 中文：未知 Provider 显式失败，保持原有错误语义。 */
    createMissingError: key =>
      new Error(`Unsupported embedding provider: ${key}`),
  });
};
