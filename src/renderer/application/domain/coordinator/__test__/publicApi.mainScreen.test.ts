import { describe, expect, it, vi } from 'vitest';
import {
  buildCoordinatorMainScreenViewState,
  createStableMainScreenViewState,
} from '../core/publicApi';

describe('Coordinator MainScreen view state projection', () => {
  it('主屏流式状态只保留生命周期，不携带高频正文和增量计数', () => {
    const aiState = {
      status: 'streaming' as const,
      generation: 3,
      question: 'Q',
      cardId: 'card-1',
      partialAnswer: {
        summary: '高频正文',
        keyPoints: ['P'],
        explanation: 'E',
        fieldStatus: {
          summary: 'streaming' as const,
          keyPoints: 'done' as const,
          explanation: 'done' as const,
        },
      },
      stream: {
        partialAnswer: {
          summary: '高频正文',
          keyPoints: ['P'],
          explanation: 'E',
          fieldStatus: {
            summary: 'streaming' as const,
            keyPoints: 'done' as const,
            explanation: 'done' as const,
          },
        },
        phase: 'streaming' as const,
        deltaCount: 99,
        firstDeltaAt: 10,
        lastDeltaAt: 20,
      },
    };
    const state = buildCoordinatorMainScreenViewState({
      sttController: {
        getState: () => ({ status: 'idle' }),
      } as never,
      aiController: {
        getState: () => aiState,
      } as never,
      pendingQuestionManager: {
        getPendingQuestion: vi.fn(() => undefined),
        getAcceptedPendingQuestion: vi.fn(() => undefined),
      } as never,
    });

    expect(state.ai).toMatchObject({
      status: 'streaming',
      generation: 3,
      question: 'Q',
      cardId: 'card-1',
      partialAnswer: {
        summary: '',
        keyPoints: [],
        explanation: '',
      },
      stream: {
        phase: 'streaming',
        deltaCount: 0,
      },
    });
    expect(state.ai.status === 'streaming' && state.ai.stream.partialAnswer).toEqual(
      expect.objectContaining({
        summary: '',
        keyPoints: [],
        explanation: '',
      })
    );
    expect(state.ai.status === 'streaming' && state.ai.stream.firstDeltaAt).toBeUndefined();
    expect(state.ai.status === 'streaming' && state.ai.stream.lastDeltaAt).toBeUndefined();
  });

  it('流式正文变化时复用同一主屏快照，终态变化时才生成新快照', () => {
    const stabilize = createStableMainScreenViewState();
    // 中文：没有 STT 变化时，主屏的其他稳定分支保持同一引用。
    const stableSttState = { status: 'idle' as const };
    const streamingState = (summary: string) => ({
      status: 'awaiting_ai' as const,
      stt: stableSttState,
      ai: {
        status: 'streaming' as const,
        generation: 3,
        question: 'Q',
        cardId: 'card-1',
        partialAnswer: {
          summary,
          keyPoints: [],
          explanation: '',
          fieldStatus: {
            summary: 'streaming' as const,
            keyPoints: 'pending' as const,
            explanation: 'pending' as const,
          },
        },
        stream: {
          partialAnswer: {
            summary,
            keyPoints: [],
            explanation: '',
            fieldStatus: {
              summary: 'streaming' as const,
              keyPoints: 'pending' as const,
              explanation: 'pending' as const,
            },
          },
          phase: 'streaming' as const,
          deltaCount: summary.length,
        },
      },
    });

    // 中文：模拟同一请求在两个流式增量之间只改变正文和计数。
    const firstSnapshot = stabilize(streamingState('A'));
    const secondSnapshot = stabilize(streamingState('AB'));

    expect(secondSnapshot).toBe(firstSnapshot);
    expect(secondSnapshot.ai.status).toBe('streaming');

    const completedSnapshot = stabilize({
      ...streamingState('AB'),
      status: 'generated' as const,
      ai: {
        status: 'completed' as const,
        generation: 3,
        question: 'Q',
        cardId: 'card-1',
        answer: {
          summary: 'AB',
          keyPoints: [],
          explanation: '',
        },
        performance: {
          totalDurationMs: 10,
          streamDeltaCount: 2,
          streamFallbackOccurred: false,
        },
      },
    });

    expect(completedSnapshot).not.toBe(firstSnapshot);
    expect(completedSnapshot.ai.status).toBe('completed');
  });
});
