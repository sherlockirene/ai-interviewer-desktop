import {
  type AiCapabilityRegistry,
  createAiCapabilityRegistry,
} from '../../core/capabilityProviderRegistry';
import type { ProviderRegistryItem } from '../../core/providerRegistry';

/** 中文：测试用 Provider 注册条目，允许 smoke test 使用虚拟 Provider 标识。 */
export type TestProviderRegistryEntry<TProviderId extends string> = Omit<
  ProviderRegistryItem,
  'providerId'
> & {
  /** 中文：测试 Provider 的稳定标识。 */
  providerId: TProviderId;
};

/** 中文：测试用 LLM Registry，验证新增 Provider 只依赖统一能力注册契约。 */
export type TestAiProviderRegistry<TProviderId extends string> =
  AiCapabilityRegistry<
    TProviderId,
    TProviderId,
    TestProviderRegistryEntry<TProviderId>
  >;

/**
 * 创建测试用的统一能力 Registry。
 *
 * 中文：生产代码只能使用统一的 Capability Registry；测试夹具保留虚拟 Provider
 * 的注入能力，用于验证注册、解析、执行之间没有额外的 Map 入口。
 */
export const createTestAiProviderRegistry = <TProviderId extends string>(
  /** 中文：待注入测试 Registry 的 Provider 条目。 */
  entries: readonly TestProviderRegistryEntry<TProviderId>[]
): TestAiProviderRegistry<TProviderId> => {
  const normalizedEntries = entries.map(entry => ({
    key: entry.providerId.trim().toLowerCase() as TProviderId,
    entry,
  }));
  const entryMap = new Map(
    normalizedEntries.map(({ key, entry }) => [key, entry] as const)
  );

  return createAiCapabilityRegistry({
    /** 中文：测试 Registry 模拟 LLM 能力域。 */
    domain: 'ai',
    /** 中文：注册键由条目输入生成，重复键由统一 Registry 负责拒绝。 */
    keys: normalizedEntries.map(({ key }) => key),
    /** 中文：设置层查询统一归一化后再解析 Provider。 */
    normalizeQuery: query =>
      typeof query === 'string'
        ? (query.trim().toLowerCase() as TProviderId)
        : null,
    /** 中文：解析出的条目只来自当前注入的测试 Registry。 */
    resolveKey: key => {
      const entry = entryMap.get(key);
      if (!entry) {
        throw new Error(`Provider "${key}" not found in test registry`);
      }
      return entry;
    },
    /** 中文：未知测试 Provider 显式失败，不创建隐式替代实现。 */
    createMissingError: key =>
      new Error(`Provider "${key}" not found in test registry`),
  });
};
