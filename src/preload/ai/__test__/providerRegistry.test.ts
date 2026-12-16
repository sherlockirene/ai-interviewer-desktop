import { describe, expect, it } from 'vitest';
import type { BuiltinAiProviderId } from 'shared/ai/types';
import { resolveBuiltinAiProviderManifest } from 'shared/providers';
import {
  PROVIDER_MANIFESTS,
  PROVIDER_MODULES,
} from 'lib/ai/providers/__registry__';

import { createBuiltinAiProviderRegistrations } from '../core/providerRegistry';
import {
  createProviderValidationRegistryFromProviderIds,
} from '../core/providerValidationRegistry';
import { createTestAiProviderRegistry } from './testkit/providerRegistry.testkit';
import { createAiCapabilityRuntime } from '../aiCapabilityRuntime';

// 中文：测试通过应用实例 Registry 验证运行时 Provider，而不是调用静态判断入口。
const runtimeRegistry = createAiCapabilityRuntime().llmProviderRegistry;

/** 中文：测试只从统一内置注册列表读取单个 Provider 条目，不创建第二套生产装配入口。 */
const resolveProviderRegistryItem = (providerId: BuiltinAiProviderId) => {
  const registration = createBuiltinAiProviderRegistrations().find(
    item => item.providerId === providerId
  );
  if (!registration) {
    throw new Error(`missing_builtin_provider_registration:${providerId}`);
  }
  return { providerId: registration.providerId, ...registration.entry };
};

const buildTestProviderConfig = (
  overrides?: Partial<{ apiKey: string; baseUrl: string; model: string }>
) => ({
  apiKey: '',
  baseUrl: 'https://example.com',
  model: 'test-model',
  ...overrides,
});

describe('providerRegistry', () => {
  it('keeps generated plugin capability metadata', () => {
    expect(PROVIDER_MANIFESTS.aliyun).toMatchObject({
      capabilityDefaults: {
        request: {
          structuredOutput: 'json_object',
          runtimeContextWindowConfigurable: false,
        },
      },
    });
  });

  it('让正式 Provider 和协议 Mock 都直接来自生成 Registry', () => {
    expect(Object.keys(PROVIDER_MODULES)).toEqual(
      expect.arrayContaining([
        'openai',
        'claude',
        'ollama',
        'volcengine',
        'aliyun',
        'openai-mock',
        'volcengine-mock',
        'claude-mock',
        'aliyun-mock',
      ])
    );
    expect(PROVIDER_MANIFESTS).toHaveProperty('openai');
    expect(PROVIDER_MANIFESTS).toHaveProperty('ollama');
  });

  it('lists registered runtime providers', () => {
    expect(runtimeRegistry.list()).toEqual([
      'openai',
      'deepseek',
      'claude',
      'ollama',
      'volcengine',
      'aliyun',
      'aliyun-mock',
      'openai-mock',
      'volcengine-mock',
      'claude-mock',
    ]);
  });

  it('recognizes runtime provider ids', () => {
    expect(runtimeRegistry.isRuntimeProvider('openai')).toBe(true);
    expect(runtimeRegistry.isRuntimeProvider('openai-mock')).toBe(true);
    expect(runtimeRegistry.isRuntimeProvider('volcengine-mock')).toBe(true);
    expect(runtimeRegistry.isRuntimeProvider('claude-mock')).toBe(true);
    expect(runtimeRegistry.isRuntimeProvider('claude')).toBe(true);
    expect(runtimeRegistry.isRuntimeProvider('ollama')).toBe(true);
    expect(runtimeRegistry.isRuntimeProvider('volcengine')).toBe(true);
    expect(runtimeRegistry.isRuntimeProvider('aliyun')).toBe(true);
  });

  it('resolves provider registry items', () => {
    expect(resolveProviderRegistryItem('openai').providerId).toBe('openai');
    expect(resolveProviderRegistryItem('openai-mock').providerId).toBe(
      'openai-mock'
    );
    expect(resolveProviderRegistryItem('claude').providerId).toBe('claude');
    expect(resolveProviderRegistryItem('ollama').providerId).toBe('ollama');
    expect(resolveProviderRegistryItem('volcengine').providerId).toBe('volcengine');
    expect(resolveProviderRegistryItem('aliyun').providerId).toBe('aliyun');
  });

  it('derives request target from manifest request policy', () => {
    const aliyunManifest = resolveBuiltinAiProviderManifest('aliyun');
    if (!aliyunManifest) {
      throw new Error('aliyun manifest not found');
    }
    const target = resolveProviderRegistryItem('aliyun').resolveRequestTarget(
      buildTestProviderConfig({
        apiKey: 'ak',
        baseUrl: 'https://runtime.aliyun.local/v1',
        model: 'qwen-test',
      })
    );

    expect(target).toEqual({
      requestUrl: `https://runtime.aliyun.local/v1${aliyunManifest.requestPolicy.endpoint}`,
      requestModel: 'qwen-test',
    });
  });

  it('derives native request target for aliyun-mock', () => {
    const target = resolveProviderRegistryItem('aliyun-mock').resolveRequestTarget(
      buildTestProviderConfig({
        apiKey: 'ak',
        baseUrl: 'http://localhost:8788/mock/dashscope/api/v1',
        model: 'qwen-vl-max',
      })
    );

    expect(target).toEqual({
      requestUrl:
        'http://localhost:8788/mock/dashscope/api/v1/services/aigc/text-generation/generation',
      requestModel: 'qwen-vl-max',
    });
  });

  it('uses same-task fallback for recoverable stream errors and preserves terminal errors', () => {
    const openAiPolicy = resolveProviderRegistryItem(
      'openai'
    ).streamFallbackPolicy;
    const ollamaPolicy = resolveProviderRegistryItem(
      'ollama'
    ).streamFallbackPolicy;

    expect(openAiPolicy(new Error('recoverable stream failure'))).toBe('fallback');
    expect(
      openAiPolicy(
        Object.assign(new Error('quota'), {
          name: 'OpenAiApiError',
          status: 429,
        })
      )
    ).toBe('throw');
    expect(
      openAiPolicy(new Error('OpenAI error: insufficient_quota'))
    ).toBe('throw');
    expect(
      openAiPolicy(
        Object.assign(new Error('unauthorized'), {
          status: 401,
        })
      )
    ).toBe('throw');
    expect(
      openAiPolicy(
        Object.assign(new Error('forbidden'), {
          status: 403,
        })
      )
    ).toBe('throw');
    expect(
      openAiPolicy(
        Object.assign(new Error('request timed out'), {
          __aiTimeout: true,
        })
      )
    ).toBe('throw');
    const abortError = new Error('cancelled');
    abortError.name = 'AbortError';
    expect(openAiPolicy(abortError)).toBe('throw');
    expect(openAiPolicy(new TypeError('fetch failed'))).toBe('throw');
    expect(ollamaPolicy(new Error('stream parse broken'))).toBe('throw');
  });

  it('exposes source support and resolves server binding endpoint from registry', () => {
    const ollamaRegistry = resolveProviderRegistryItem('ollama');
    expect(ollamaRegistry.supportsSource('byok')).toBe(true);
    expect(ollamaRegistry.supportsSource('server')).toBe(true);
    const endpoint = ollamaRegistry.resolveServerBindingEndpoint?.({
      ollamaServerBaseUrl: 'http://server-ollama:11434///',
    });
    expect(endpoint).toBe('http://server-ollama:11434');
  });

  it('does not support server binding endpoint for aliyun with DashScope Native protocol', () => {
    const aliyunRegistry = resolveProviderRegistryItem('aliyun');

    expect(aliyunRegistry.supportsServerBindingEndpoint).toBe(false);
    expect(aliyunRegistry.applyServerBindingEndpoint).toBeUndefined();
  });

  it('uses the shared Aliyun error mapper for formal and mock providers', () => {
    const endpointError = Object.assign(new Error('not found'), { status: 404 });
    const expected = {
      code: 'permission_denied',
      reason: 'aliyun_provider_endpoint_not_found',
      message: '阿里云服务商接口返回 404，请联系管理员检查 DashScope 请求地址。',
    };

    expect(resolveProviderRegistryItem('aliyun').mapProviderError(endpointError)).toEqual(
      expected
    );
    expect(
      resolveProviderRegistryItem('aliyun-mock').mapProviderError(endpointError)
    ).toEqual(expected);
  });

  it('does not treat unsupported providers as server-runnable', () => {
    const openAiRegistry = resolveProviderRegistryItem('openai');
    expect(openAiRegistry.supportsSource('server')).toBe(false);
    expect(openAiRegistry.supportsSource('byok')).toBe(true);
    expect(openAiRegistry.supportsServerBindingEndpoint).toBe(false);
  });

  it('does not advertise BYOK for a server-only provider', () => {
    const aliyunMockRegistry = resolveProviderRegistryItem('aliyun-mock');
    expect(aliyunMockRegistry.supportsSource('byok')).toBe(false);
    expect(aliyunMockRegistry.supportsSource('server')).toBe(true);
  });

  it('treats development protocol mock aliases as server-runnable', () => {
    for (const providerId of [
      'openai-mock',
      'volcengine-mock',
      'claude-mock',
    ] as const) {
      const registry = resolveProviderRegistryItem(providerId);
      expect(registry.supportsSource('server')).toBe(true);
    }
  });

  it('hydrates byok api key through registry hooks', () => {
    const claudeRegistry = resolveProviderRegistryItem('claude');
    const withKey = claudeRegistry.applyApiKeyForByok?.(
      buildTestProviderConfig({
        apiKey: '',
        baseUrl: 'https://api.anthropic.com/v1',
        model: 'claude-3-5-sonnet-20240620',
      }),
      'claude-byok-key'
    );
    expect(withKey?.apiKey).toBe('claude-byok-key');
    expect(claudeRegistry.resolveApiKeyForByok?.(withKey as never)).toBe(
      'claude-byok-key'
    );
  });

  it('uses manifest byok credential policy for config validation', () => {
    const openAiRegistry = resolveProviderRegistryItem('openai');
    const ollamaRegistry = resolveProviderRegistryItem('ollama');

    expect(
      openAiRegistry.validateConfigForSource({
        config: buildTestProviderConfig({
          apiKey: '',
          baseUrl: 'https://api.openai.com/v1',
          model: 'gpt-test',
        }),
        source: 'byok',
      })
    ).toEqual({
      ok: false,
      errorCode: 'provider_not_configured',
      reason: 'missing_credentials',
    });

    expect(
      ollamaRegistry.validateConfigForSource({
        config: buildTestProviderConfig({
          apiKey: '',
          baseUrl: 'http://localhost:11434',
          model: 'llama3',
        }),
        source: 'byok',
      })
    ).toEqual({ ok: true });
  });

  it('supports plugging a minimal provider through registry factory', async () => {
    const registry = createTestAiProviderRegistry([
      {
        providerId: 'mock-runtime',
        createRuntimeProvider: () =>
          ({
            async answer() {
              return { summary: 'ok', keyPoints: [] };
            },
          }) as never,
        streamFallbackPolicy: () => 'throw',
        resolveRequestTarget: () => ({
          requestUrl: 'https://mock.local/v1',
          requestModel: 'mock-model',
        }),
        /** 中文：最小测试 Provider 显式声明来源能力。 */
        supportsSource: () => true,
        validateConfigForSource: () => ({ ok: true }),
        mapProviderError: () => ({ code: 'retryable' }),
        supportsServerBindingEndpoint: false,
      },
    ]);
    expect(registry.list()).toEqual(['mock-runtime']);
    expect(registry.resolve('mock-runtime').providerId).toBe('mock-runtime');
  });

  it('builds runtime and validation registries for a mock provider from manifest-driven inputs', () => {
    const runtimeRegistry = createTestAiProviderRegistry([
      {
        providerId: 'mock-provider',
        createRuntimeProvider: () => ({}) as never,
        streamFallbackPolicy: () => 'throw',
        resolveRequestTarget: config => ({
          requestUrl: `${config.baseUrl}/chat/completions`,
          requestModel: config.model,
        }),
        /** 中文：测试 Provider 显式声明来源能力。 */
        supportsSource: () => true,
        validateConfigForSource: () => ({ ok: true }),
        mapProviderError: () => ({ code: 'retryable' }),
        supportsServerBindingEndpoint: false,
      },
    ]);
    const validationRegistry = createProviderValidationRegistryFromProviderIds(
      ['mock-provider'],
      providerId => ({
        validate: async () => ({ ok: true }),
        listModels: async () => ({ ok: true, models: [`${providerId}-model`] }),
      })
    );

    expect(runtimeRegistry.resolve('mock-provider').providerId).toBe(
      'mock-provider'
    );
    expect(
      runtimeRegistry.resolve('mock-provider').resolveRequestTarget({
        apiKey: 'sk',
        baseUrl: 'https://mock.local/v1',
        model: 'mock-model',
      })
    ).toEqual({
      requestUrl: 'https://mock.local/v1/chat/completions',
      requestModel: 'mock-model',
    });
    expect(validationRegistry['mock-provider']).toBeDefined();
  });

  it('rejects duplicate runtime provider registry entries', () => {
    expect(() =>
      createTestAiProviderRegistry([
        {
          providerId: 'mock-runtime',
          createRuntimeProvider: () => ({} as never),
          streamFallbackPolicy: () => 'throw',
          resolveRequestTarget: () => ({
            requestUrl: 'https://mock.local/v1',
            requestModel: 'mock-model',
          }),
          /** 中文：第一个重复注册项的来源能力声明。 */
          supportsSource: () => true,
          validateConfigForSource: () => ({ ok: true }),
          mapProviderError: () => ({ code: 'retryable' }),
          supportsServerBindingEndpoint: false,
        },
        {
          providerId: 'mock-runtime',
          createRuntimeProvider: () => ({} as never),
          streamFallbackPolicy: () => 'fallback',
          resolveRequestTarget: () => ({
            requestUrl: 'https://mock.local/v1',
            requestModel: 'mock-model',
          }),
          /** 中文：第二个重复注册项的来源能力声明。 */
          supportsSource: () => true,
          validateConfigForSource: () => ({ ok: true }),
          mapProviderError: () => ({ code: 'retryable' }),
          supportsServerBindingEndpoint: false,
        },
      ])
    ).toThrowError('duplicate_capability_registry:ai:mock-runtime');
  });
});
