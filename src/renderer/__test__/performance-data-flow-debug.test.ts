// Debug test for performance data flow - simulates actual UI usage
// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';

import { SessionInterviewCardSource } from 'renderer/application/cards/SessionInterviewCardSource';
import { InterviewAiSnapshotService } from 'renderer/application/domain/coordinator/handlers/interviewAiSnapshotService';
import type { AiAnswerState, AiPerformanceMetrics, AiAnswer } from 'renderer/domain/ai/contracts';
import type { CardViewModel } from 'renderer/application/types/InterviewApplicationTypes';

describe('Performance Data Flow Debug', () => {
  it('should have performance in CardViewModel when snapshot is saved', () => {
    // 1. Setup - create card source (like in real app)
    const cardSource = new SessionInterviewCardSource();
    const snapshotService = new InterviewAiSnapshotService({
      sessionCardSource: cardSource,
      notify: vi.fn(),
    });

    // 2. Create a card
    const cardId = 'test-card-1';
    cardSource.upsert({
      cardId,
      questionText: 'Test question',
      createdAt: Date.now(),
    });

    // 3. Simulate AI completion with performance
    const mockPerformance: AiPerformanceMetrics = {
      totalDurationMs: 2500,
      firstTokenLatencyMs: 300,
      lastDeltaAt: Date.now(),
      streamDeltaCount: 50,
      streamFallbackOccurred: false,
      promptTokens: 1000,
    };

    const mockAnswer: AiAnswer = {
      summary: 'Test summary',
      keyPoints: ['Point 1', 'Point 2'],
      explanation: 'Test explanation',
      usage: {
        unit: 'token',
        quantity: 1500,
        inputQuantity: 1000,
        outputQuantity: 500,
      },
      provider: { id: 'test', displayName: 'Test Provider' },
    };

    const completedState: AiAnswerState = {
      status: 'completed',
      generation: 1,
      question: 'Test question',
      cardId,
      answer: mockAnswer,
      performance: mockPerformance,
    };

    // 4. Call snapshot service (like InterviewAiCoordinator does)
    snapshotService.recordCompletedAnswerSnapshot(completedState);

    // 5. Get the saved card
    const savedCard = cardSource.getById(cardId);
    console.log('Saved card:', JSON.stringify(savedCard, null, 2));

    // 6. Verify performance is saved
    expect(savedCard?.performance).toEqual(mockPerformance);
    expect(savedCard?.finalTokenUsage).toEqual({
      input: 1000,
      output: 500,
    });

    // 7. Simulate CardViewModel building (like in actual app)
    const cardViewModel: CardViewModel = {
      cardId: savedCard!.cardId,
      questionText: savedCard!.questionText,
      isActive: true,
      answer: {
        summary: savedCard!.summary ?? '',
        keyPoints: savedCard!.keyPoints ?? [],
        explanation: savedCard!.explanation ?? '',
        reasoning: savedCard!.reasoning,
        usage: savedCard!.finalTokenUsage, // ViewModel expects { input, output }
        provider: savedCard!.provider,
        performance: savedCard!.performance,
      },
      finalTokenUsage: savedCard!.finalTokenUsage,
      provider: savedCard!.provider,
      performance: savedCard!.performance,
    };

    console.log('CardViewModel:', JSON.stringify(cardViewModel, null, 2));

    // 8. Simulate activeAnswer building (like useInterviewOverlayCards does)
    const activeAnswer = {
      ...(cardViewModel.answer ?? {
        summary: '',
        keyPoints: [],
        explanation: '',
      }),
      inputImages: undefined,
      finalTokenUsage: cardViewModel.answer?.usage,
      provider: cardViewModel.answer?.provider ?? cardViewModel.provider,
      performance: cardViewModel.answer?.performance ?? cardViewModel.performance,
    };

    console.log('activeAnswer:', JSON.stringify(activeAnswer, null, 2));

    // 9. Verify data is correct
    expect(activeAnswer.performance).toEqual(mockPerformance);
    expect(activeAnswer.finalTokenUsage).toEqual({
      input: 1000,
      output: 500,
    });
    expect(activeAnswer.provider).toEqual({ id: 'test', displayName: 'Test Provider' });
  });

  it('should handle missing usage data gracefully', () => {
    const cardSource = new SessionInterviewCardSource();
    const snapshotService = new InterviewAiSnapshotService({
      sessionCardSource: cardSource,
      notify: vi.fn(),
    });

    const cardId = 'test-card-2';
    cardSource.upsert({
      cardId,
      questionText: 'Test question without usage',
      createdAt: Date.now(),
    });

    const mockPerformance: AiPerformanceMetrics = {
      totalDurationMs: 1000,
      streamDeltaCount: 10,
      streamFallbackOccurred: false,
    };

    const mockAnswer: AiAnswer = {
      summary: 'Summary without usage',
      keyPoints: [],
      explanation: 'Explanation',
      // No usage field
    };

    const completedState: AiAnswerState = {
      status: 'completed',
      generation: 1,
      question: 'Test question without usage',
      cardId,
      answer: mockAnswer,
      performance: mockPerformance,
    };

    snapshotService.recordCompletedAnswerSnapshot(completedState);

    const savedCard = cardSource.getById(cardId);
    console.log('Saved card (no usage):', JSON.stringify(savedCard, null, 2));

    // When answer has no usage, finalTokenUsage should not be set
    expect(savedCard?.finalTokenUsage).toBeUndefined();
    expect(savedCard?.performance).toEqual(mockPerformance);
  });
});
