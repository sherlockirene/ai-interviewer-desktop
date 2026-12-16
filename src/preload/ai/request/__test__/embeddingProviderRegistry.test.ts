import { describe, expect, it } from 'vitest';
import { createAiCapabilityRuntime } from '../../aiCapabilityRuntime';
import { createEmbeddingProviderRegistry } from '../embedding/embeddingProviderRegistry';
import { createOpenAiCompatibleEmbeddingAdapter } from '../embedding/openAiCompatibleEmbeddingAdapter';

/** 中文：需要内置 Provider 的测试通过真实装配根取得 Registry。 */
const createBuiltinEmbeddingProviderRegistry = () =>
  createAiCapabilityRuntime().embeddingProviderRegistry;

describe('EmbeddingProviderRegistry', () => {
  it('新增 Provider 只需追加注册描述和协议 Adapter，不改业务调用方', () => {
    const adapter = createOpenAiCompatibleEmbeddingAdapter('volcengine');
    const registry = createEmbeddingProviderRegistry({
      providerRegistrations: [
        {
          /** 中文：新增 Provider 的稳定能力标识。 */
          providerId: 'volcengine',
          entry: {
            /** 中文：新增 Provider 的协议适配器。 */
            adapter,
          },
        },
      ],
    });

    expect(registry.list()).toContain('volcengine');
    expect(registry.resolve('volcengine')).toBe(adapter);
  });

  it('重复 Provider 注册在装配阶段显式失败', () => {
    const adapter = createOpenAiCompatibleEmbeddingAdapter('ollama');

    expect(() =>
      createEmbeddingProviderRegistry({
        providerRegistrations: [
          {
            /** 中文：故意与内置 Provider 使用相同标识。 */
            providerId: 'ollama',
            entry: {
              /** 中文：重复注册不能覆盖内置 Adapter。 */
              adapter,
            },
          },
          {
            /** 中文：第二个同 ID 注册项用于验证显式装配去重。 */
            providerId: 'ollama',
            entry: {
              /** 中文：同 ID 的第二个 Adapter 也不能覆盖首个注册项。 */
              adapter,
            },
          },
        ],
      })
    ).toThrow('Duplicate embedding provider registration: ollama');
  });

  it('为已支持的 Provider 返回明确的协议适配器', () => {
    const registry = createBuiltinEmbeddingProviderRegistry();
    const baseInput = {
      model: 'embedding-model',
      text: 'hello embedding',
      baseUrl: 'https://provider.example/v1',
      headers: { Authorization: 'Bearer test-key' },
    };

    const ollamaRequest = registry.resolve('ollama').buildRequest(baseInput);
    const openAiRequest = registry.resolve('openai').buildRequest(baseInput);
    const aliyunRequest = registry.resolve('aliyun').buildRequest({
      ...baseInput,
      baseUrl: 'https://provider.example/api/v1',
    });

    expect(registry.resolve('ollama').failurePolicy).toBe('degrade_to_empty');
    expect(registry.resolve('openai').failurePolicy).toBe('throw');
    expect(registry.resolve('aliyun').failurePolicy).toBe('throw');

    expect(ollamaRequest.endpoint).toBe(
      'https://provider.example/v1/api/embeddings'
    );
    expect(ollamaRequest.payload).toEqual({
      model: 'embedding-model',
      prompt: 'hello embedding',
    });
    expect(openAiRequest.endpoint).toBe(
      'https://provider.example/v1/embeddings'
    );
    expect(openAiRequest.payload).toEqual({
      model: 'embedding-model',
      input: 'hello embedding',
    });
    expect(aliyunRequest.endpoint).toBe(
      'https://provider.example/api/v1/services/embeddings/text-embedding/text-embedding'
    );
    expect(aliyunRequest.payload).toEqual({
      model: 'embedding-model',
      input: { texts: ['hello embedding'] },
      parameters: { output_type: 'dense' },
    });
  });

  it('未知 Provider 不会回退到隐式通用适配器', () => {
    const registry = createBuiltinEmbeddingProviderRegistry();

    expect(() => registry.resolve('volcengine')).toThrow(
      'Unsupported embedding provider: volcengine'
    );
  });

  it('按 Provider 协议解析原始向量和用量', () => {
    const registry = createBuiltinEmbeddingProviderRegistry();

    expect(
      registry.resolve('ollama').parseResponse({
        embedding: [0.1, 'invalid', 0.2],
        prompt_eval_count: 4,
      }, { isBatch: false })
    ).toEqual({
      embedding: [0.1, 0.2],
      usage: {
        unit: 'token',
        quantity: 4,
        inputQuantity: 4,
        outputQuantity: 0,
      },
    });
    expect(
      registry.resolve('aliyun').parseResponse({
        output: {
          embeddings: [{ embedding: [0.3, null, 0.4], text_index: 0 }],
        },
        usage: { prompt_tokens: 7, total_tokens: 7 },
      }, { isBatch: false })
    ).toEqual({
      embedding: [0.3, 0.4],
      usage: {
        unit: 'token',
        quantity: 7,
        inputQuantity: 7,
        outputQuantity: 0,
      },
    });
  });

  it('Provider 未返回可靠用量时不伪造 token 用量', () => {
    const registry = createBuiltinEmbeddingProviderRegistry();

    expect(
      registry.resolve('aliyun').parseResponse(
        { output: { embeddings: [{ embedding: [0.1, 0.2], text_index: 0 }] } },
        { isBatch: false }
      )
    ).toEqual({
      embedding: [0.1, 0.2],
    });
    expect(
      registry.resolve('ollama').parseResponse(
        { embedding: [0.3, 0.4] },
        { isBatch: false }
      )
    ).toEqual({
      embedding: [0.3, 0.4],
    });
    expect(
      registry.resolve('aliyun').parseResponse(
        {
          output: {
            embeddings: [{ embedding: [0.3, 0.4], text_index: 0 }],
          },
          usage: { total_tokens: 11 },
        },
        { isBatch: false }
      )
    ).toEqual({
      embedding: [0.3, 0.4],
      usage: {
        unit: 'token',
        quantity: 11,
        outputQuantity: 0,
      },
    });
  });

  it('保持 embedMany 的批量协议，不把一次业务请求拆成多次单条请求', () => {
    const registry = createBuiltinEmbeddingProviderRegistry();
    const baseInput = {
      model: 'embedding-model',
      baseUrl: 'https://provider.example/v1',
      headers: { Authorization: 'Bearer test-key' },
    };

    const ollamaRequest = registry.resolve('ollama').buildRequest({
      ...baseInput,
      /** 中文：一次业务批量请求中的全部文本。 */
      text: ['hello one', 'hello two'],
    });
    const openAiRequest = registry.resolve('openai').buildRequest({
      ...baseInput,
      /** 中文：兼容协议批量输入必须原样交给 Provider。 */
      text: ['hello one', 'hello two'],
    });
    const aliyunRequest = registry.resolve('aliyun').buildRequest({
      ...baseInput,
      /** 中文：DashScope Native 同样以一次请求承载批量文本。 */
      text: ['hello one', 'hello two'],
    });

    expect(ollamaRequest.endpoint).toBe(
      'https://provider.example/v1/api/embed'
    );
    expect(ollamaRequest.payload).toEqual({
      model: 'embedding-model',
      input: ['hello one', 'hello two'],
    });
    expect(openAiRequest.endpoint).toBe(
      'https://provider.example/v1/embeddings'
    );
    expect(openAiRequest.payload).toEqual({
      model: 'embedding-model',
      input: ['hello one', 'hello two'],
    });
    expect(aliyunRequest.endpoint).toBe(
      'https://provider.example/v1/services/embeddings/text-embedding/text-embedding'
    );
    expect(aliyunRequest.payload).toEqual({
      model: 'embedding-model',
      input: { texts: ['hello one', 'hello two'] },
      parameters: { output_type: 'dense' },
    });

    expect(
      registry.resolve('ollama').parseResponse(
        {
          embeddings: [
            [0.1, 0.2],
            [0.3, 0.4],
          ],
          prompt_eval_count: 8,
        },
        { isBatch: true }
      )
    ).toEqual({
      embeddings: [
        [0.1, 0.2],
        [0.3, 0.4],
      ],
      usage: {
        unit: 'token',
        quantity: 8,
        inputQuantity: 8,
        outputQuantity: 0,
      },
    });
    expect(
      registry.resolve('aliyun').parseResponse(
        {
          output: {
            embeddings: [
              { embedding: [0.1, 0.2], text_index: 0 },
              { embedding: [0.3, 0.4], text_index: 1 },
            ],
          },
          usage: { total_tokens: 8 },
        },
        { isBatch: true }
      )
    ).toEqual({
      embeddings: [
        [0.1, 0.2],
        [0.3, 0.4],
      ],
      usage: {
        unit: 'token',
        quantity: 8,
        outputQuantity: 0,
      },
    });
    expect(
      registry.resolve('aliyun').parseResponse(
        {
          output: {
            embeddings: [
              { embedding: [0.5, 0.6], text_index: 0 },
              { embedding: [0.7, 0.8], text_index: 1 },
            ],
          },
          usage: { prompt_tokens: 9, total_tokens: 9 },
        },
        { isBatch: true }
      )
    ).toEqual({
      embeddings: [
        [0.5, 0.6],
        [0.7, 0.8],
      ],
      usage: {
        unit: 'token',
        quantity: 9,
        inputQuantity: 9,
        outputQuantity: 0,
      },
    });
  });
});
