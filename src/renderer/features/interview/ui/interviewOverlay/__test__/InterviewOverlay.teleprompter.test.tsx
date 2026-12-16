// TDD Tests for InterviewOverlay teleprompter layout adaptation
import { describe, expect, it, vi } from 'vitest';
import { renderToString } from 'react-dom/server';

import { InterviewOverlay, type InterviewOverlayProps } from '../../InterviewOverlay';
import type { InterviewViewState } from 'renderer/application/types/InterviewApplicationTypes';
import {
  aiLabelMap,
  micLabelMap,
  STATUS_BAR_TEXT,
  sttLabelMap,
} from 'renderer/shared/ui/StatusBar/statusBarMessages';

const createMockViewState = (): InterviewViewState => ({
  status: 'idle',
  pendingQuestion: { text: 'What is React?', source: 'stt', timestamp: Date.now() },
  cards: {
    all: [
      {
        cardId: 'card-1',
        questionText: 'What is React?',
        isActive: true,
        answer: {
          summary: 'React is a JavaScript library.',
          keyPoints: ['Component-based', 'Virtual DOM'],
          explanation: 'React uses virtual DOM for performance.',
          reasoning: 'Common interview question.',
        },
        answerStatus: 'done',
      },
    ],
    activeCardId: 'card-1',
    totalCount: 0,
    hasMore: false,
  },
  stt: {
    status: 'idle',
    partialText: undefined,
    finalText: undefined,
  },
  ai: {
    status: 'idle',
  },
});

const defaultProps: InterviewOverlayProps = {
  viewState: createMockViewState(),
  isAlwaysOnTop: false,
  onUserAction: vi.fn(),
};

describe('InterviewOverlay with teleprompter', () => {
  it('renders standard view by default', () => {
    const html = renderToString(<InterviewOverlay {...defaultProps} />);

    // Should contain QuestionArea
    expect(html).toContain('What is React?');
    // Should contain AnswerArea with answer content
    expect(html).toContain('React is a JavaScript library');
  });

  it('renders with standard view mode prop', () => {
    const html = renderToString(<InterviewOverlay {...defaultProps} viewMode="standard" />);

    // Should render standard content
    expect(html).toContain('What is React?');
    expect(html).toContain('React is a JavaScript library');
  });

  it('passes teleprompter view mode to AnswerArea', () => {
    const html = renderToString(<InterviewOverlay {...defaultProps} viewMode="teleprompter" />);

    // Should still contain the content (AnswerArea handles the view mode)
    expect(html).toContain('What is React?');
    expect(html).toContain('React is a JavaScript library');
  });

  it('passes focus view mode to AnswerArea', () => {
    const html = renderToString(<InterviewOverlay {...defaultProps} viewMode="focus" />);

    // Should still contain the content
    expect(html).toContain('What is React?');
    expect(html).toContain('React is a JavaScript library');
  });

  it('maintains StatusBar visibility in standard view', () => {
    const html = renderToString(<InterviewOverlay {...defaultProps} />);

    expect(html).toContain(micLabelMap.idle);
    expect(html).toContain(sttLabelMap.idle);
    expect(html).toContain(aiLabelMap.idle);
    expect(html).toContain(STATUS_BAR_TEXT.hint.label);
  });

  it('maintains StatusBar visibility in teleprompter view', () => {
    const html = renderToString(<InterviewOverlay {...defaultProps} viewMode="teleprompter" />);

    expect(html).toContain(micLabelMap.idle);
    expect(html).toContain(sttLabelMap.idle);
    expect(html).toContain(aiLabelMap.idle);
    expect(html).toContain(STATUS_BAR_TEXT.hint.label);
  });

  it('keeps PendingQuestionPanel visible in all view modes', () => {
    const html = renderToString(<InterviewOverlay {...defaultProps} />);

    // PendingQuestionPanel should be visible (has data-testid)
    expect(html).toContain('pending-question-card');
    expect(html).toContain('pending-question-editor');
  });

  it('renders without PendingQuestionPanel when showPendingQuestionPanel is false', () => {
    const html = renderToString(
      <InterviewOverlay {...defaultProps} showPendingQuestionPanel={false} />
    );

    // Should not contain pending question specific attributes
    expect(html).not.toContain('data-has-session');
  });

  it('renders CardViewport with timeline in standard view', () => {
    const html = renderToString(<InterviewOverlay {...defaultProps} />);

    // Should contain timeline (data-testid is card-timeline-strip)
    expect(html).toContain('card-timeline');
  });

  it('maintains CardViewport in teleprompter view mode', () => {
    const html = renderToString(<InterviewOverlay {...defaultProps} viewMode="teleprompter" />);

    // CardViewport should still be rendered (question and answer content present)
    expect(html).toContain('What is React?');
    expect(html).toContain('React is a JavaScript library');
  });

  it('renders empty state when no cards exist', () => {
    const viewState = createMockViewState();
    viewState.cards = { all: [], activeCardId: null, totalCount: 0, hasMore: false };

    const html = renderToString(
      <InterviewOverlay {...defaultProps} viewState={viewState} />
    );

    expect(/No cards yet\.|暂无卡片/.test(html)).toBe(true);
  });

  it('replaces generic empty copy when a focused empty action is provided', () => {
    const viewState = createMockViewState();
    viewState.cards = {
      all: [],
      activeCardId: null,
      totalCount: 0,
      hasMore: false,
    };

    const html = renderToString(
      <InterviewOverlay
        {...defaultProps}
        viewState={viewState}
        emptyStateContent={<div data-focused-empty-action>首题任务</div>}
      />
    );

    expect(html).toContain('data-focused-empty-action');
    expect(/No cards yet\.|暂无卡片/.test(html)).toBe(false);
  });

  it('integrates a focused empty action without a nested surface', () => {
    const viewState = createMockViewState();
    viewState.cards = {
      all: [],
      activeCardId: null,
      totalCount: 0,
      hasMore: false,
    };

    const html = renderToString(
      <InterviewOverlay
        {...defaultProps}
        viewState={viewState}
        emptyStateContent={<div data-focused-empty-action>首题任务</div>}
      />
    );
    const emptyStateTag = html.match(
      /<div[^>]*data-interview-empty-state[^>]*>/
    )?.[0];
    const emptyStateClass = emptyStateTag?.match(/class="([^"]+)"/)?.[1];

    expect(emptyStateClass).toBeDefined();
    expect(emptyStateClass).not.toContain('rounded-xl');
    expect(emptyStateClass).not.toContain('ring-1');
    expect(emptyStateClass).not.toContain('bg-');
    expect(emptyStateClass).toContain('py-12');
  });

  it('removes the full-size overlay card behind a focused empty action', () => {
    const viewState = createMockViewState();
    viewState.cards = {
      all: [],
      activeCardId: null,
      totalCount: 0,
      hasMore: false,
    };

    const html = renderToString(
      <InterviewOverlay
        {...defaultProps}
        viewState={viewState}
        emptyStateContent={<div data-focused-empty-action>首题任务</div>}
      />
    );
    const overlayRootTag = html.match(/^<section[^>]*>/)?.[0];
    const overlayRootClass = overlayRootTag?.match(/class="([^"]+)"/)?.[1];

    expect(overlayRootClass).toBeDefined();
    expect(overlayRootClass).not.toContain('rounded-2xl');
    expect(overlayRootClass).not.toContain('ring-1');
    expect(overlayRootClass).not.toContain('bg-');
  });

  it('hides StatusBar when showStatusBar is false', () => {
    const html = renderToString(
      <InterviewOverlay {...defaultProps} showStatusBar={false} />
    );

    expect(html).not.toContain(STATUS_BAR_TEXT.hint.label);
  });

  it('renders answer error state when showMissingAnswerError is true and no answer', () => {
    const viewState = createMockViewState();
    const firstCard = viewState.cards?.all[0];
    if (firstCard) {
      firstCard.answer = undefined;
      firstCard.answerStatus = undefined;
    }

    const html = renderToString(
      <InterviewOverlay {...defaultProps} viewState={viewState} showMissingAnswerError />
    );

    expect(/Answer unavailable\.|回答不可用/.test(html)).toBe(true);
  });

  it('handles card switching with timeline', () => {
    const viewState = createMockViewState();
    viewState.cards = {
      all: [
        { cardId: 'card-1', questionText: 'Q1', isActive: true },
        { cardId: 'card-2', questionText: 'Q2', isActive: false },
      ],
      activeCardId: 'card-1',
      totalCount: 0,
      hasMore: false,
    };

    const html = renderToString(
      <InterviewOverlay {...defaultProps} viewState={viewState} />
    );

    // Should show timeline with multiple cards
    expect(html).toContain('dock-timeline-marker-0');
    expect(html).toContain('dock-timeline-marker-1');
  });

  it('maintains layout structure with all child components', () => {
    const html = renderToString(<InterviewOverlay {...defaultProps} />);

    expect(html).toContain(STATUS_BAR_TEXT.hint.label);
    expect(html).toContain('pending-question-card');
    expect(html).toContain('React is a JavaScript library');
  });
});
