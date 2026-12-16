// AI 能力运行时 Registry 的公共外壳；不包含任何具体 Provider 协议。

import type { AiCapabilityDomain } from 'shared/ai/capabilityRoute';

/** 中文：能力 Registry 的查询、索引键和注册值均由能力域自行决定。 */
export type AiCapabilityRegistry<
  TQuery,
  TKey extends string,
  TEntry,
> = Readonly<{
  /** 中文：该 Registry 所属的能力域。 */
  domain: AiCapabilityDomain;
  /** 中文：列出已经显式注册的稳定能力键。 */
  list: () => readonly TKey[];
  /** 中文：判断输入是否能解析到已注册的能力。 */
  has: (query: unknown) => boolean;
  /** 中文：解析设置层或路由层传入的能力键。 */
  resolve: (query: TQuery) => TEntry;
}>;

/** 中文：创建公共 Registry 外壳所需的归一化和解析参数。 */
export type AiCapabilityRegistryOptions<TQuery, TKey extends string, TEntry> = {
  /** 中文：本次 Registry 所属的能力域。 */
  domain: AiCapabilityDomain;
  /** 中文：所有显式注册的稳定键；重复键必须在装配阶段失败。 */
  keys: readonly TKey[];
  /** 中文：把外部查询归一化为 Registry 键；无效查询返回 null。 */
  normalizeQuery: (query: unknown) => TKey | null;
  /** 中文：按已验证的 Registry 键取得能力注册值。 */
  resolveKey: (key: TKey) => TEntry;
  /** 中文：自定义未知能力错误；缺省使用统一错误文本。 */
  createMissingError?: (key: string) => Error;
};

/**
 * 中文：跨能力复用的 Provider 注册描述；Provider 身份与领域实现入口成对注入。
 *
 * 具体能力可以在 TEntry 中声明 Adapter、Service 或其他领域实现，但不再改变
 * 公共注册入口的外层形状。
 */
export type AiCapabilityProviderRegistration<
  TEntry,
  TProviderId extends string = string,
> = Readonly<{
  /** 中文：设置和路由使用的 Provider 稳定标识。 */
  providerId: TProviderId;
  /** 中文：当前能力领域的完整运行时实现入口。 */
  entry: TEntry;
}>;

/**
 * 创建能力域通用 Registry。
 *
 * 该工厂只统一注册、列举、存在性判断和解析边界；Provider 协议仍由各能力
 * 自己的 Adapter 类型负责。
 */
export const createAiCapabilityRegistry = <TQuery, TKey extends string, TEntry>(
  /** 中文：当前能力域的 Registry 注册和查询策略。 */
  options: AiCapabilityRegistryOptions<TQuery, TKey, TEntry>
): AiCapabilityRegistry<TQuery, TKey, TEntry> => {
  const keys: TKey[] = [];
  const keySet = new Set<TKey>();

  for (const key of options.keys) {
    if (keySet.has(key)) {
      throw new Error(`duplicate_capability_registry:${options.domain}:${key}`);
    }
    keySet.add(key);
    keys.push(key);
  }

  const createMissingError =
    options.createMissingError ??
    ((key: string) => new Error(`capability_not_registered:${key}`));

  return Object.freeze({
    domain: options.domain,
    list: (): readonly TKey[] => [...keys],
    has: (query: unknown): boolean => {
      try {
        const key = options.normalizeQuery(query);
        return key !== null && keySet.has(key);
      } catch {
        return false;
      }
    },
    resolve: (query: TQuery): TEntry => {
      const key = options.normalizeQuery(query);
      if (key === null || !keySet.has(key)) {
        throw createMissingError(key ?? '<invalid>');
      }
      return options.resolveKey(key);
    },
  });
};
