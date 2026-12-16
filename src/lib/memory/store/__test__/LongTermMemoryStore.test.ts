// Unit tests for long-term memory storage and retrieval behavior.
import { describe, expect, it, vi } from 'vitest';

import type { EmbeddingProvider } from '../../contracts/EmbeddingProvider';
import { InMemoryVectorStore } from '../InMemoryVectorStore';
import { LongTermMemoryStore } from '../LongTermMemoryStore';
import type { MemoryEntry } from '../../types';
import type {
  VectorQueryOptions,
  VectorRecord,
  VectorStore,
} from '../../contracts/VectorStore';

class RecordingVectorStore implements VectorStore<MemoryEntry> {
  readonly records: VectorRecord<MemoryEntry>[] = [];

  async upsert(record: VectorRecord<MemoryEntry>): Promise<void> {
    this.records.push(record);
  }

  async query(
    _embedding: number[],
    _options: VectorQueryOptions
  ): Promise<never[]> {
    return [];
  }
}

const createKeywordEmbedder = (): EmbeddingProvider => ({
  embed: async (text: string) => buildKeywordVector(text),
  embedMany: async (texts: string[]) => {
    const results: number[][] = [];
    for (const text of texts) {
      results.push(buildKeywordVector(text));
    }
    return results;
  },
});

const buildKeywordVector = (text: string): number[] => {
  const normalized = text.toLowerCase();
  return [
    normalized.includes('ai') ? 1 : 0,
    normalized.includes('memory') ? 1 : 0,
    normalized.includes('audio') ? 1 : 0,
  ];
};

describe('LongTermMemoryStore', () => {
  it('writes entries with normalized metadata', async () => {
    const vectorStore = new RecordingVectorStore();
    const store = new LongTermMemoryStore({
      embedder: {
        embed: async text => [text.length],
        embedMany: async texts => {
          const result: number[][] = [];
          for (const text of texts) {
            result.push([text.length]);
          }
          return result;
        },
      },
      vectorStore,
      idFactory: () => 'memory-1',
      now: () => new Date('2024-01-02T00:00:00.000Z'),
    });

    const result = await store.addEntry({
      kind: 'note',
      content: 'Remember the follow-up question.',
      metadata: {
        source: 'interview',
        tags: ['prep'],
        knowledgeBaseId: 'kb-cpp',
        documentVersion: 'sha256-cpp',
        pageNumber: 2,
        sourceBlockId: 'block-2',
        sourceStart: 10,
        sourceEnd: 20,
        method: 'text',
        ordinal: 4,
        sectionPath: ['C++ 面试'],
        contentKind: 'question_answer',
      },
    });

    expect(result.persisted).toBe(true);
    expect(result.reason).toBeNull();
    expect(result.entry.id).toBe('memory-1');
    expect(result.entry.metadata.createdAt).toBe('2024-01-02T00:00:00.000Z');
    expect(result.entry.metadata).toMatchObject({
      knowledgeBaseId: 'kb-cpp',
      documentVersion: 'sha256-cpp',
      pageNumber: 2,
      sourceBlockId: 'block-2',
      sourceStart: 10,
      sourceEnd: 20,
      method: 'text',
      ordinal: 4,
      sectionPath: ['C++ 面试'],
      contentKind: 'question_answer',
    });
    expect(vectorStore.records).toHaveLength(1);
    expect(vectorStore.records[0]?.payload).toEqual(result.entry);
  });

  it('formats question-answer memory content', async () => {
    const store = new LongTermMemoryStore({
      embedder: {
        embed: async () => [0],
        embedMany: async () => [[0]],
      },
      vectorStore: new RecordingVectorStore(),
      idFactory: () => 'qa-1',
    });

    const result = await store.addQuestionAnswer({
      question: 'What is RAG?',
      answer: 'Retrieval-augmented generation combines search with LLM output.',
      summary: 'RAG improves factual grounding.',
    });

    expect(result.persisted).toBe(true);
    expect(result.entry.kind).toBe('question_answer');
    expect(result.entry.content).toContain('Question: What is RAG?');
    expect(result.entry.content).toContain(
      'Answer: Retrieval-augmented generation'
    );
    expect(result.entry.content).toContain(
      'Summary: RAG improves factual grounding.'
    );
  });

  it('retrieves relevant memories with filtering', async () => {
    let nextId = 0;
    const store = new LongTermMemoryStore({
      embedder: createKeywordEmbedder(),
      vectorStore: new InMemoryVectorStore(),
      idFactory: () => `memory-${nextId++}`,
    });

    await store.addEntry({
      kind: 'note',
      content: 'AI memory strategies for interviews.',
    });
    await store.addEntry({
      kind: 'note',
      content: 'Audio capture troubleshooting tips.',
    });
    await store.addEntry({
      kind: 'note',
      content: 'AI tips for follow-up questions.',
    });

    const strictResults = await store.search('ai memory', {
      limit: 3,
      minScore: 0.8,
    });

    expect(strictResults).toHaveLength(1);
    expect(strictResults[0]?.entry.content).toContain('AI memory strategies');

    const limitedResults = await store.search('ai', { limit: 1 });
    expect(limitedResults).toHaveLength(1);
    expect(limitedResults[0]?.entry.content).toContain('AI tips');
  });

  it('returns non-persisted result when the embedder fails', async () => {
    const vectorStore = new RecordingVectorStore();
    const failingEmbedder: EmbeddingProvider = {
      embed: async () => {
        throw new Error('boom');
      },
      embedMany: async () => {
        throw new Error('boom');
      },
    };

    const store = new LongTermMemoryStore({
      embedder: failingEmbedder,
      vectorStore,
      idFactory: () => 'id-fail',
    });

    const result = await store.addEntry({
      kind: 'note',
      content: 'Should not crash result.',
    });

    expect(result.entry.id).toBe('id-fail');
    expect(result.persisted).toBe(false);
    expect(result.reason).toBe('embedding_failed');
    expect(vectorStore.records).toHaveLength(0);
  });

  it('returns non-persisted result when embedder produces empty vectors', async () => {
    const vectorStore = new RecordingVectorStore();
    const logger = {
      debug: vi.fn(),
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
    };
    const embedder: EmbeddingProvider = {
      embed: async () => [],
      embedMany: async () => [],
    };

    const store = new LongTermMemoryStore({
      embedder,
      vectorStore,
      logger,
      idFactory: () => 'id-empty',
    });

    const result = await store.addEntry({
      kind: 'note',
      content: 'Should remain in-memory only.',
    });

    expect(result.entry.id).toBe('id-empty');
    expect(result.persisted).toBe(false);
    expect(result.reason).toBe('embedding_empty');
    expect(vectorStore.records).toHaveLength(0);
    expect(logger.warn).toHaveBeenNthCalledWith(1, 'memory_embedding_empty', {
      module: 'memory',
      operation: 'write_embedding',
    });
    expect(logger.warn).toHaveBeenNthCalledWith(2, 'memory_write_skipped', {
      module: 'memory',
      operation: 'write',
      reason: 'embedding_empty',
    });
  });

  it('returns no results when the embedder produces empty vectors', async () => {
    const logger = {
      debug: vi.fn(),
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
    };
    const embedder: EmbeddingProvider = {
      embed: async () => [],
      embedMany: async () => [],
    };

    const store = new LongTermMemoryStore({
      embedder,
      logger,
      vectorStore: new InMemoryVectorStore(),
    });

    await store.addEntry({
      kind: 'note',
      content: 'Nothing should be stored.',
    });

    logger.warn.mockClear();

    const results = await store.search('ai memory');
    expect(results).toHaveLength(0);
    expect(logger.warn).toHaveBeenNthCalledWith(1, 'memory_embedding_empty', {
      module: 'memory',
      operation: 'search_embedding',
    });
    expect(logger.warn).toHaveBeenNthCalledWith(2, 'memory_search_degraded', {
      module: 'memory',
      operation: 'search',
      reason: 'embedding_empty',
    });
  });
});
