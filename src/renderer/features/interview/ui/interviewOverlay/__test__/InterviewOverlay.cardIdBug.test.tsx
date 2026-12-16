// @vitest-environment jsdom
// TDD Red test: verify cardId is correctly passed when regenerating answer
// Bug: Clicking regenerate sends AI request but UI stays in "no answer" state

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

describe('InterviewOverlay regenerate answer cardId bug', () => {
  afterEach(() => {
    for (const root of mountedRoots.splice(0)) {
      act(() => {
        root.unmount();
      });
    }
    document.body.innerHTML = '';
  });

  it('should pass correct cardId when regenerating answer', () => {
    const onUserAction = vi.fn();

    // Initial state: card exists but has no answer
    const viewState = createViewState({
      status: 'idle',
      stt: { status: 'idle' },
      ai: { status: 'idle' },
      cards: {
        all: [
          {
            cardId: 'card-abc-123',
            questionText: 'What is React?',
            isActive: true,
          },
        ],
        activeCardId: 'card-abc-123',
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

    // Initially should show "no saved answer" error
    expect(container.textContent).toContain('no saved answer');

    // Verify AI_REQUEST_ANSWER action should be called with correct cardId
    // This simulates what happens when clicking "Regenerate Answer" button
    const regenerateAction = {
      type: 'AI_REQUEST_ANSWER' as const,
      question: 'What is React?',
      cardId: 'card-abc-123', // Should pass the active card ID
    };

    // Simulate the action dispatch
    onUserAction(regenerateAction);

    // Now simulate the state AFTER AI_REQUEST_ANSWER is processed
    // The key is: viewState.ai.cardId must be set to the correct card ID
    const generatingViewState = createViewState({
      status: 'awaiting_ai',
      stt: { status: 'idle' },
      ai: {
        status: 'requesting',
        generation: 1,
        question: 'What is React?',
        cardId: 'card-abc-123', // MUST match the active card ID
      },
      cards: {
        all: [
          {
            cardId: 'card-abc-123',
            questionText: 'What is React?',
            isActive: true,
          },
        ],
        activeCardId: 'card-abc-123',
        totalCount: 0,
        hasMore: false,
      },
      /** 中文：QA 生命周期通过卡片作用域低频状态传入，流式正文由叶子快照订阅。 */
      taskStateByCardId: new Map([
        ['card-abc-123', {
          status: 'requesting',
          generation: 1,
          question: 'What is React?',
          cardId: 'card-abc-123',
        }],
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

    // Should NOT show "no saved answer" anymore - this is the bug!
    // If cardId doesn't match, it will still show the error
    expect(container.textContent).not.toContain('no saved answer');
    expect(container.textContent).not.toContain('Answer unavailable');
  });

  it('should handle missing cardId in AI state (defaults to true)', () => {
    const onUserAction = vi.fn();

    const viewState = createViewState({
      status: 'awaiting_ai',
      stt: { status: 'idle' },
      ai: {
        status: 'requesting',
        generation: 1,
        question: 'Test question?',
        // cardId is undefined - should default isRequestCard to true
      },
      cards: {
        all: [
          {
            cardId: 'card-123',
            questionText: 'Test question?',
            isActive: true,
          },
        ],
        activeCardId: 'card-123',
        totalCount: 0,
        hasMore: false,
      },
      /** 中文：没有 cardId 时仍按当前卡片作用域承载请求生命周期。 */
      taskStateByCardId: new Map([
        ['card-123', {
          status: 'requesting',
          generation: 1,
          question: 'Test question?',
        }],
      ]),
    });

    const { container } = renderOverlay({
      viewState,
      isAlwaysOnTop: false,
      showMissingAnswerError: true,
      showPendingQuestionPanel: false,
      onUserAction,
    });

    // When cardId is undefined, isRequestCard defaults to true
    // So it should show awaiting state, not "no saved answer"
    expect(container.textContent).not.toContain('no saved answer');
  });

  it('should show error when cardId mismatches', () => {
    const onUserAction = vi.fn();

    const viewState = createViewState({
      status: 'awaiting_ai',
      stt: { status: 'idle' },
      ai: {
        status: 'requesting',
        generation: 1,
        question: 'Different question?',
        cardId: 'card-other', // Different from active card!
      },
      cards: {
        all: [
          {
            cardId: 'card-active',
            questionText: 'Active question?',
            isActive: true,
          },
        ],
        activeCardId: 'card-active',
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

    // Active card should show "no saved answer" because AI is for different card
    expect(container.textContent).toContain('no saved answer');
  });
});
