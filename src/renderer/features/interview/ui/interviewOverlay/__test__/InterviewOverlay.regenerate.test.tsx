// @vitest-environment jsdom
// TDD Red test: verify AnswerArea shows awaiting state when regenerating answer
// Bug: AnswerArea stays in error state "该卡片尚未保存回答" when clicking regenerate

import { describe, expect, it, vi, afterEach } from 'vitest';
import * as React from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { InterviewOverlay } from '../../InterviewOverlay';
import type { InterviewViewState } from 'renderer/application/types/InterviewApplicationTypes';

const mountedRoots: ReturnType<typeof createRoot>[] = [];

const renderOverlay = (
  props: React.ComponentProps<typeof InterviewOverlay>
) => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  mountedRoots.push(root);
  act(() => {
    root.render(React.createElement(InterviewOverlay, props));
  });
  return { container, root };
};

const createViewState = (
  overrides: Partial<InterviewViewState> = {}
): InterviewViewState => ({
  status: 'idle',
  stt: { status: 'idle' },
  ai: { status: 'idle' },
  cards: {
    all: [],
    activeCardId: null,
    totalCount: 0,
    hasMore: false,
  },
  ...overrides,
});

describe('InterviewOverlay answer regeneration bug', () => {
  afterEach(() => {
    for (const root of mountedRoots.splice(0)) {
      act(() => {
        root.unmount();
      });
    }
    document.body.innerHTML = '';
  });

  it('should show awaiting state when regenerating answer for card without saved answer', () => {
    const onUserAction = vi.fn();

    // Initial state: card exists but has no answer
    const viewState = createViewState({
      status: 'idle',
      stt: { status: 'idle' },
      ai: { status: 'idle' },
      cards: {
        all: [
          {
            cardId: 'card-1',
            questionText: 'Test question?',
            isActive: true,
            // No answer field - simulating "该卡片尚未保存回答"
          },
        ],
        activeCardId: 'card-1',
        totalCount: 0,
        hasMore: false,
      },
    });

    const { container } = renderOverlay({
      viewState,
      isAlwaysOnTop: false,
      showMissingAnswerError: true, // Enable the error display
      showPendingQuestionPanel: false,
      onUserAction,
    });

    // Initially should show "no saved answer" error (using English fallback text)
    expect(container.textContent).toContain('no saved answer');

    // Now simulate AI starting to generate (user clicked regenerate)
    const generatingViewState = createViewState({
      status: 'awaiting_ai',
      stt: { status: 'idle' },
      ai: {
        status: 'requesting',
        generation: 1,
        question: 'Test question?',
        cardId: 'card-1', // Same as active card
      },
      cards: {
        all: [
          {
            cardId: 'card-1',
            questionText: 'Test question?',
            isActive: true,
          },
        ],
        activeCardId: 'card-1',
        totalCount: 0,
        hasMore: false,
      },
      /** 中文：QA 生命周期通过卡片作用域低频状态传入，流式正文由叶子快照订阅。 */
      taskStateByCardId: new Map([
        [
          'card-1',
          {
            status: 'requesting',
            generation: 1,
            question: 'Test question?',
            cardId: 'card-1',
          },
        ],
      ]),
    });

    // Re-render with generating state
    act(() => {
      mountedRoots[mountedRoots.length - 1].render(
        React.createElement(InterviewOverlay, {
          viewState: generatingViewState,
          isAlwaysOnTop: false,
          showMissingAnswerError: true,
          showPendingQuestionPanel: false,
          onUserAction,
        })
      );
    });

    // Should NOT show "no saved answer" anymore
    expect(container.textContent).not.toContain('no saved answer');

    // Should show awaiting state (thinking indicator or stream state)
    expect(container.textContent).not.toContain('Answer unavailable');
  });

  it('should show a stopped partial answer instead of the missing-answer error', () => {
    const onUserAction = vi.fn();
    const viewState = createViewState({
      status: 'generated',
      ai: {
        status: 'stopped',
        generation: 1,
        question: 'Test question?',
        cardId: 'card-1',
        answer: {
          summary: 'Partial answer kept after cancellation',
          keyPoints: [],
          explanation: '',
        },
        stream: {
          partialAnswer: {
            summary: 'Partial answer kept after cancellation',
            keyPoints: [],
            explanation: '',
            fieldStatus: {
              summary: 'streaming',
              keyPoints: 'pending',
              explanation: 'pending',
            },
          },
          phase: 'cancelled_partial',
          deltaCount: 1,
        },
        performance: {
          totalDurationMs: 100,
          streamDeltaCount: 1,
          streamFallbackOccurred: false,
        },
      },
      cards: {
        all: [
          {
            cardId: 'card-1',
            questionText: 'Test question?',
            isActive: true,
          },
        ],
        activeCardId: 'card-1',
        totalCount: 1,
        hasMore: false,
      },
      /** 中文：停止态 partial 通过当前卡片作用域交给答案叶子展示。 */
      taskStateByCardId: new Map([
        [
          'card-1',
          {
            status: 'stopped',
            generation: 1,
            question: 'Test question?',
            cardId: 'card-1',
            answer: {
              summary: 'Partial answer kept after cancellation',
              keyPoints: [],
              explanation: '',
            },
            stream: {
              partialAnswer: {
                summary: 'Partial answer kept after cancellation',
                keyPoints: [],
                explanation: '',
                fieldStatus: {
                  summary: 'streaming',
                  keyPoints: 'pending',
                  explanation: 'pending',
                },
              },
              phase: 'cancelled_partial',
              deltaCount: 1,
            },
            performance: {
              totalDurationMs: 100,
              streamDeltaCount: 1,
              streamFallbackOccurred: false,
            },
          },
        ],
      ]),
    });

    const { container } = renderOverlay({
      viewState,
      isAlwaysOnTop: false,
      showMissingAnswerError: true,
      showPendingQuestionPanel: false,
      onUserAction,
    });

    expect(container.textContent).toContain(
      'Partial answer kept after cancellation'
    );
    expect(container.textContent).not.toContain('Answer unavailable');
  });

  it('should show awaiting state when cardId is missing but status is waiting', () => {
    const onUserAction = vi.fn();

    // AI is waiting but cardId is undefined (edge case)
    const viewState = createViewState({
      status: 'awaiting_ai',
      stt: { status: 'idle' },
      ai: {
        status: 'requesting',
        generation: 1,
        question: 'Test question?',
        // cardId is missing!
      },
      cards: {
        all: [
          {
            cardId: 'card-1',
            questionText: 'Test question?',
            isActive: true,
          },
        ],
        activeCardId: 'card-1',
        totalCount: 0,
        hasMore: false,
      },
      /** 中文：无 cardId 的等待态仍按当前卡片作用域传递。 */
      taskStateByCardId: new Map([
        [
          'card-1',
          {
            status: 'requesting',
            generation: 1,
            question: 'Test question?',
          },
        ],
      ]),
    });

    const { container } = renderOverlay({
      viewState,
      isAlwaysOnTop: false,
      showMissingAnswerError: true,
      showPendingQuestionPanel: false,
      onUserAction,
    });

    // When cardId is missing, isRequestCard defaults to true
    // So it should show awaiting state, not error
    expect(container.textContent).not.toContain('no saved answer');
  });

  it('should handle mismatch between ai.cardId and active card', () => {
    const onUserAction = vi.fn();

    // AI is generating for a DIFFERENT card
    const viewState = createViewState({
      status: 'awaiting_ai',
      stt: { status: 'idle' },
      ai: {
        status: 'requesting',
        generation: 1,
        question: 'Different question?',
        cardId: 'card-2', // Different from active card!
      },
      cards: {
        all: [
          {
            cardId: 'card-1',
            questionText: 'Active question?',
            isActive: true,
          },
          {
            cardId: 'card-2',
            questionText: 'Different question?',
            isActive: false,
          },
        ],
        activeCardId: 'card-1',
        totalCount: 0,
        hasMore: false,
      },
    });

    const { container } = renderOverlay({
      viewState,
      isAlwaysOnTop: false,
      showMissingAnswerError: true,
      showPendingQuestionPanel: false,
      onUserAction,
    });

    // Active card (card-1) should still show "no saved answer"
    // because AI is generating for a different card (card-2)
    expect(container.textContent).toContain('no saved answer');
  });
});
