/** 中文：已知提供方使用用户可读名称，未来新增提供方回退到实际身份。 */
export const resolveEmbeddingProviderLabel = (
  /** 中文：Embedding 提供方身份。 */ providerId: string
): string =>
  (
    ({ openai: 'OpenAI', ollama: 'Ollama', aliyun: 'Aliyun' }) as Record<
      string,
      string
    >
  )[providerId] ?? providerId;
