import { describe, expect, it, vi } from 'vitest';
import type { MemoryProvider } from '../../src/lib/memory/contracts/MemoryProvider';
import type { MemoryChunk } from '../../src/lib/memory/types';
import { parseKnowledgeRetrievalManifest } from '../knowledgeRetrievalEval';
import { runKnowledgeQdrantRetrievalEvaluation } from '../knowledgeQdrantRetrievalRun';

describe('knowledge Qdrant retrieval evaluation runner', () => {
  it('compares smaller Top-K prefixes from one larger production search', async () => {
    const cases = parseKnowledgeRetrievalManifest({
      version: 1,
      corpusSha256: 'b'.repeat(64),
      topK: 5,
      cases: [
        {
          id: 'rank-seven',
          split: 'holdout',
          category: 'concurrency',
          query: 'How is the payload published?',
          answerability: 'answerable',
          anchors: ['consumer acquire observes released index'],
          sourceRef: 'SPSC / slot reuse',
        },
      ],
    }).cases;
    const search = vi.fn(
      async (
        input: Parameters<MemoryProvider['search']>[0]
      ): Promise<MemoryChunk[]> =>
        Array.from({ length: input.topK }, (_, index) => ({
          id: `candidate-${index + 1}`,
          content:
            index === 6
              ? 'consumer acquire observes released index'
              : `unrelated candidate ${index + 1}`,
          metadata: {
            createdAt: '2026-11-01T00:00:00.000Z',
            knowledgeBaseId: 'target-kb',
          },
        }))
    );
    const measure = async <T>(
      _stage: string,
      operation: () => Promise<T>
    ): Promise<T> => operation();

    const result = await runKnowledgeQdrantRetrievalEvaluation({
      cases,
      topK: 5,
      additionalTopKs: [10],
      knowledgeBaseId: 'target-kb',
      memoryProvider: { search },
      timer: { measure },
    });

    expect(search).toHaveBeenCalledTimes(1);
    expect(search).toHaveBeenCalledWith({
      question: 'How is the payload published?',
      topK: 10,
      knowledgeBaseIds: ['target-kb'],
    });
    expect(result.evaluation.summary.foundEvidenceCount).toBe(0);
    expect(
      result.evaluationsByTopK.map(({ topK, summary }) => ({
        topK,
        foundEvidenceCount: summary.foundEvidenceCount,
        completeEvidenceQueryCount: summary.completeEvidenceQueryCount,
      }))
    ).toEqual([
      { topK: 5, foundEvidenceCount: 0, completeEvidenceQueryCount: 0 },
      { topK: 10, foundEvidenceCount: 1, completeEvidenceQueryCount: 1 },
    ]);
    expect(result.searchResults[0]).toMatchObject({
      candidateLimit: 10,
      candidatePreviews: [
        'unrelated candidate 1',
        'unrelated candidate 2',
        'unrelated candidate 3',
        'unrelated candidate 4',
        'unrelated candidate 5',
        'unrelated candidate 6',
        'consumer acquire observes released index',
        'unrelated candidate 8',
        'unrelated candidate 9',
        'unrelated candidate 10',
      ],
      anchorRanks: [
        { anchor: 'consumer acquire observes released index', rank: 7 },
      ],
    });
  });

  it('uses the production search boundary and keeps no-answer cases reviewable', async () => {
    const cases = parseKnowledgeRetrievalManifest({
      version: 1,
      corpusSha256: 'a'.repeat(64),
      topK: 3,
      cases: [
        {
          id: 'supported',
          split: 'holdout',
          category: 'concurrency',
          query: 'How is a value published?',
          answerability: 'answerable',
          anchors: ['release store publishes payload'],
          sourceRef: 'memory model / q02',
        },
        {
          id: 'unsupported',
          split: 'holdout',
          category: 'out-of-scope',
          query: 'What does the corpus say about Rust?',
          answerability: 'unanswerable',
          anchors: [],
          sourceRef: null,
        },
      ],
    }).cases;
    const search = vi.fn(
      async (
        input: Parameters<MemoryProvider['search']>[0]
      ): Promise<MemoryChunk[]> => [
        {
          id: input.question === cases[0]?.query ? 'evidence' : 'nearest',
          content:
            input.question === cases[0]?.query
              ? 'release store publishes payload'
              : 'nearest unrelated result',
          metadata: {
            createdAt: '2026-11-01T00:00:00.000Z',
            knowledgeBaseId: 'target-kb',
          },
        },
      ]
    );
    const measure = async <T>(
      _stage: string,
      operation: () => Promise<T>
    ): Promise<T> => operation();

    const result = await runKnowledgeQdrantRetrievalEvaluation({
      cases,
      topK: 3,
      knowledgeBaseId: 'target-kb',
      memoryProvider: { search },
      timer: { measure },
    });

    expect(search).toHaveBeenCalledTimes(2);
    expect(search).toHaveBeenNthCalledWith(1, {
      question: 'How is a value published?',
      topK: 3,
      knowledgeBaseIds: ['target-kb'],
    });
    expect(result.evaluation.summary.evidenceRecallAtK).toBe(1);
    expect(result.evaluation.summary.unanswerableQueryCount).toBe(1);
    expect(result.searchResults[1]).toMatchObject({
      id: 'unsupported',
      completeEvidenceFound: null,
      topCandidatePreviews: ['nearest unrelated result'],
    });
  });
});
