import { describe, it, expect, afterAll } from 'vitest';
import { resolveCollectionName, createVectorStore } from './createVectorStore';
import type { EmbeddingProvider } from 'lib/memory/contracts/EmbeddingProvider';

describe('resolveCollectionName', () => {
  it('returns base name when no model is provided', () => {
    expect(resolveCollectionName('ollama')).toBe('ai-interviewer-memory-ollama');
  });

  it('returns base name when model is empty string', () => {
    expect(resolveCollectionName('ollama', '')).toBe('ai-interviewer-memory-ollama');
  });

  it('includes sanitized provider and slugified model', () => {
    expect(resolveCollectionName('ollama', 'embeddinggemma:latest')).toBe(
      'ai-interviewer-memory-ollama-embeddinggemma-latest',
    );
  });

  it('sanitizes special characters in provider', () => {
    expect(resolveCollectionName('Aliyun DashScope', 'text-embedding-v4')).toBe(
      'ai-interviewer-memory-aliyun-dashscope-text-embedding-v4',
    );
  });

  it('resolves aliyun-mock with text-embedding-v4-mock', () => {
    expect(resolveCollectionName('aliyun-mock', 'text-embedding-v4-mock')).toBe(
      'ai-interviewer-memory-aliyun-mock-text-embedding-v4-mock',
    );
  });
});

/**
 * Integration: createVectorStore → addDocuments → similaritySearch roundtrip.
 * Proves the resolved collection name produces a working vector store.
 */
const QDRANT_URL = process.env.QDRANT_URL;
const describeWithQdrant = QDRANT_URL ? describe : describe.skip;

describeWithQdrant('createVectorStore integration (real Qdrant)', () => {
  const testCollection = resolveCollectionName('test-provider', `integration-${Date.now()}`);

  const fakeProvider: EmbeddingProvider = {
    embed: async (text: string) => {
      const dim = 16;
      const vec = new Array(dim).fill(0);
      for (let i = 0; i < text.length; i++) vec[i % dim] += text.charCodeAt(i) / 1000;
      const norm = Math.sqrt(vec.reduce((s, v) => s + v * v, 0)) || 1;
      return vec.map(v => v / norm);
    },
    embedMany: async (texts: string[]) =>
      Promise.all(texts.map(t => fakeProvider.embed(t))),
  };

  it('writes and searches via resolved collection name', async () => {
    const store = createVectorStore(fakeProvider, testCollection);

    await store.addDocuments([
      { pageContent: '面试评分标准：技术能力 40%', metadata: { knowledgeBaseId: 'kb-integration' } },
    ]);

    const results = await store.similaritySearch('面试评分标准', 3);
    expect(results.length).toBeGreaterThan(0);
    expect(results[0].pageContent).toContain('面试评分标准');
  });

  afterAll(async () => {
    try {
      await fetch(`${QDRANT_URL}/collections/${testCollection}`, { method: 'DELETE' });
    } catch { /* cleanup */ }
  });
});
