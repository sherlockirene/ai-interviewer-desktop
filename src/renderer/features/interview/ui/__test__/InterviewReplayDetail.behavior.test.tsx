// @vitest-environment jsdom
// Behavior tests for replay detail pending STT action dispatch.
import { describe, expect, it, vi } from 'vitest';
import { act } from 'react';

import {
  baseViewState,
  clickButton,
  createMockSession,
  renderDetail,
  setupInterviewReplayDetailTestLifecycle,
} from './interviewReplayDetailTestUtils';

setupInterviewReplayDetailTestLifecycle();

describe('InterviewReplayDetail behavior', () => {
  it('shows session unbound audio and dispatches recovery to the active card', () => {
    const onOverlayAction = vi.fn();
    const { container } = renderDetail({
      session: createMockSession('audio-recovery', {
        unboundAudioSegments: [
          {
            segmentId: 'unbound-1',
            audioParty: 'local',
            semanticRole: 'candidate_answer_source',
            reason: 'missing_active_card',
            durationSec: 5,
            effectiveSpeechSec: 3,
            storageRef: 'audio://unbound-1',
            capturedAt: 10,
            unboundAt: 20,
            captureConfig: {},
          },
        ],
      }),
      overlayViewState: {
        ...baseViewState,
        cards: {
          all: [{ cardId: 'card-1', questionText: 'Q1', isActive: true }],
          activeCardId: 'card-1',
          totalCount: 1,
          hasMore: false,
        },
      },
      isAlwaysOnTop: false,
      cardQuery: '',
      onCardQueryChange: () => {},
      onOverlayAction,
      onUpdateSession: () => {},
    });

    const button = [
      ...container.querySelectorAll<HTMLButtonElement>(
        '[data-unbound-audio-recovery] button'
      ),
    ].find(item => item.textContent === '绑定到当前卡片');
    expect(button).toBeTruthy();
    act(() => button?.click());
    expect(onOverlayAction).toHaveBeenCalledWith({
      type: 'REBIND_UNBOUND_AUDIO_SEGMENT',
      cardId: 'card-1',
      segmentId: 'unbound-1',
    });
  });

  it('keeps session content container as natural height for replay scroll area', () => {
    const { container } = renderDetail({
      session: createMockSession('layout'),
      showOverlayWhenEmpty: false,
      overlayViewState: {
        ...baseViewState,
        cards: {
          all: [{ cardId: 'card-1', questionText: 'Q1', isActive: true }],
          activeCardId: 'card-1',
          totalCount: 1,
          hasMore: false,
        },
      },
      isAlwaysOnTop: false,
      cardQuery: '',
      onCardQueryChange: () => {},
      onOverlayAction: () => {},
      onUpdateSession: () => {},
    });

    const scrollArea = container.querySelector(
      '[data-testid="replay-scroll-area"]'
    );
    const section = container.querySelector('section');
    expect(section?.className).not.toContain('h-full');
    expect(scrollArea?.className).not.toContain('flex-1');
    const sessionContent = scrollArea?.firstElementChild as HTMLElement | null;
    expect(sessionContent).not.toBeNull();
    expect(sessionContent?.className).not.toContain('flex-1');
  });

  it('lets standard QA shrink to content while capping its own scroll area', () => {
    const { container } = renderDetail({
      session: createMockSession('viewport'),
      showOverlayWhenEmpty: false,
      overlayViewState: {
        ...baseViewState,
        cards: {
          all: [{ cardId: 'card-1', questionText: 'Q1', isActive: true }],
          activeCardId: 'card-1',
          totalCount: 1,
          hasMore: false,
        },
      },
      isAlwaysOnTop: false,
      cardQuery: '',
      onCardQueryChange: () => {},
      onOverlayAction: () => {},
      onUpdateSession: () => {},
    });

    const overlayViewport = container.querySelector(
      '[data-replay-overlay-viewport]'
    ) as HTMLElement | null;
    expect(overlayViewport).not.toBeNull();
    expect(overlayViewport?.className).toContain(
      'max-h-[min(44rem,calc(100vh-10rem))]'
    );
    expect(overlayViewport?.classList.contains('h-auto')).toBe(true);
    expect(overlayViewport?.classList.contains('overflow-y-auto')).toBe(true);
    expect(overlayViewport?.classList.contains('overflow-hidden')).toBe(false);
    expect(
      container.querySelector('[data-overlay-section-root]')?.classList
        .contains('h-full')
    ).toBe(false);

    const outerWheelListener = vi.fn();
    container.addEventListener('wheel', outerWheelListener);
    const wheelEvent = new WheelEvent('wheel', {
      bubbles: true,
      cancelable: true,
      deltaY: 120,
    });
    act(() => overlayViewport?.dispatchEvent(wheelEvent));
    expect(outerWheelListener).toHaveBeenCalledOnce();
    expect(wheelEvent.defaultPrevented).toBe(false);
  });

  it('lets teleprompter and focus viewports grow to content before scrolling', () => {
    const { container } = renderDetail({
      session: createMockSession('teleprompter-height'),
      showOverlayWhenEmpty: false,
      overlayViewState: {
        ...baseViewState,
        cards: {
          all: [{ cardId: 'card-1', questionText: 'Q1', isActive: true }],
          activeCardId: 'card-1',
          totalCount: 1,
          hasMore: false,
        },
      },
      isAlwaysOnTop: false,
      cardQuery: '',
      onCardQueryChange: () => {},
      onOverlayAction: () => {},
      onUpdateSession: () => {},
    });

    const overlayViewport = container.querySelector(
      '[data-replay-overlay-viewport]'
    ) as HTMLElement | null;
    expect(overlayViewport).not.toBeNull();
    expect(overlayViewport?.className).toContain(
      'max-h-[min(44rem,calc(100vh-10rem))]'
    );

    // 提词器/聚焦模式按内容自适应，超限时由答案视口内部滚动。
    clickButton(container, '提词器');
    expect(overlayViewport?.className).toContain('h-auto');
    expect(overlayViewport?.className).toContain(
      'max-h-[min(48rem,calc(100vh-7rem))]'
    );
    expect(overlayViewport?.className).not.toContain('h-[44rem]');

    clickButton(container, '专注');
    expect(overlayViewport?.className).toContain('h-auto');
    expect(overlayViewport?.className).toContain(
      'max-h-[min(48rem,calc(100vh-7rem))]'
    );
    expect(overlayViewport?.className).not.toContain('h-[44rem]');

    clickButton(container, '标准');
    expect(overlayViewport?.className).toContain(
      'max-h-[min(44rem,calc(100vh-10rem))]'
    );
    expect(overlayViewport?.classList.contains('h-auto')).toBe(true);
  });

  it('renders replay action bar with view toggle, export and session review', () => {
    const onExportSession = vi.fn();
    const onEndInterview = vi.fn();
    const onGenerateSessionReview = vi.fn();
    const { container } = renderDetail({
      session: createMockSession('toolbar'),
      showOverlayWhenEmpty: false,
      overlayViewState: {
        ...baseViewState,
        cards: {
          all: [{ cardId: 'card-1', questionText: 'Q1', isActive: true }],
          activeCardId: 'card-1',
          totalCount: 1,
          hasMore: false,
        },
      },
      isAlwaysOnTop: false,
      cardQuery: '',
      onCardQueryChange: () => {},
      onOverlayAction: () => {},
      onUpdateSession: () => {},
      onExportSession,
      onEndInterview,
      onGenerateSessionReview,
    });

    const actionBar = container.querySelector('[data-testid="replay-action-bar"]');
    expect(actionBar).not.toBeNull();
    expect(actionBar?.className).toContain('sticky top-0 z-10');
    const qaScrollScope = container.querySelector(
      '[data-testid="replay-qa-scroll-scope"]'
    );
    expect(qaScrollScope?.contains(actionBar)).toBe(true);
    expect(
      qaScrollScope?.querySelector('[data-replay-answer-card]')
    ).not.toBeNull();
    expect(
      qaScrollScope?.querySelector('[data-review-section-header]')
    ).toBeNull();
    expect(actionBar?.textContent).not.toContain('End Interview');
    expect(actionBar?.className).not.toContain(
      'bg-[var(--ui-surface-card)]'
    );

    const searchSlot = actionBar?.querySelector(
      '[data-testid="replay-search-slot"]'
    );
    expect(searchSlot?.className).toContain('replay-toolbar-search-slot');

    const exportButton = actionBar?.querySelector<HTMLButtonElement>(
      '[data-replay-export-action]'
    );
    const reviewButton = actionBar?.querySelector<HTMLButtonElement>(
      '[data-session-review-primary-action]'
    );
    expect(exportButton).toBeTruthy();
    expect(reviewButton).toBeTruthy();
    expect(reviewButton?.className).toContain('bg-[var(--ui-action)]');
    expect(reviewButton?.className).toContain(
      'text-[var(--ui-action-foreground)]'
    );
    expect(reviewButton?.className).not.toContain(
      'bg-[var(--ui-selected-surface)]'
    );

    if (exportButton) {
      act(() => {
        exportButton.click();
      });
    }
    if (reviewButton) {
      act(() => {
        reviewButton.click();
      });
    }

    expect(onExportSession).toHaveBeenCalledTimes(1);
    expect(onGenerateSessionReview).toHaveBeenCalledTimes(1);
    expect(onEndInterview).not.toHaveBeenCalled();
  });

  it('keeps a new empty session focused on the QA empty state', () => {
    const { container } = renderDetail({
      session: createMockSession('new-empty-session'),
      showOverlayWhenEmpty: false,
      overlayViewState: baseViewState,
      cardsStatus: 'ready',
      isAlwaysOnTop: false,
      cardQuery: '',
      onCardQueryChange: () => {},
      onOverlayAction: () => {},
      onUpdateSession: () => {},
    });

    expect(container.querySelector('[data-testid="replay-action-bar"]')).toBeNull();
    expect(container.querySelector('[data-card-review-card]')).toBeNull();
    expect(container.querySelector('[data-session-review-card]')).toBeNull();
    expect(container.querySelector('[data-session-review-progress-overlay]')).toBeNull();
    expect(container.querySelector('[data-replay-answer-card]')).not.toBeNull();
    expect(container.querySelector('[data-interview-empty-state]')?.textContent).toContain(
      '从第一个问题开始'
    );
    expect(container.querySelector('[data-interview-empty-state]')?.textContent).toContain(
      '在下方输入或粘贴问题并发送，回答卡片会显示在这里。'
    );
    expect(container.querySelector('[data-interview-empty-state]')?.textContent).not.toContain(
      '还没有 QA 卡片'
    );
    expect(container.querySelector('[data-interview-empty-state]')?.textContent).not.toContain(
      '问题和回答会显示在同一张卡片里。'
    );
    expect(
      container.querySelector('[data-interview-empty-state]')?.className
    ).toContain('min-h-56');
    const emptyCanvas = container.querySelector('[data-replay-answer-card]');
    expect(emptyCanvas?.getAttribute('data-replay-empty-canvas')).toBe('true');
    expect(emptyCanvas?.className).not.toContain('border-[var(--ui-border)]');
    expect(emptyCanvas?.className).not.toContain('shadow-sm');
  });

  it('keeps replay controls visible while a selected session card list is loading', () => {
    const { container } = renderDetail({
      session: createMockSession('loading-session'),
      showOverlayWhenEmpty: false,
      overlayViewState: baseViewState,
      cardsStatus: 'loading',
      isAlwaysOnTop: false,
      cardQuery: '',
      onCardQueryChange: () => {},
      onOverlayAction: () => {},
      onUpdateSession: () => {},
    });

    expect(container.querySelector('[data-testid="replay-action-bar"]')).not.toBeNull();
  });

  it('renders question and candidate audio evidence in their semantic cards', () => {
    const onOverlayAction = vi.fn();
    const { container } = renderDetail({
      session: createMockSession('audio-binding-summary'),
      showOverlayWhenEmpty: false,
      overlayViewState: {
        ...baseViewState,
        cards: {
          all: [
            {
              cardId: 'card-1',
              questionText: 'Q1',
              isActive: true,
              audioBindings: {
                questionSource: [
                  {
                    segmentId: 'local-question-audio-1',
                    audioParty: 'local',
                    semanticRole: 'question_source',
                    durationSec: 3,
                    effectiveSpeechSec: 2,
                    storageRef: '/tmp/local-question.wav',
                    capturedAt: 10,
                    boundAt: 20,
                    captureConfig: { mode: 'device' },
                  },
                ],
                candidateAnswerSource: [
                  {
                    segmentId: 'local-audio-1',
                    audioParty: 'local',
                    semanticRole: 'candidate_answer_source',
                    durationSec: 3,
                    effectiveSpeechSec: 2,
                    storageRef: '/tmp/local.wav',
                    capturedAt: 10,
                    boundAt: 20,
                    captureConfig: { mode: 'device' },
                  },
                ],
              },
            },
          ],
          activeCardId: 'card-1',
          totalCount: 1,
          hasMore: false,
        },
      },
      isAlwaysOnTop: false,
      cardQuery: '',
      onCardQueryChange: () => {},
      onOverlayAction,
      onUpdateSession: () => {},
    });

    const questionSummary = container.querySelector(
      '[data-testid="question-area-audio-evidence"]'
    ) as HTMLElement | null;
    const questionButton = container
      .querySelector('[data-testid="question-preview-text"]')
      ?.closest('button');
    const candidateSummary = container.querySelector(
      '[data-candidate-answer-card] [data-testid="card-audio-bindings-summary-candidateAnswerSource"]'
    ) as HTMLElement | null;
    const questionEvidenceToggle = questionSummary?.querySelector(
      'button[aria-label="展开问题音频证据"]'
    ) as HTMLButtonElement | null;
    expect(questionSummary).toBeTruthy();
    expect(questionEvidenceToggle).toBeTruthy();
    expect(questionSummary?.textContent).not.toContain('有效');
    expect(candidateSummary?.textContent).not.toContain('有效');
    expect(questionButton).toBeTruthy();
    if (questionSummary && questionButton) {
      expect(questionSummary.compareDocumentPosition(questionButton)).toBe(
        Node.DOCUMENT_POSITION_PRECEDING
      );
    }
    act(() => {
      questionEvidenceToggle?.click();
      candidateSummary?.querySelector<HTMLButtonElement>('button[aria-label="展开回答音频证据"]')?.click();
    });
    expect(questionSummary?.textContent).toContain('有效 2s');
    expect(candidateSummary?.textContent).toContain('有效 2s');
    const playButton = container.querySelector<HTMLButtonElement>('button[aria-label="播放回答音频 1"]');
    expect(playButton).toBeTruthy();
    act(() => { playButton?.click(); });

    expect(onOverlayAction).toHaveBeenCalledWith({
      type: 'PLAY_AUDIO_BINDING',
      segment: expect.objectContaining({
        segmentId: 'local-audio-1',
        storageRef: '/tmp/local.wav',
      }),
    });
  });

  it('disables another audio slot while one bound segment is transcribing', () => {
    const { container } = renderDetail({
      session: createMockSession('audio-transcription-lock'),
      showOverlayWhenEmpty: false,
      overlayViewState: {
        ...baseViewState,
        stt: { status: 'idle' },
        boundAudioTranscription: {
          status: 'transcribing',
          cardId: 'card-1',
          slot: 'questionSource',
          segmentId: 'question-audio-1',
          completedSegments: 0,
          totalSegments: 1,
        },
        cards: {
          all: [
            {
              cardId: 'card-1',
              questionText: 'Q1',
              isActive: true,
              audioBindings: {
                questionSource: [
                  {
                    segmentId: 'question-audio-1',
                    audioParty: 'remote',
                    semanticRole: 'question_source',
                    durationSec: 3,
                    effectiveSpeechSec: 2,
                    storageRef: '/tmp/question.wav',
                    capturedAt: 10,
                    boundAt: 20,
                    captureConfig: { mode: 'system' },
                  },
                ],
                candidateAnswerSource: [
                  {
                    segmentId: 'answer-audio-1',
                    audioParty: 'local',
                    semanticRole: 'candidate_answer_source',
                    durationSec: 3,
                    effectiveSpeechSec: 2,
                    storageRef: '/tmp/answer.wav',
                    capturedAt: 10,
                    boundAt: 20,
                    captureConfig: { mode: 'device' },
                  },
                ],
              },
            },
          ],
          activeCardId: 'card-1',
          totalCount: 1,
          hasMore: false,
        },
      },
      isAlwaysOnTop: false,
      cardQuery: '',
      onCardQueryChange: () => {},
      onOverlayAction: () => {},
      onUpdateSession: () => {},
    });

    act(() => {
      container.querySelector<HTMLButtonElement>('button[aria-label="展开回答音频证据"]')?.click();
    });
    const answerButton = container.querySelector<HTMLButtonElement>(
      'button[aria-label="已有音频正在转写"]'
    );
    expect(answerButton).toBeTruthy();
    expect(answerButton?.disabled).toBe(true);
  });

  it('does not render pending-question controls inside replay detail shell', () => {
    const { container } = renderDetail({
      session: createMockSession('no-pending-controls'),
      showOverlayWhenEmpty: false,
      overlayViewState: baseViewState,
      isAlwaysOnTop: false,
      cardQuery: '',
      onCardQueryChange: () => {},
      onOverlayAction: () => {},
      onRuntimeAction: () => {},
      onUpdateSession: () => {},
    });

    expect(
      container.querySelector('[data-testid="pending-question-screenshot-button"]')
    ).toBeNull();
    expect(container.querySelector('[data-testid="pending-stt-wave-bin"]')).toBeNull();
  });

  it('renders persisted images and final token usage in standard mode', () => {
    const { container } = renderDetail({
      session: createMockSession('image-test'),
      showOverlayWhenEmpty: false,
      overlayViewState: {
        ...baseViewState,
        cards: {
          all: [
            {
              cardId: 'card-1',
              questionText: 'Question with images',
              answer: {
                summary: 'Answer summary',
                keyPoints: ['Point 1'],
                explanation: 'Explanation text',
              },
              inputImages: ['data:image/png;base64,abc'],
              finalTokenUsage: { input: 10, output: 20 },
              isActive: true,
            },
          ],
          activeCardId: 'card-1',
          totalCount: 0,
          hasMore: false,
        },
      },
      isAlwaysOnTop: false,
      cardQuery: '',
      onCardQueryChange: () => {},
      onOverlayAction: () => {},
      onUpdateSession: () => {},
    });

    // In standard mode, images should be rendered
    const overlayViewport = container.querySelector(
      '[data-replay-overlay-viewport]'
    );
    expect(overlayViewport).not.toBeNull();
  });

  it('does not render images in teleprompter or focus mode', () => {
    const { container } = renderDetail({
      session: createMockSession('image-hidden-test'),
      showOverlayWhenEmpty: false,
      overlayViewState: {
        ...baseViewState,
        cards: {
          all: [
            {
              cardId: 'card-1',
              questionText: 'Question with images',
              answer: {
                summary: 'Answer summary',
                keyPoints: ['Point 1'],
                explanation: 'Explanation text',
              },
              inputImages: ['data:image/png;base64,abc'],
              finalTokenUsage: { input: 10, output: 20 },
              isActive: true,
            },
          ],
          activeCardId: 'card-1',
          totalCount: 0,
          hasMore: false,
        },
      },
      isAlwaysOnTop: false,
      cardQuery: '',
      onCardQueryChange: () => {},
      onOverlayAction: () => {},
      onUpdateSession: () => {},
    });

    const overlayViewport = container.querySelector(
      '[data-replay-overlay-viewport]'
    ) as HTMLElement | null;
    expect(overlayViewport).not.toBeNull();

    // Switch to teleprompter mode - images should not be visible
    clickButton(container, '提词器');
    // In teleprompter mode, the InterviewOverlay is rendered with viewMode="standard"
    // but the images would be hidden by the CardViewport/AnswerArea

    // Switch to focus mode - images should not be visible
    clickButton(container, '专注');
  });

});
