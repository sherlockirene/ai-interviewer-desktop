// Abstraction for deterministic text embeddings used by long-term memory.

/**
 * A single dense vector generated from text.
 */
export type EmbeddingVector = number[];

/**
 * A batch of dense vectors corresponding to a text array.
 */
export type EmbeddingBatch = EmbeddingVector[];

/**
 * Embedding generator for long-term memory text content.
 */
export interface EmbeddingProvider {
  embed(text: string): Promise<EmbeddingVector>;

  embedMany(texts: string[]): Promise<EmbeddingBatch>;
}
