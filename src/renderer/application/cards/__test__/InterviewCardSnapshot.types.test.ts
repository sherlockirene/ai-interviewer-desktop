// Type-level tests for InterviewCardSnapshot with performance metrics.
import { describe, it, expect } from 'vitest';
import type { InterviewCardSnapshot } from '../InterviewCardSnapshot';
import type { AiPerformanceMetrics } from '../../../domain/ai/contracts';

describe('InterviewCardSnapshot types', () => {
  it('should accept card with performance metrics', () => {
    const performance: AiPerformanceMetrics = {
      totalDurationMs: 1200,
      firstTokenLatencyMs: 250,
      lastDeltaAt: 1712345678900,
      streamDeltaCount: 15,
      streamFallbackOccurred: false,
      promptTokens: 300,
    };

    const snapshot: InterviewCardSnapshot = {
      cardId: 'test-card',
      questionText: 'Test question',
      answerText: 'Test answer',
      createdAt: Date.now(),
      finalTokenUsage: { input: 300, output: 700 },
      provider: { id: 'openai', displayName: 'OpenAI' },
      performance, // 【红测】验证performance字段可赋值
    };

    expect(snapshot.performance).toEqual(performance);
    expect(snapshot.performance?.totalDurationMs).toBe(1200);
    expect(snapshot.performance?.firstTokenLatencyMs).toBe(250);
    expect(snapshot.performance?.streamDeltaCount).toBe(15);
    expect(snapshot.performance?.streamFallbackOccurred).toBe(false);
    expect(snapshot.performance?.promptTokens).toBe(300);
  });

  it('should accept card without performance metrics (backward compatibility)', () => {
    const snapshot: InterviewCardSnapshot = {
      cardId: 'test-card',
      questionText: 'Test question',
      createdAt: Date.now(),
    };

    // 【红测】验证performance字段是可选的
    expect(snapshot.performance).toBeUndefined();
  });

  it('should accept card with partial performance metrics', () => {
    const snapshot: InterviewCardSnapshot = {
      cardId: 'test-card',
      questionText: 'Test question',
      createdAt: Date.now(),
      performance: {
        totalDurationMs: 800,
        streamDeltaCount: 10,
        streamFallbackOccurred: true,
        // 可选字段未提供
      },
    };

    expect(snapshot.performance?.totalDurationMs).toBe(800);
    expect(snapshot.performance?.firstTokenLatencyMs).toBeUndefined();
    expect(snapshot.performance?.promptTokens).toBeUndefined();
  });
});
