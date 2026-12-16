import { afterEach, describe, expect, it, vi } from 'vitest';

import type { BuiltinAiProviderId } from 'shared/ai/types';
import {
  BUILTIN_AI_PROVIDER_IDS,
  resolveBuiltinAiProviderManifest,
} from 'shared/providers';

import { createBuiltinAiProviderRegistrations } from '../core/providerRegistry';
import {
  getBuiltinProviderValidationRegistry,
  resolveProviderValidationAdapter,
} from '../core/providerValidationRegistry';
import { createAiCapabilityRuntime } from '../aiCapabilityRuntime';

// 中文：矩阵使用当前应用装配的 Registry，确保断言覆盖真实运行时边界。
const runtimeRegistry = createAiCapabilityRuntime().llmProviderRegistry;

/** 中文：矩阵只从统一内置注册列表读取单个 Provider 条目，避免测试保留旧装配旁路。 */
const resolveProviderRegistryItem = (providerId: BuiltinAiProviderId) => {
  const registration = createBuiltinAiProviderRegistrations().find(
    item => item.providerId === providerId
  );
  if (!registration) {
    throw new Error(`missing_builtin_provider_registration:${providerId}`);
  }
  return { providerId: registration.providerId, ...registration.entry };
};

/** 十个内置 Provider 的协议样例，用于锁定 Manifest、运行时和验证器的一致性。 */
const PROVIDER_CONTRACT_CASES: ReadonlyArray<{
  /** Provider 稳定标识。 */
  providerId: BuiltinAiProviderId;
  /** 验证请求应使用的模型标识。 */
  model: string;
  /** 模型列表响应采用的协议形态。 */
  modelListShape: 'openai' | 'ollama' | 'dashscope';
  /** BYOK 是否必须提供密钥。 */
  requiresApiKey: boolean;
  /** 客户端是否允许选择服务端来源。 */
  supportsServerSource: boolean;
  /** 客户端是否允许使用 BYOK 来源。 */
  supportsByok: boolean;
}> = [
  {
    providerId: 'openai',
    model: 'gpt-test',
    modelListShape: 'openai',
    requiresApiKey: true,
    supportsServerSource: false,
    supportsByok: true,
  },
  {
    providerId: 'deepseek',
    model: 'deepseek-flash',
    modelListShape: 'openai',
    requiresApiKey: true,
    supportsServerSource: false,
    supportsByok: true,
  },
  {
    providerId: 'claude',
    model: 'claude-test',
    modelListShape: 'openai',
    requiresApiKey: true,
    supportsServerSource: false,
    supportsByok: true,
  },
  {
    providerId: 'ollama',
    model: 'llama-test',
    modelListShape: 'ollama',
    requiresApiKey: false,
    supportsServerSource: true,
    supportsByok: true,
  },
  {
    providerId: 'volcengine',
    model: 'doubao-test',
    modelListShape: 'openai',
    requiresApiKey: true,
    supportsServerSource: false,
    supportsByok: true,
  },
  {
    providerId: 'aliyun',
    model: 'qwen-test',
    modelListShape: 'dashscope',
    requiresApiKey: true,
    supportsServerSource: true,
    supportsByok: true,
  },
  {
    providerId: 'aliyun-mock',
    model: 'qwen-mock',
    modelListShape: 'openai',
    requiresApiKey: true,
    supportsServerSource: true,
    supportsByok: false,
  },
  {
    providerId: 'openai-mock',
    model: 'gpt-mock',
    modelListShape: 'openai',
    requiresApiKey: true,
    supportsServerSource: true,
    supportsByok: false,
  },
  {
    providerId: 'volcengine-mock',
    model: 'doubao-mock',
    modelListShape: 'openai',
    requiresApiKey: true,
    supportsServerSource: true,
    supportsByok: false,
  },
  {
    providerId: 'claude-mock',
    model: 'claude-mock',
    modelListShape: 'openai',
    requiresApiKey: true,
    supportsServerSource: true,
    supportsByok: false,
  },
];

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('provider contract matrix', () => {
  it('keeps manifest, runtime and validation registries on the same provider set', () => {
    const expectedIds = PROVIDER_CONTRACT_CASES.map(item => item.providerId);

    expect(BUILTIN_AI_PROVIDER_IDS).toEqual(expectedIds);
    expect(runtimeRegistry.list()).toEqual(expectedIds);
    expect(Object.keys(getBuiltinProviderValidationRegistry())).toEqual(
      expectedIds
    );
  });

  it.each(PROVIDER_CONTRACT_CASES)(
    '$providerId resolves one usable runtime contract',
    ({
      providerId,
      model,
      requiresApiKey,
      supportsServerSource,
      supportsByok,
    }) => {
      const manifest = resolveBuiltinAiProviderManifest(providerId);
      const registryItem = resolveProviderRegistryItem(providerId);
      const baseUrl = `https://${providerId}.example/v1`;
      expect(manifest).toBeDefined();
      expect(runtimeRegistry.isRuntimeProvider(providerId)).toBe(true);
      expect(registryItem.providerId).toBe(providerId);
      expect(
        registryItem.resolveRequestTarget({
          apiKey: 'test-key',
          baseUrl,
          model,
        })
      ).toEqual({
        requestUrl: `${baseUrl}${manifest?.requestPolicy.endpoint}`,
        requestModel: model,
      });
      if (supportsByok) {
        expect(
          registryItem.validateConfigForSource({
            config: { apiKey: 'test-key', baseUrl, model },
            source: 'byok',
          })
        ).toEqual({ ok: true });
      } else {
        expect(manifest?.sourceCapabilities.byok).toBe(false);
      }
      expect(
        typeof registryItem.createRuntimeProvider(
          { apiKey: 'test-key', baseUrl, model },
          () => undefined
        ).generate
      ).toBe('function');
      expect(manifest?.requestPolicy.byokApiKeyRequired).toBe(requiresApiKey);
      expect(manifest?.sourceCapabilities.server).toBe(supportsServerSource);
      expect(registryItem.supportsSource('server')).toBe(supportsServerSource);
      expect(registryItem.supportsSource('byok')).toBe(supportsByok);
      expect(
        registryItem.validateConfigForSource({
          config: { apiKey: '', baseUrl, model: '' },
          source: 'byok',
        })
      ).toMatchObject({ ok: false, reason: 'missing_model' });
      if (supportsByok) {
        expect(
          registryItem.validateConfigForSource({
            config: { apiKey: '', baseUrl, model },
            source: 'byok',
          }).ok
        ).toBe(!requiresApiKey);
      }
    }
  );

  it.each(PROVIDER_CONTRACT_CASES)(
    '$providerId validates through its manifest-declared model endpoint',
    async ({ providerId, model, modelListShape }) => {
      const manifest = resolveBuiltinAiProviderManifest(providerId);
      const endpoint = manifest?.validationAdapter.listModels?.endpoint;
      const baseUrl = `https://${providerId}.example/v1`;
      const fetchMock = vi.fn<
        (
          /** Provider 验证请求地址。 */ input: RequestInfo | URL,
          /** Provider 验证请求参数。 */ init?: RequestInit
        ) => Promise<Response>
      >(async () =>
        new Response(
          JSON.stringify(
            modelListShape === 'ollama'
              ? { models: [{ name: model }] }
              : modelListShape === 'dashscope'
                ? {
                    output: {
                      page_no: 1,
                      page_size: 200,
                      total: 1,
                      models: [{ model, capabilities: ['TG'] }],
                    },
                  }
                : { data: [{ id: model }] }
          ),
          { status: 200 }
        )
      );
      vi.stubGlobal('fetch', fetchMock);

      const result = await resolveProviderValidationAdapter(
        providerId
      ).validate(
        {},
        {
          modelDomain: 'ai',
          providerConfigs: {
            [providerId]: { apiKey: 'test-key', baseUrl, model },
          },
        }
      );

      expect(result.ok).toBe(true);
      expect(fetchMock).toHaveBeenCalled();
      const validationUrl = new URL(String(fetchMock.mock.calls[0]?.[0]));
      expect(validationUrl.origin + validationUrl.pathname).toBe(
        `${baseUrl}${endpoint}`
      );
      if (modelListShape === 'dashscope') {
        expect(validationUrl.searchParams.get('page_no')).toBe('1');
        expect(validationUrl.searchParams.get('page_size')).toBe('200');
        /** 中文：此矩阵验证 AI 域目录，TTS 由独立域请求筛选。 */
        expect(validationUrl.searchParams.getAll('capabilities')).toEqual([
          'TG',
        ]);
      }
      const headers = new Headers(fetchMock.mock.calls[0]?.[1]?.headers);
      if (providerId === 'claude' || providerId === 'claude-mock') {
        expect(headers.get('x-api-key')).toBe('test-key');
        expect(headers.get('anthropic-version')).toBe('2023-06-01');
      } else {
        expect(headers.get('authorization')).toBe('Bearer test-key');
      }
    }
  );
});
