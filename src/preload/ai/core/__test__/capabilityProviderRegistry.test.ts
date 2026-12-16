import { describe, expect, it } from 'vitest';

import {
  createAiCapabilityRegistry,
  type AiCapabilityProviderRegistration,
} from '../capabilityProviderRegistry';

type TestAdapter = {
  /** 中文：测试适配器绑定的 Provider 标识。 */
  providerId: string;
};

const createTestRegistry = () => {
  const adapters: Record<string, TestAdapter> = {
    ollama: { providerId: 'ollama' },
    openai: { providerId: 'openai' },
  };

  return createAiCapabilityRegistry<string, string, TestAdapter>({
    /** 中文：测试公共 Registry 外壳所属的能力域。 */
    domain: 'embedding',
    /** 中文：测试中显式注册的能力键；不允许隐式补默认项。 */
    keys: Object.keys(adapters),
    /** 中文：把设置层输入归一化为稳定 Registry 键。 */
    normalizeQuery: query => {
      if (typeof query !== 'string' || query.trim().length === 0) {
        return null;
      }
      return query.trim().toLowerCase();
    },
    /** 中文：按已校验的能力键取得 Provider 适配器。 */
    resolveKey: key => adapters[key],
    /** 中文：未知能力必须显式失败，不能偷偷切换 Provider。 */
    createMissingError: key => new Error(`missing_capability:${key}`),
  });
};

describe('AiCapabilityRegistry', () => {
  it('提供跨能力复用的 Provider 注册描述外形', () => {
    const registration: AiCapabilityProviderRegistration<TestAdapter> = {
      /** 中文：测试 Provider 的稳定能力标识。 */
      providerId: 'test-provider',
      /** 中文：测试 Provider 的领域实现入口。 */
      entry: { providerId: 'test-provider' },
    };

    expect(registration).toEqual({
      providerId: 'test-provider',
      entry: { providerId: 'test-provider' },
    });
  });

  it('提供稳定能力域、列举和存在性判断', () => {
    const registry = createTestRegistry();

    expect(registry.domain).toBe('embedding');
    expect(registry.list()).toEqual(['ollama', 'openai']);
    expect(registry.has(' OpenAI ')).toBe(true);
    expect(registry.has('volcengine')).toBe(false);
  });

  it('只解析已注册的能力，并把归一化后的键交给适配器解析器', () => {
    const registry = createTestRegistry();

    expect(registry.resolve(' OpenAI ')).toEqual({ providerId: 'openai' });
  });

  it('未知能力显式失败，不回退到其他注册项', () => {
    const registry = createTestRegistry();

    expect(() => registry.resolve('volcengine')).toThrow(
      'missing_capability:volcengine'
    );
  });

  it('拒绝重复的能力键，避免两个实现争夺同一选择', () => {
    expect(() =>
      createAiCapabilityRegistry<string, string, TestAdapter>({
        /** 中文：测试重复注册的能力域。 */
        domain: 'ocr',
        /** 中文：故意声明两个相同键，验证装配阶段失败。 */
        keys: ['local', 'local'],
        /** 中文：重复键测试不需要解析任何真实输入。 */
        normalizeQuery: query =>
          typeof query === 'string' ? query.trim().toLowerCase() : null,
        /** 中文：重复键测试使用最小适配器解析器。 */
        resolveKey: key => ({ providerId: key }),
      })
    ).toThrow('duplicate_capability_registry:ocr:local');
  });
});
