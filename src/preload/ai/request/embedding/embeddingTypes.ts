/** Embedding Provider 返回给公共执行层的领域结果。 */
export type GenerateEmbeddingUsage = {
  /** 中文：用量单位，Embedding 当前按 token 记录。 */
  unit: 'token';
  /** 中文：本次请求的总用量；缺失时使用估算或零值。 */
  quantity: number;
  /** 中文：Provider 报告的输入 token 数量。 */
  inputQuantity?: number;
  /** 中文：Embedding 通常没有输出 token，保留字段以复用公共用量结构。 */
  outputQuantity?: number;
};

export type GenerateEmbeddingResult = {
  /** 中文：Provider 返回的向量，向量为空表示没有可交付结果。 */
  embedding: number[];
  /** 中文：Provider 原生或公共估算的用量信息。 */
  usage?: GenerateEmbeddingUsage;
};

/** 一次批量 Embedding 请求返回的、与输入顺序对应的向量集合。 */
export type GenerateEmbeddingBatchResult = {
  /** 中文：批量输入对应的向量列表，位置与输入文本一一对应。 */
  embeddings: number[][];
  /** 中文：Provider 原生或公共估算的本次批量用量信息。 */
  usage?: GenerateEmbeddingUsage;
};

/** 单条和批量 Embedding 适配器都可能返回的领域结果。 */
export type GenerateEmbeddingOperationResult =
  | GenerateEmbeddingResult
  | GenerateEmbeddingBatchResult;
