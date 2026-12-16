import type { EmbeddingProviderRuntimeRegistration } from './embeddingProviderRegistry';
import { createOllamaEmbeddingAdapter } from './ollamaEmbeddingAdapter';
import { createOpenAiCompatibleEmbeddingAdapter } from './openAiCompatibleEmbeddingAdapter';
import { createDashScopeEmbeddingAdapter } from './dashScopeEmbeddingAdapter';

/** 中文：创建内置 Embedding Provider 的协议注册描述。 */
export const createBuiltinEmbeddingProviderRegistrations =
  (): readonly EmbeddingProviderRuntimeRegistration[] => [
    {
      /** 中文：Ollama Embedding Provider 的稳定标识。 */
      providerId: 'ollama',
      entry: {
        /** 中文：Ollama 原生 Embedding 协议适配器。 */
        adapter: createOllamaEmbeddingAdapter(),
      },
    },
    {
      /** 中文：OpenAI Embedding Provider 的稳定标识。 */
      providerId: 'openai',
      entry: {
        /** 中文：OpenAI Embedding 协议适配器。 */
        adapter: createOpenAiCompatibleEmbeddingAdapter('openai'),
      },
    },
    {
      /** 中文：阿里云 DashScope Embedding Provider 的稳定标识。 */
      providerId: 'aliyun',
      entry: {
        /** 中文：阿里云 DashScope Native 文本向量协议适配器。 */
        adapter: createDashScopeEmbeddingAdapter(),
      },
    },
  ];
