// End-to-end integration test for AI -> Card persistence with performance data
// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup } from '@testing-library/react';

import { SessionInterviewCardSource } from 'renderer/application/cards/SessionInterviewCardSource';
import { InterviewAiSnapshotService } from 'renderer/application/domain/coordinator/handlers/interviewAiSnapshotService';
import { toAnswerPayload } from 'renderer/features/interview/ui/interviewOverlay/InterviewOverlayStates';
import type { AiAnswerState, AiAnswer, AiPerformanceMetrics } from 'renderer/domain/ai/contracts';
import type { CardViewModel } from 'renderer/application/types/InterviewApplicationTypes';

describe('AI to Card Performance Persistence E2E', () => {
  let cardSource: SessionInterviewCardSource;
  let snapshotService: InterviewAiSnapshotService;

  beforeEach(() => {
    cardSource = new SessionInterviewCardSource();
    snapshotService = new InterviewAiSnapshotService({
      sessionCardSource: cardSource,
      notify: vi.fn(),
    });
  });

  afterEach(() => {
    cleanup();
  });

  // 【红测】验证完整的 AI -> Card -> UI 数据流包含 performance
  it('should persist complete card data including performance after AI completion', () => {
    // Step 1: 创建卡片并记录问题
    const cardId = 'card-123';
    const questionText = 'Explain debouncing in JavaScript';

    cardSource.upsert({
      cardId,
      questionText,
      createdAt: Date.now(),
    });

    // Step 2: 模拟 AI 完成状态（包含 performance）
    const mockPerformance: AiPerformanceMetrics = {
      totalDurationMs: 2543,
      firstTokenLatencyMs: 245,
      lastDeltaAt: Date.now(),
      streamDeltaCount: 42,
      streamFallbackOccurred: false,
      promptTokens: 1250,
    };

    const mockAnswer: AiAnswer = {
      summary: 'Debouncing is a programming technique to limit function execution.',
      keyPoints: [
        'Limits function calls',
        'Waits for pause in events',
        'Useful for search inputs',
      ],
      explanation: 'Detailed explanation of debouncing with examples...',
      reasoning: 'Helps optimize performance by reducing unnecessary function calls.',
      usage: {
        unit: 'token',
        quantity: 1850,
        inputQuantity: 1250,
        outputQuantity: 600,
      },
      provider: { id: 'openai', displayName: 'OpenAI' },
    };

    const completedState: AiAnswerState = {
      status: 'completed',
      generation: 1,
      question: questionText,
      cardId,
      answer: mockAnswer,
      performance: mockPerformance,
    };

    // Step 3: 调用 snapshot service 保存完成状态
    snapshotService.recordCompletedAnswerSnapshot(completedState);

    // Step 4: 验证卡片 snapshot 包含完整的 performance 数据
    const savedCard = cardSource.getById(cardId);
    expect(savedCard).toBeDefined();
    expect(savedCard?.performance).toEqual(mockPerformance);
    expect(savedCard?.summary).toBe(mockAnswer.summary);
    expect(savedCard?.keyPoints).toEqual(mockAnswer.keyPoints);
    expect(savedCard?.provider).toEqual(mockAnswer.provider);

    // Step 5: 模拟 ViewModel 构建（模拟 useInterviewOverlayCards 逻辑）
    const cardViewModel: CardViewModel = {
      cardId: savedCard!.cardId,
      questionText: savedCard!.questionText,
      isActive: true,
      answer: {
        summary: savedCard!.summary ?? '',
        keyPoints: savedCard!.keyPoints ?? [],
        explanation: savedCard!.explanation ?? '',
        reasoning: savedCard!.reasoning,
        usage: savedCard!.finalTokenUsage,
        provider: savedCard!.provider,
        performance: savedCard!.performance,
      },
      provider: savedCard!.provider,
      performance: savedCard!.performance,
    };

    // Step 6: 验证 toAnswerPayload 正确传递 performance
    const answerPayload = toAnswerPayload({
      summary: cardViewModel.answer?.summary ?? '',
      keyPoints: cardViewModel.answer?.keyPoints ?? [],
      explanation: cardViewModel.answer?.explanation ?? '',
      reasoning: cardViewModel.answer?.reasoning,
      usage: cardViewModel.answer?.usage as unknown as import('lib/ai/types').AiUsage,
      provider: cardViewModel.answer?.provider,
      performance: cardViewModel.answer?.performance,
      inputImages: undefined,
    });

    expect(answerPayload).toBeDefined();
    expect(answerPayload?.performance).toEqual(mockPerformance);
    expect(answerPayload?.provider).toEqual(mockAnswer.provider);
    expect(answerPayload?.finalTokenUsage).toEqual({
      input: 1250,
      output: 600,
    });

  });

  // 【红测】验证 stopped 状态（部分完成）也保存 performance
  it('should persist performance data for stopped/partial answers', () => {
    const cardId = 'card-456';
    const questionText = 'Explain throttling';

    cardSource.upsert({
      cardId,
      questionText,
      createdAt: Date.now(),
    });

    const mockPerformance: AiPerformanceMetrics = {
      totalDurationMs: 1200,
      firstTokenLatencyMs: 180,
      streamDeltaCount: 15,
      streamFallbackOccurred: true,
    };

    const stoppedState: AiAnswerState = {
      status: 'stopped',
      generation: 1,
      question: questionText,
      cardId,
      answer: {
        summary: 'Partial answer about throttling',
        keyPoints: ['Point 1'],
        explanation: '',
      },
      stream: {
        phase: 'cancelled_partial',
        partialAnswer: {
          summary: 'Partial answer about throttling',
          keyPoints: ['Point 1'],
          explanation: '',
          fieldStatus: {
            summary: 'done',
            keyPoints: 'done',
            explanation: 'pending',
          },
        },
        deltaCount: 15,
        firstDeltaAt: Date.now() - 1000,
        lastDeltaAt: Date.now(),
      },
      performance: mockPerformance,
    };

    snapshotService.recordCompletedAnswerSnapshot(stoppedState);

    const savedCard = cardSource.getById(cardId);
    // stopped 状态的 performance 也应该被保存
    expect(savedCard?.performance).toEqual(mockPerformance);
    expect(savedCard?.answerStatus).toBe('partial');
  });

  // 【红测】验证没有 performance 时的向后兼容
  it('should handle cards without performance data (backward compatibility)', () => {
    const cardId = 'card-legacy';

    cardSource.upsert({
      cardId,
      questionText: 'Legacy question',
      createdAt: Date.now(),
      summary: 'Legacy answer',
      // 没有 performance 字段
    });

    const savedCard = cardSource.getById(cardId);
    expect(savedCard?.performance).toBeUndefined();

    // ViewModel 应该能处理没有 performance 的情况
    const cardViewModel: CardViewModel = {
      cardId: savedCard!.cardId,
      questionText: savedCard!.questionText,
      isActive: true,
      answer: {
        summary: savedCard!.summary ?? '',
        keyPoints: savedCard!.keyPoints ?? [],
        explanation: savedCard!.explanation ?? '',
        performance: savedCard!.performance, // undefined
      },
    };

    const answerPayload = toAnswerPayload({
      summary: cardViewModel.answer?.summary ?? '',
      keyPoints: cardViewModel.answer?.keyPoints ?? [],
      explanation: cardViewModel.answer?.explanation ?? '',
      performance: cardViewModel.answer?.performance,
      inputImages: undefined,
    });

    expect(answerPayload).toBeDefined();
    expect(answerPayload?.performance).toBeUndefined();
  });

  // 【红测】验证完整的 AnswerPayload 结构用于 TokenUsageDisplay
  it('should produce AnswerPayload compatible with TokenUsageDisplay', () => {
    const mockPerformance: AiPerformanceMetrics = {
      totalDurationMs: 3000,
      firstTokenLatencyMs: 500,
      lastDeltaAt: Date.now(),
      streamDeltaCount: 100,
      streamFallbackOccurred: false,
      promptTokens: 2000,
    };

    const cardViewModel: CardViewModel = {
      cardId: 'card-display',
      questionText: 'Test question',
      isActive: true,
      answer: {
        summary: 'Test answer',
        keyPoints: [],
        explanation: 'Explanation',
        usage: { input: 2000, output: 800 },
        provider: { id: 'anthropic', displayName: 'Anthropic' },
        performance: mockPerformance,
      },
      finalTokenUsage: { input: 2000, output: 800 },
      provider: { id: 'anthropic', displayName: 'Anthropic' },
      performance: mockPerformance,
    };

    const answerPayload = toAnswerPayload({
      summary: cardViewModel.answer?.summary ?? '',
      keyPoints: cardViewModel.answer?.keyPoints ?? [],
      explanation: cardViewModel.answer?.explanation ?? '',
      usage: cardViewModel.answer?.usage as unknown as import('lib/ai/types').AiUsage,
      provider: cardViewModel.answer?.provider,
      performance: cardViewModel.answer?.performance,
      inputImages: undefined,
    });

    // TokenUsageDisplay 需要的所有字段
    expect(answerPayload).toMatchObject({
      summary: 'Test answer',
      keyPoints: [],
      finalTokenUsage: {
        input: 2000,
        output: 800,
      },
      provider: {
        id: 'anthropic',
        displayName: 'Anthropic',
      },
      performance: {
        totalDurationMs: 3000,
        firstTokenLatencyMs: 500,
        streamDeltaCount: 100,
        streamFallbackOccurred: false,
        promptTokens: 2000,
      },
    });
  });
});
