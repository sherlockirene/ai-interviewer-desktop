import { describe, expect, it } from 'vitest';

import type { AiProviderTransport } from 'lib/ai/AiProvider';
import { createOpenAiCompatibleEmbeddingAdapter } from '../request/embedding/openAiCompatibleEmbeddingAdapter';
import type { ProviderRegistryItem } from '../core/providerRegistry';
import type { OcrProvider } from 'shared/ocr/types';
import { createAiCapabilityRuntime } from '../aiCapabilityRuntime';

const createAdditionalLlmRuntimeEntry = (): Omit<
  ProviderRegistryItem,
  'providerId'
> => {
  const transport: AiProviderTransport = {
    generate: async (
      /** 中文：测试 Provider 只验证统一 transport 注册，不解释任务语义。 */
      _request
    ) => ({ rawText: '{"ok":true}' }),
  };
  return {
    /** 中文：测试 Provider 通过 Adapter 工厂提供统一 transport。 */
    createRuntimeProvider: () => transport,
    /** 中文：测试 Provider 不对流式错误做兼容回退。 */
    streamFallbackPolicy: () => 'throw',
    /** 中文：测试 Provider 的请求目标由自身运行配置解析。 */
    resolveRequestTarget: config => ({
      requestUrl: `${config.baseUrl}/chat`,
      requestModel: config.model,
    }),
    /** 中文：测试 Provider 明确声明支持的请求来源。 */
    supportsSource: () => true,
    /** 中文：测试 Provider 不要求额外凭证，便于验证装配边界。 */
    validateConfigForSource: () => ({ ok: true }),
    /** 中文：测试 Provider 将原始错误交给统一应用错误结构。 */
    mapProviderError: () => ({
      code: 'fatal',
      message: 'test provider error',
      retryable: false,
    }),
    /** 中文：测试 Provider 不使用 Server 绑定地址。 */
    supportsServerBindingEndpoint: false,
  };
};

describe('aiCapabilityRuntime', () => {
  it('为每个 AI 能力创建独立且可复用的运行时 Registry', () => {
    const runtime = createAiCapabilityRuntime();

    /** 中文：LLM、Embedding、STT、OCR 的 Provider 协议不能互相混用。 */
    expect(runtime.llmProviderRegistry).toBeDefined();
    expect(runtime.embeddingProviderRegistry).toBeDefined();
    expect(runtime.sttProviderRegistry).toBeDefined();
    expect(runtime.ocrProviderRegistry).toBeDefined();
    expect(runtime.llmProviderRegistry).not.toBe(
      runtime.embeddingProviderRegistry
    );
    expect(runtime.sttProviderRegistry).not.toBe(runtime.ocrProviderRegistry);
  });

  it('每次创建应用运行时都得到独立的 Registry 实例', () => {
    const firstRuntime = createAiCapabilityRuntime();
    const secondRuntime = createAiCapabilityRuntime();

    /** 中文：不同应用实例不能共享可变的 Provider 运行状态。 */
    expect(firstRuntime.llmProviderRegistry).not.toBe(
      secondRuntime.llmProviderRegistry
    );
    expect(firstRuntime.embeddingProviderRegistry).not.toBe(
      secondRuntime.embeddingProviderRegistry
    );
    expect(firstRuntime.sttProviderRegistry).not.toBe(
      secondRuntime.sttProviderRegistry
    );
    expect(firstRuntime.ocrProviderRegistry).not.toBe(
      secondRuntime.ocrProviderRegistry
    );
  });

  it('装配根把额外 Provider 注册项传入对应能力 Registry', () => {
    const embeddingAdapter = createOpenAiCompatibleEmbeddingAdapter(
      'test-package'
    );
    const ocrProvider: OcrProvider = {
      recognize: async () => ({ blocks: [{ text: 'test' }] }),
    };

    const runtime = createAiCapabilityRuntime({
      additionalProviderPackages: [
        {
          /** 中文：测试用多能力 ProviderPackage 稳定标识。 */
          providerId: 'test-package',
          /** 中文：测试用 Embedding 协议适配器。 */
          embedding: { adapter: embeddingAdapter },
          /** 中文：测试用 OCR 领域实现。 */
          ocr: { provider: ocrProvider },
        },
      ],
    });

    expect(runtime.embeddingProviderRegistry.resolve('test-package')).toBe(
      embeddingAdapter
    );
    expect(runtime.ocrProviderRegistry.resolve('test-package')).toBe(
      ocrProvider
    );
  });

  it('一个 ProviderPackage 可以按能力拆入多个专属 Registry', () => {
    const embeddingAdapter = createOpenAiCompatibleEmbeddingAdapter(
      'test-package'
    );
    const ocrProvider: OcrProvider = {
      recognize: async () => ({ blocks: [{ text: 'package' }] }),
    };

    const runtime = createAiCapabilityRuntime({
      additionalProviderPackages: [
        {
          /** 中文：一个厂商能力包的唯一 Provider 身份。 */
          providerId: 'test-package',
          /** 中文：该厂商提供 Embedding 协议适配器。 */
          embedding: { adapter: embeddingAdapter },
          /** 中文：该厂商提供 OCR 领域适配器。 */
          ocr: { provider: ocrProvider },
        },
      ],
    });

    expect(runtime.embeddingProviderRegistry.resolve('test-package')).toBe(
      embeddingAdapter
    );
    expect(runtime.ocrProviderRegistry.resolve('test-package')).toBe(
      ocrProvider
    );
    expect(runtime.llmProviderRegistry.has('test-package')).toBe(false);
    expect(runtime.sttProviderRegistry.list()).not.toContain(
      'test-package:stt'
    );
  });

  it('同一个 ProviderPackage 不能重复声明相同 Provider 身份', () => {
    expect(() =>
      createAiCapabilityRuntime({
        additionalProviderPackages: [
          {
            /** 中文：第一个测试能力包。 */
            providerId: 'duplicate-package',
          },
          {
            /** 中文：重复的测试能力包。 */
            providerId: 'duplicate-package',
          },
        ],
      })
    ).toThrowError('duplicate_ai_capability_provider_package:duplicate-package');
  });

  it('装配根把额外 LLM Provider 注册项传入 LLM Registry', () => {
    const runtime = createAiCapabilityRuntime({
      additionalProviderPackages: [
        {
          /** 中文：测试 LLM Provider 的设置/Registry 稳定标识。 */
          providerId: 'test-llm',
          /** 中文：测试 LLM Provider 的统一 transport 运行时条目。 */
          llm: createAdditionalLlmRuntimeEntry(),
        },
      ],
    });

    expect(runtime.llmProviderRegistry.has('test-llm')).toBe(true);
    expect(runtime.llmProviderRegistry.resolve('test-llm').providerId).toBe(
      'test-llm'
    );
  });
});
