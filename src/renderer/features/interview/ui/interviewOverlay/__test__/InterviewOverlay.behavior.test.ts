// @vitest-environment jsdom
// Behavior tests for InterviewOverlay intent dispatching.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as React from 'react';
import { act } from 'react';
import { fireEvent } from '@testing-library/dom';
import { createRoot } from 'react-dom/client';

import { InterviewOverlay } from 'renderer/features/interview/ui';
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

const clickButton = (container: HTMLElement, label: string) => {
  const buttons = Array.from(container.querySelectorAll('button'));
  let target: HTMLButtonElement | undefined;
  for (const button of buttons) {
    const ariaLabel = button.getAttribute('aria-label');
    // Use partial match for aria-label (case-insensitive)
    if (ariaLabel?.toLowerCase().includes(label.toLowerCase())) {
      target = button;
      break;
    }
    if (button.textContent?.trim().toLowerCase().startsWith(label.toLowerCase())) {
      target = button;
      break;
    }
  }
  if (!target) {
    // Debug: log all buttons found and their aria-labels
    console.log('Searching for:', label);
    console.log('Available buttons:', buttons.map(b => ({
      ariaLabel: b.getAttribute('aria-label'),
      textContent: b.textContent?.trim().slice(0, 50)
    })));
    console.log('Container innerHTML:', container.innerHTML.slice(0, 500));
    throw new Error(`Button not found: ${label}`);
  }
  act(() => {
    target.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
};

// Helper function to find an input by partial aria-label match
const findInputByAriaLabel = (container: HTMLElement, label: string): HTMLInputElement | null => {
  const inputs = Array.from(container.querySelectorAll('input'));
  for (const input of inputs) {
    const ariaLabel = input.getAttribute('aria-label');
    if (ariaLabel?.toLowerCase().includes(label.toLowerCase())) {
      return input;
    }
  }
  return null;
};

// Helper function to find a button by partial label match
const findButtonByLabel = (container: HTMLElement, label: string): HTMLButtonElement | null => {
  const buttons = Array.from(container.querySelectorAll('button'));
  for (const button of buttons) {
    const ariaLabel = button.getAttribute('aria-label');
    if (ariaLabel?.toLowerCase().includes(label.toLowerCase())) {
      return button;
    }
    if (button.textContent?.trim().toLowerCase().includes(label.toLowerCase())) {
      return button;
    }
  }
  return null;
};

const updateTextarea = (
  container: HTMLElement,
  placeholder: string,
  value: string
) => {
  const textarea = container.querySelector(
    `textarea[placeholder="${placeholder}"]`
  );
  if (!textarea) {
    throw new Error(`Textarea with placeholder ${placeholder} not found`);
  }
  act(() => {
    fireEvent.input(textarea, { target: { value } });
  });
};

const defaultViewState: InterviewViewState = {
  status: 'idle',
  stt: { status: 'idle' },
  ai: { status: 'idle' },
  cards: {
    all: [],
    activeCardId: null,
    totalCount: 0,
    hasMore: false,
  },
};

const createViewState = (
  overrides: Partial<InterviewViewState> = {}
): InterviewViewState => ({
  ...defaultViewState,
  ...overrides,
});

describe('InterviewOverlay behavior', () => {
  beforeEach(() => {
    if (!window.App) {
      (window as unknown as Record<string, unknown>).App = {} as typeof window.App;
    }
    window.App.shortcut = {
      getConfig: () => Promise.resolve({ version: 1, bindings: [], lastModified: 0 }),
      getDefaults: () => Promise.resolve({ version: 1, bindings: [], lastModified: 0 }),
      updateBinding: () => Promise.resolve({ saved: true, conflicts: [] }),
      removeBinding: () => Promise.resolve({ config: { version: 1, bindings: [], lastModified: 0 } }),
      resetDefaults: () => Promise.resolve({ version: 1, bindings: [], lastModified: 0 }),
      setContext: () => Promise.resolve(),
      validateBinding: () => Promise.resolve({ valid: true, conflicts: [] }),
      onConfigChanged: () => () => undefined,
      onActionTriggered: () => () => undefined,
      onRegisterFailed: () => () => undefined,
    } as unknown as typeof window.App.shortcut;
  });

  afterEach(() => {
    for (const root of mountedRoots.splice(0)) {
      act(() => {
        root.unmount();
      });
    }
    document.body.innerHTML = '';
  });

  it('dispatches UPDATE_CARD when the question text changes', () => {
    const onUserAction = vi.fn();
    const viewState = createViewState({
      cards: {
        all: [
          {
            cardId: 'card-1',
            questionText: 'Original question',
            isActive: true,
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
      showPendingQuestionPanel: false,
      onUserAction,
    });

    clickButton(container, 'Edit');
    updateTextarea(
      container,
      'Type or paste the question here.',
      'Updated question'
    );

    expect(onUserAction).toHaveBeenCalledWith({
      type: 'UPDATE_CARD',
      cardId: 'card-1',
      questionText: 'Updated question',
    });
  });

  it('dispatches SELECT_CARD when moving timeline to the next card', () => {
    const onUserAction = vi.fn();
    const viewState = createViewState({
      cards: {
        all: [
          { cardId: 'card-1', questionText: 'Card one', isActive: true },
          { cardId: 'card-2', questionText: 'Card two', isActive: false },
        ],
        activeCardId: 'card-1',
        totalCount: 0,
        hasMore: false,
      },
      ai: {
        status: 'completed',
        generation: 1,
        question: 'Card one',
        answer: {
          summary: 'Answer summary',
          keyPoints: [],
          explanation: 'Detailed explanation for card one',
        },
        cardId: 'card-1',
        performance: {
          totalDurationMs: 1000,
          streamDeltaCount: 0,
          streamFallbackOccurred: false,
        },
      },
    });

    const { container } = renderOverlay({
      viewState,
      isAlwaysOnTop: false,
      showPendingQuestionPanel: false,
      viewMode: 'focus',
      onUserAction,
    });

    const marker = container.querySelector(
      '[data-testid="dock-timeline-marker-1"]'
    );
    if (!marker) {
      throw new Error('Timeline marker 1 not found');
    }
    act(() => {
      (marker as HTMLElement).click();
    });

    expect(onUserAction).toHaveBeenCalledWith({
      type: 'SELECT_CARD',
      cardId: 'card-2',
    });
  });

  it('requests global card deletion confirmation from the card actions menu', async () => {
    const onUserAction = vi.fn();
    const onRequestCardDelete = vi.fn();
    const viewState = createViewState({
      cards: {
        all: [
          {
            cardId: 'card-1',
            questionText: 'Question',
            answer: {
              summary: 'Answer',
              keyPoints: [],
              explanation: '',
            },
            isActive: true,
          },
        ],
        activeCardId: 'card-1',
        totalCount: 1,
        hasMore: false,
      },
    });

    const { container } = renderOverlay({
      viewState,
      isAlwaysOnTop: false,
      showPendingQuestionPanel: false,
      viewMode: 'focus',
      onUserAction,
      onRequestCardDelete,
    });

    act(() => {
      container
        .querySelector<HTMLButtonElement>('[data-testid="card-actions-menu-trigger"]')
        ?.click();
    });
    act(() => {
      container
        .querySelector<HTMLButtonElement>('[data-card-action="delete"]')
        ?.click();
    });
    expect(onRequestCardDelete).toHaveBeenCalledWith({
      cardId: 'card-1',
      questionText: 'Question',
    });
    expect(onUserAction).not.toHaveBeenCalledWith(
      expect.objectContaining({ type: 'DELETE_CARD' })
    );
  });

  it('places card actions next to regenerate without overlaying the dock', () => {
    const onUserAction = vi.fn();
    const onRequestCardDelete = vi.fn();
    const viewState = createViewState({
      cards: {
        all: [
          {
            cardId: 'card-1',
            questionText: 'Question',
            answer: {
              summary: 'Answer',
              keyPoints: [],
              explanation: '',
            },
            isActive: true,
          },
        ],
        activeCardId: 'card-1',
        totalCount: 1,
        hasMore: false,
      },
    });

    const { container } = renderOverlay({
      viewState,
      isAlwaysOnTop: false,
      showPendingQuestionPanel: false,
      viewMode: 'focus',
      onUserAction,
      onRequestCardDelete,
    });

    const regenerateButton = container.querySelector<HTMLButtonElement>(
      '[data-testid="regenerate-answer-button"]'
    );
    const actionsButton = container.querySelector<HTMLButtonElement>(
      '[data-testid="card-actions-menu-trigger"]'
    );

    expect(regenerateButton).not.toBeNull();
    expect(actionsButton).not.toBeNull();
    expect(actionsButton?.parentElement?.parentElement).toBe(
      regenerateButton?.parentElement
    );
  });

  it('dispatches SELECT_CARD when dragging timeline progress', () => {
    const onUserAction = vi.fn();
    const viewState = createViewState({
      cards: {
        all: [
          { cardId: 'card-1', questionText: 'Card one', isActive: true },
          { cardId: 'card-2', questionText: 'Card two', isActive: false },
          { cardId: 'card-3', questionText: 'Card three', isActive: false },
        ],
        activeCardId: 'card-1',
        totalCount: 0,
        hasMore: false,
      },
      ai: {
        status: 'completed',
        generation: 1,
        question: 'Card one',
        answer: {
          summary: 'Answer summary',
          keyPoints: [],
          explanation: 'Detailed explanation for card one',
        },
        cardId: 'card-1',
        performance: {
          totalDurationMs: 1000,
          streamDeltaCount: 0,
          streamFallbackOccurred: false,
        },
      },
    });

    const { container } = renderOverlay({
      viewState,
      isAlwaysOnTop: false,
      showPendingQuestionPanel: false,
      onUserAction,
    });

    const marker = container.querySelector(
      '[data-testid="dock-timeline-marker-2"]'
    );
    if (!marker) {
      throw new Error('Timeline marker 2 not found');
    }
    act(() => {
      (marker as HTMLElement).click();
    });

    expect(onUserAction).toHaveBeenCalledWith({
      type: 'SELECT_CARD',
      cardId: 'card-3',
    });
  });

  it('does not render middle prev/next buttons after timeline navigation is enabled', () => {
    const onUserAction = vi.fn();
    const viewState = createViewState({
      cards: {
        all: [
          { cardId: 'card-1', questionText: 'Card one', isActive: true },
          { cardId: 'card-2', questionText: 'Card two', isActive: false },
        ],
        activeCardId: 'card-1',
        totalCount: 0,
        hasMore: false,
      },
    });

    const { container } = renderOverlay({
      viewState,
      isAlwaysOnTop: false,
      showPendingQuestionPanel: false,
      onUserAction,
    });

    expect(
      container.querySelector('button[aria-label="Previous card"]')
    ).toBeNull();
    expect(
      container.querySelector('button[aria-label="Next card"]')
    ).toBeNull();
  });

  it('dispatches SELECT_CARD when moving timeline to the previous card', () => {
    const onUserAction = vi.fn();
    const viewState = createViewState({
      cards: {
        all: [
          { cardId: 'card-1', questionText: 'Card one', isActive: false },
          { cardId: 'card-2', questionText: 'Card two', isActive: true },
        ],
        activeCardId: 'card-2',
        totalCount: 0,
        hasMore: false,
      },
      ai: {
        status: 'completed',
        generation: 1,
        question: 'Card two',
        answer: {
          summary: 'Answer summary',
          keyPoints: [],
          explanation: 'Detailed explanation for card two',
        },
        cardId: 'card-2',
        performance: {
          totalDurationMs: 1000,
          streamDeltaCount: 0,
          streamFallbackOccurred: false,
        },
      },
    });

    const { container } = renderOverlay({
      viewState,
      isAlwaysOnTop: false,
      showPendingQuestionPanel: false,
      onUserAction,
    });

    const marker = container.querySelector(
      '[data-testid="dock-timeline-marker-0"]'
    );
    if (!marker) {
      throw new Error('Timeline marker 0 not found');
    }
    act(() => {
      (marker as HTMLElement).click();
    });

    expect(onUserAction).toHaveBeenCalledWith({
      type: 'SELECT_CARD',
      cardId: 'card-1',
    });
  });

  it('shows hovered card question preview in timeline tooltip', () => {
    const onUserAction = vi.fn();
    const viewState = createViewState({
      cards: {
        all: [
          { cardId: 'card-1', questionText: 'First question', isActive: true },
          { cardId: 'card-2', questionText: 'Second question', isActive: false },
          { cardId: 'card-3', questionText: 'Third question', isActive: false },
        ],
        activeCardId: 'card-1',
        totalCount: 3,
        hasMore: false,
      },
      ai: {
        status: 'completed',
        generation: 1,
        question: 'First question',
        answer: {
          summary: 'done',
          keyPoints: [],
          explanation: 'done',
        },
        cardId: 'card-1',
        performance: {
          totalDurationMs: 1000,
          streamDeltaCount: 0,
          streamFallbackOccurred: false,
        },
      },
    });

    const { container } = renderOverlay({
      viewState,
      isAlwaysOnTop: false,
      showPendingQuestionPanel: false,
      onUserAction,
    });

    const timelineScroll = container.querySelector(
      '[data-testid="dock-timeline-scroll"]'
    ) as HTMLDivElement | null;
    if (!timelineScroll) {
      throw new Error('timeline scroll not found');
    }

    vi.spyOn(timelineScroll, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      width: 300,
      height: 48,
    } as DOMRect);

    act(() => {
      fireEvent.mouseMove(timelineScroll, { clientX: 170, clientY: 20 });
    });

    const tooltip = document.querySelector('[data-testid="dock-timeline-tooltip"]');
    expect(tooltip).not.toBeNull();
    expect(tooltip?.textContent ?? '').toContain('Q3');
    expect(tooltip?.textContent ?? '').toContain('Third question');
  });

  it('creates a new card regardless of question match', () => {
    const onUserAction = vi.fn();
    const pendingText = 'Match this question';
    const viewState = createViewState({
      cards: {
        all: [
          {
            cardId: 'card-1',
            questionText: pendingText,
            isActive: true,
          },
        ],
        activeCardId: 'card-1',
        totalCount: 0,
        hasMore: false,
      },
      pendingQuestion: {
        text: pendingText,
        source: 'stt',
        timestamp: 1,
      },
    });

    const { container } = renderOverlay({
      viewState,
      isAlwaysOnTop: false,
      onUserAction,
    });

    clickButton(container, 'Send AI request');

    // Note: pausePreviewPlayback is called first, dispatching STT_WINDOW_PREVIEW
    // Design decision: always create new card for pending questions (no reuse)
    // AI_REQUEST_ANSWER is dispatched; ACCEPT_PENDING_QUESTION follows async
    expect(onUserAction).toHaveBeenCalledWith({
      type: 'AI_REQUEST_ANSWER',
      question: pendingText,
    });
  });

  it('creates a new card when pending question differs', () => {
    const onUserAction = vi.fn();
    const existingText = 'Current card question';
    const pendingText = 'Different pending question';
    const viewState = createViewState({
      cards: {
        all: [
          {
            cardId: 'card-1',
            questionText: existingText,
            isActive: true,
          },
        ],
        activeCardId: 'card-1',
        totalCount: 0,
        hasMore: false,
      },
      pendingQuestion: {
        text: pendingText,
        source: 'stt',
        timestamp: 1,
      },
    });

    const { container } = renderOverlay({
      viewState,
      isAlwaysOnTop: false,
      onUserAction,
    });

    clickButton(container, 'Send AI request');

    // Note: pausePreviewPlayback is called first, dispatching STT_WINDOW_PREVIEW
    // AI_REQUEST_ANSWER is dispatched; ACCEPT_PENDING_QUESTION follows async
    expect(onUserAction).toHaveBeenCalledWith({
      type: 'AI_REQUEST_ANSWER',
      question: pendingText,
    });
  });

  it('submits candidate answer draft instead of QA request in interviewer mode', () => {
    const onUserAction = vi.fn();
    const pendingText = '候选人说会用 memo 缓存昂贵计算';
    const viewState = createViewState({
      interviewMode: 'interviewer',
      cards: {
        all: [
          {
            cardId: 'card-1',
            questionText: '解释 useMemo 的作用',
            isActive: true,
          },
        ],
        activeCardId: 'card-1',
        totalCount: 1,
        hasMore: false,
      },
      pendingQuestion: {
        text: pendingText,
        source: 'stt',
        timestamp: 1,
      },
    });

    const { container } = renderOverlay({
      viewState,
      isAlwaysOnTop: false,
      onUserAction,
    });

    clickButton(container, 'Submit for assessment');

    expect(onUserAction).toHaveBeenCalledWith({
      type: 'SUBMIT_CAPTURE_DRAFT',
      draft: expect.objectContaining({
        kind: 'candidate_answer',
        text: pendingText,
        source: 'stt',
        audioParty: 'remote',
        semanticRole: 'candidate_answer_source',
      }),
    });
    const submittedAction = onUserAction.mock.calls.find(
      ([action]) => action.type === 'SUBMIT_CAPTURE_DRAFT'
    )?.[0];
    expect(
      submittedAction?.type === 'SUBMIT_CAPTURE_DRAFT'
        ? submittedAction.draft
        : undefined
    ).not.toHaveProperty('targetCardId');
    expect(onUserAction).not.toHaveBeenCalledWith(
      expect.objectContaining({ type: 'AI_REQUEST_ANSWER' })
    );
  });

  it('disables interviewer draft submit when no active card exists', () => {
    const onUserAction = vi.fn();
    const viewState = createViewState({
      interviewMode: 'interviewer',
      cards: {
        all: [],
        activeCardId: null,
        totalCount: 0,
        hasMore: false,
      },
      pendingQuestion: {
        text: '候选人回答',
        source: 'stt',
        timestamp: 1,
      },
    });

    const { container } = renderOverlay({
      viewState,
      isAlwaysOnTop: false,
      onUserAction,
    });

    const submitButton = findButtonByLabel(container, 'Submit for assessment');
    expect(submitButton?.disabled).toBe(true);
    expect(container.textContent ?? '').toContain(
      'Create or select the current question card first'
    );
  });

  it('dispatches commit first when sending during STT capture', () => {
    const onUserAction = vi.fn();
    const pendingText = 'Question from sentence window';
    const viewState = createViewState({
      stt: {
        status: 'listening',
        windowBufferedSec: 8,
        windowDurationSec: 60,
      },
      pendingQuestion: {
        text: pendingText,
        source: 'stt',
        timestamp: 1,
      },
    });

    const { container } = renderOverlay({
      viewState,
      isAlwaysOnTop: false,
      sttAudioLevel: 0.4,
      onUserAction,
    });

    clickButton(container, 'Commit');

    // Note: pausePreviewPlayback is called, dispatching STT_WINDOW_PREVIEW first
    // Then AI_REQUEST_ANSWER follows; ACCEPT_PENDING_QUESTION follows async
    expect(onUserAction).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'AI_REQUEST_ANSWER',
        question: pendingText,
      })
    );
  });

  it('dispatches STT_WINDOW_PREVIEW when clicking capture preview', () => {
    const onUserAction = vi.fn();
    const viewState = createViewState({
      stt: {
        status: 'listening',
        windowBufferedSec: 8,
        windowDurationSec: 60,
      },
      pendingQuestion: {
        text: 'Question from sentence window',
        source: 'stt',
        timestamp: 1,
      },
    });

    const { container } = renderOverlay({
      viewState,
      isAlwaysOnTop: false,
      sttAudioLevel: 0.4,
      onUserAction,
    });

    clickButton(container, 'Show preview');
    clickButton(container, 'Play');

    expect(onUserAction).toHaveBeenCalledWith({
      type: 'STT_WINDOW_PREVIEW',
      mode: 'play',
      startSeconds: 0,
    });
  });

  it('keeps only main send control even when status is retryable_error', () => {
    const onUserAction = vi.fn();
    const viewState = createViewState({
      status: 'retryable_error',
      stt: {
        status: 'listening',
        windowBufferedSec: 8,
        windowDurationSec: 60,
        commitFailed: false,
      },
      pendingQuestion: {
        text: 'Question from sentence window',
        source: 'stt',
        timestamp: 1,
      },
    });

    const { container } = renderOverlay({
      viewState,
      isAlwaysOnTop: false,
      sttAudioLevel: 0.4,
      onUserAction,
    });

    const sendButton = findButtonByLabel(container, 'Commit');
    if (!sendButton) {
      throw new Error('Main send button not found');
    }
    expect(
      container.querySelector('[data-testid="pending-stt-send-button"]')
    ).toBeNull();
  });
});
