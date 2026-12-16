// Unit tests for the EmbeddingProviderEmbeddings adapter.
import { describe, expect, it } from 'vitest';

import { EmbeddingProviderEmbeddings } from '../EmbeddingProviderEmbeddings';

describe('EmbeddingProviderEmbeddings', () => {
  it('delegates embedQuery to the embedding provider', async () => {
    const adapter = new EmbeddingProviderEmbeddings({
      embed: async (text: string) => [text.length],
      embedMany: async () => [],
    });

    await expect(adapter.embedQuery('hello')).resolves.toEqual([5]);
  });

  it('delegates embedDocuments to the embedding provider', async () => {
    const adapter = new EmbeddingProviderEmbeddings({
      embed: async () => [],
      embedMany: async (texts: string[]) => texts.map((text) => [text.length]),
    });

    await expect(
      adapter.embedDocuments(['a', 'bbb'])
    ).resolves.toEqual([[1], [3]]);
  });
});
