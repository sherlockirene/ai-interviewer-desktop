import { describe, expect, it } from 'vitest';
import {
  assertLoopbackHttpUrl,
  benchmarkCollectionsToDelete,
  buildBenchmarkCollectionPrefix,
  summarizeDurations,
} from '../knowledgeQdrantBenchmarkSupport';

describe('knowledge Qdrant benchmark safety and timing', () => {
  it('accepts only local HTTP service addresses', () => {
    expect(assertLoopbackHttpUrl('http://127.0.0.1:6333').hostname).toBe(
      '127.0.0.1'
    );
    expect(assertLoopbackHttpUrl('http://localhost:11434').hostname).toBe(
      'localhost'
    );
    expect(() => assertLoopbackHttpUrl('https://qdrant.example.com')).toThrow(
      'benchmark_target_must_be_local_http'
    );
    expect(() => assertLoopbackHttpUrl('http://192.168.1.20:6333')).toThrow(
      'benchmark_target_must_be_local_http'
    );
  });

  it('builds a bounded, unique benchmark collection prefix', () => {
    expect(buildBenchmarkCollectionPrefix('20261027-run_01')).toBe(
      'ai-interviewer-memory-bench-20261027-run-01'
    );
    expect(() => buildBenchmarkCollectionPrefix('***')).toThrow(
      'benchmark_run_id_invalid'
    );
  });

  it('cleans only collections owned by the current benchmark run', () => {
    const prefix = 'ai-interviewer-memory-bench-20261027-run-01';
    expect(
      benchmarkCollectionsToDelete(
        [
          `${prefix}-structure`,
          'ai-interviewer-memory-ollama-embeddinggemma-latest',
          `${prefix}-legacy`,
        ],
        prefix
      )
    ).toEqual([`${prefix}-structure`, `${prefix}-legacy`]);
  });

  it('summarizes total, median, p95 and max stage timings', () => {
    expect(summarizeDurations([1, 2, 3, 4, 100])).toEqual({
      count: 5,
      totalMs: 110,
      averageMs: 22,
      medianMs: 3,
      p95Ms: 100,
      maxMs: 100,
    });
    expect(summarizeDurations([])).toEqual({
      count: 0,
      totalMs: 0,
      averageMs: 0,
      medianMs: 0,
      p95Ms: 0,
      maxMs: 0,
    });
  });
});
