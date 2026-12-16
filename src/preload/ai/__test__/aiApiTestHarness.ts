import {
  createAiAPI as createProductionAiAPI,
  type CreateAiAPIOptions,
} from '../aiAPI';
import { createAiCapabilityRuntime } from '../aiCapabilityRuntime';
import type {
  AiProviderRegistry,
  ProviderRegistryItem,
  RuntimeProviderFactory,
  RuntimeProviderId,
} from '../core/providerRegistry';

/** 中文：单元测试允许省略装配根参数，但生产 API 不提供任何默认 Registry。 */
export type CreateAiApiTestOptions = Omit<
  CreateAiAPIOptions,
  'providerRegistry' | 'embeddingProviderRegistry'
> &
  Partial<
    Pick<CreateAiAPIOptions, 'providerRegistry' | 'embeddingProviderRegistry'>
  > & {
    /** 中文：仅测试使用的单 Provider 绑定替身，不代表生产配置入口。 */
    providerBindingOverride?: TestProviderBindingOverride;
  };

/** 中文：测试替身覆盖的 Provider 运行能力，生产代码不暴露此入口。 */
export type TestProviderBindingOverride = {
  /** 中文：被测试替身覆盖的已注册 Provider 标识。 */
  providerId: RuntimeProviderId;
  /** 中文：只覆盖本次测试关注的运行时能力字段。 */
  binding: Partial<ProviderRegistryItem>;
};

const applyProviderBindingOverride = (
  /** 中文：测试 API 使用的基础 LLM Registry。 */
  registry: AiProviderRegistry,
  /** 中文：本次测试要替换的 Provider 运行能力。 */
  override: TestProviderBindingOverride
): AiProviderRegistry => {
  const originalEntry = registry.resolve(override.providerId);
  const overriddenEntry = Object.freeze({
    ...originalEntry,
    ...override.binding,
  });

  return Object.freeze({
    ...registry,
    /** 中文：测试只替换一个已注册条目，其余 Provider 仍来自同一 Registry。 */
    resolve: (providerId: RuntimeProviderId) =>
      providerId === override.providerId
        ? overriddenEntry
        : registry.resolve(providerId),
  });
};

/**
 * 中文：创建隔离的测试 AI API；每次调用都拥有独立的运行时 Registry。
 * 该 helper 只存在于测试目录，不能被生产代码导入。
 */
export const createAiAPI = ({
  providerBindingOverride,
  ...options
}: CreateAiApiTestOptions = {}) => {
  const runtime = createAiCapabilityRuntime();
  const providerRegistry =
    providerBindingOverride === undefined
      ? options.providerRegistry ?? runtime.llmProviderRegistry
      : applyProviderBindingOverride(
          options.providerRegistry ?? runtime.llmProviderRegistry,
          providerBindingOverride
        );
  return createProductionAiAPI({
    ...options,
    providerRegistry,
    embeddingProviderRegistry:
      options.embeddingProviderRegistry ?? runtime.embeddingProviderRegistry,
  });
};

/**
 * 中文：创建带单 Provider 运行时替身的测试 API。
 *
 * 生产 API 仍只接受 Registry；此 helper 仅把测试替身放进 Registry 条目，
 * 用来验证真实选择和执行链，不再 mock 已删除的 Provider 工厂模块。
 */
export const createAiAPIWithRuntimeProvider = (
  /** 中文：设置层会选择的 Provider 标识。 */
  providerId: RuntimeProviderId,
  /** 中文：测试替身的运行时 Provider 创建函数。 */
  createRuntimeProvider: RuntimeProviderFactory,
  /** 中文：测试 API 的其他装配参数。 */
  options: Omit<CreateAiApiTestOptions, 'providerBindingOverride'> = {}
) => {
  const api = createAiAPI({
    ...options,
    providerBindingOverride: {
      providerId,
      binding: { createRuntimeProvider },
    },
  });
  return { api, providerSpy: createRuntimeProvider };
};
