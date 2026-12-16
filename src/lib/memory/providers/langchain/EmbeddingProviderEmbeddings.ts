// LangChain Embeddings adapter for the local EmbeddingProvider abstraction.
import { Embeddings } from '@langchain/core/embeddings';

import type {
  EmbeddingBatch,
  EmbeddingProvider,
  EmbeddingVector,
} from '../../contracts/EmbeddingProvider';

/**
 * Bridges the EmbeddingProvider interface to LangChain Embeddings.
 */
export class EmbeddingProviderEmbeddings extends Embeddings {
  private readonly embedder: EmbeddingProvider;

  constructor(embedder: EmbeddingProvider) {
    super({});
    this.embedder = embedder;
  }

  async embedDocuments(texts: string[]): Promise<EmbeddingBatch> {
    return this.embedder.embedMany(texts);
  }

  async embedQuery(text: string): Promise<EmbeddingVector> {
    return this.embedder.embed(text);
  }
}
