// @vitest-environment jsdom
// Regression tests for replay overlay layout scroll constraints.
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  InterviewUserAction,
  InterviewViewState,
} from
  'renderer/application/types/InterviewApplicationTypes';
import { InterviewReplayOverlaySection } from
  '../InterviewReplayOverlaySection';

const mountedRoots: Array<ReturnType<typeof createRoot>> = [];
const shortcutWiringCalls = vi.hoisted(
  () => [] as Array<{ onAiRegenerate?: () => void }>
);

vi.mock(
  'renderer/features/settings/ui/shortcutSettings/useShortcutActionWiring',
  () => ({
    useShortcutActionWiring: (callbacks: { onAiRegenerate?: () => void }) => {
      shortcutWiringCalls.push(callbacks);
    },
  })
);

const baseViewState: InterviewViewState = {
  status: 'idle',
  stt: { status: 'idle' },
  ai: { status: 'idle' },
  pendingQuestion: {
    text: '',
    source: 'user',
    timestamp: 0,
  },
  cards: {
    all: [
      {
        cardId: 'card-1',
        questionText: 'What is caching?',
        isActive: true,
        answer: {
          summary: 'Cache data close to reads.',
          keyPoints: ['Reduce repeated computation.'],
          explanation: 'Caching avoids repeated expensive operations.',
        },
      },
    ],
    activeCardId: 'card-1',
    totalCount: 0,
    hasMore: false,
  },
};

const multiCardViewState: InterviewViewState = {
  ...baseViewState,
  cards: {
    all: [
      {
        cardId: 'card-1',
        questionText: 'What is caching?',
        isActive: false,
        answer: {
          summary: 'Cache data close to reads.',
          keyPoints: ['Reduce repeated computation.'],
          explanation: 'Caching avoids repeated expensive operations.',
        },
      },
      {
        cardId: 'card-2',
        questionText: 'How do queues help?',
        isActive: true,
        answer: {
          summary: 'Queues buffer work.',
          keyPoints: ['Smooth load spikes.'],
          explanation: 'Queues decouple producers and consumers.',
        },
      },
      {
        cardId: 'card-3',
        questionText: 'What should be monitored?',
        isActive: false,
        answer: {
          summary: 'Monitor latency and errors.',
          keyPoints: ['Watch saturation.'],
          explanation: 'Useful signals reveal bottlenecks.',
        },
      },
    ],
    activeCardId: 'card-2',
    totalCount: 3,
    hasMore: false,
  },
};

const renderSection = ({
  viewState = baseViewState,
  viewMode,
  contentScrollMode,
  adaptiveHeight = false,
  onOverlayAction = () => {},
}: {
  viewState?: InterviewViewState;
  viewMode?: 'standard' | 'teleprompter' | 'focus';
  contentScrollMode?: 'contained' | 'page';
  adaptiveHeight?: boolean;
  onOverlayAction?: (action: InterviewUserAction) => void;
} = {}) => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  mountedRoots.push(root);

  act(() => {
    root.render(
      <InterviewReplayOverlaySection
        overlayViewState={viewState}
        isAlwaysOnTop={false}
        onOverlayAction={onOverlayAction}
        viewMode={viewMode}
        contentScrollMode={contentScrollMode}
        adaptiveHeight={adaptiveHeight}
      />
    );
  });

  return { container };
};

beforeEach(() => {
  shortcutWiringCalls.splice(0);
  if (!window.App) {
    (window as unknown as Record<string, unknown>).App = {} as typeof window.App;
  }
  window.App.shortcut = {
    getConfig: () =>
      Promise.resolve({ version: 1, bindings: [], lastModified: 0 }),
    getDefaults: () =>
      Promise.resolve({ version: 1, bindings: [], lastModified: 0 }),
    updateBinding: () => Promise.resolve({ saved: true, conflicts: [] }),
    removeBinding: () =>
      Promise.resolve({
        config: { version: 1, bindings: [], lastModified: 0 },
      }),
    resetDefaults: () =>
      Promise.resolve({ version: 1, bindings: [], lastModified: 0 }),
    setContext: vi.fn(() => Promise.resolve()),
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
  shortcutWiringCalls.splice(0);
});

describe('InterviewReplayOverlaySection layout', () => {
  it('生产 QA 组合默认把问题区和答案区接到同一张视觉表面', () => {
    const { container } = renderSection();

    expect(
      container.querySelector('[data-interview-overlay-surface="qa-card"]')
    ).not.toBeNull();
    expect(
      container.querySelector('[data-card-viewport-surface="qa-card"]')
    ).not.toBeNull();
    expect(
      container.querySelector('[data-question-area-surface="qa-card"]')
    ).not.toBeNull();
    expect(
      container.querySelector('[data-answer-area-surface="qa-card"]')
    ).not.toBeNull();
  });

  it('keeps overlay section root at full viewport height for internal scrolls', () => {
    const { container } = renderSection();
    const root = container.querySelector(
      '[data-overlay-section-root]'
    ) as HTMLElement | null;
    expect(root).not.toBeNull();
    expect(root?.className).toContain('h-full');
  });

  it('allows only the standard-mode QA area to scroll without intercepting outer events', () => {
    const { container } = renderSection();
    const standardContent = container.querySelector(
      '[data-overlay-standard-content]'
    );
    expect(standardContent).not.toBeNull();
    expect(standardContent?.className).toContain('overflow-y-auto');
    expect(standardContent?.className).toContain('min-h-0');
    expect(standardContent?.className).toContain('flex-1');

    const outerWheelListener = vi.fn();
    container.addEventListener('wheel', outerWheelListener);
    const wheelEvent = new WheelEvent('wheel', {
      bubbles: true,
      cancelable: true,
      deltaY: 120,
    });
    act(() => {
      standardContent?.dispatchEvent(wheelEvent);
    });
    expect(outerWheelListener).toHaveBeenCalledOnce();
    expect(wheelEvent.defaultPrevented).toBe(false);
  });

  it('keeps page-owned QA content at natural height without nested scroll areas', () => {
    const { container } = renderSection({ contentScrollMode: 'page' });
    for (const selector of [
      '[data-overlay-section-root]',
      '[data-interview-overlay-surface]',
      '[data-card-viewport-surface]',
    ]) {
      const element = container.querySelector(selector);
      expect(element).not.toBeNull();
      expect(element?.classList.contains('h-full')).toBe(false);
    }
    const standardContent = container.querySelector(
      '[data-overlay-standard-content]'
    );
    expect(standardContent?.classList.contains('flex-1')).toBe(false);
    expect(standardContent?.classList.contains('overflow-y-auto')).toBe(false);
    const cardViewport = container.querySelector('[data-card-viewport-surface]');
    expect(cardViewport?.classList.contains('overflow-visible')).toBe(true);
    expect(
      cardViewport?.querySelector('[class*="overflow-y-auto"]')
    ).toBeNull();
  });

  it('keeps split panels min-h-0 in teleprompter mode for stable scrolling', () => {
    const { container } = renderSection();
    const teleprompterButton = container.querySelector(
      'button[title*="Teleprompter"]'
    );
    expect(teleprompterButton).not.toBeNull();

    act(() => {
      teleprompterButton?.dispatchEvent(
        new MouseEvent('click', { bubbles: true })
      );
    });

    const leftPanel = container.querySelector('[data-left-panel]');
    const rightPanel = container.querySelector('[data-right-panel]');
    expect(leftPanel).not.toBeNull();
    expect(rightPanel).not.toBeNull();
    expect(leftPanel?.className).toContain('min-h-0');
    expect(rightPanel?.className).toContain('min-h-0');
    expect(rightPanel?.className).not.toContain('ring-1');
    expect(rightPanel?.className).not.toContain('bg-[var(--ui-surface-card)]');
  });

  it('sizes teleprompter panes to content until their scroll limit', () => {
    const { container } = renderSection({
      viewMode: 'teleprompter',
      adaptiveHeight: true,
    });

    const sectionRoot = container.querySelector('[data-overlay-section-root]');
    const leftPanel = container.querySelector('[data-left-panel]');
    const splitLayout = leftPanel?.parentElement;
    const rightPanel = container.querySelector('[data-right-panel]');
    const teleprompter = container.querySelector(
      '[data-testid="teleprompter-scroll"]'
    );

    expect(sectionRoot?.classList.contains('h-full')).toBe(false);
    expect(splitLayout?.classList.contains('flex-1')).toBe(false);
    expect(leftPanel?.className).toContain(
      'max-h-[min(44rem,calc(100vh-10rem))]'
    );
    expect(rightPanel).not.toBeNull();
    expect(teleprompter?.className).toContain('h-auto');
    expect(teleprompter?.className).toContain('overflow-y-auto');
  });

  it('sizes the focus answer area to content until its scroll limit', () => {
    const { container } = renderSection({
      viewMode: 'focus',
      adaptiveHeight: true,
    });

    const sectionRoot = container.querySelector('[data-overlay-section-root]');
    const mainRow = container.querySelector(
      '[data-testid="focus-mode-main-row"]'
    );
    const teleprompter = container.querySelector(
      '[data-testid="teleprompter-scroll"]'
    );

    expect(sectionRoot?.classList.contains('h-full')).toBe(false);
    expect(mainRow?.classList.contains('flex-1')).toBe(false);
    expect(teleprompter?.className).toContain('h-auto');
    expect(teleprompter?.className).toContain(
      'max-h-[min(44rem,calc(100vh-10rem))]'
    );
    expect(teleprompter?.className).toContain('overflow-y-auto');
  });

  it('uses the shared dock timeline in focus mode', () => {
    const actions: unknown[] = [];
    const { container } = renderSection({
      viewState: multiCardViewState,
      viewMode: 'focus',
      onOverlayAction: action => actions.push(action),
    });

    expect(container.querySelector('[data-testid="dock-timeline"]')).not.toBeNull();
    expect(
      container.querySelectorAll('[data-testid^="dock-timeline-marker-"]')
    ).toHaveLength(3);
    expect(
      container.querySelectorAll('[data-testid^="focus-mode-card-dot-"]')
    ).toHaveLength(0);

    const firstMarker = container.querySelector(
      '[data-testid="dock-timeline-marker-0"]'
    ) as HTMLButtonElement | null;
    expect(firstMarker?.getAttribute('aria-label')).toBe('Select question 3');
    act(() => {
      firstMarker?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    expect(actions).toContainEqual({ type: 'SELECT_CARD', cardId: 'card-3' });
  });

  it('places a vertical bar dock on the left side of the focus text area', () => {
    const { container } = renderSection({
      viewState: multiCardViewState,
      viewMode: 'focus',
    });

    const focusMainRow = container.querySelector(
      '[data-testid="focus-mode-main-row"]'
    );
    const dockRail = container.querySelector('[data-testid="focus-mode-dock-rail"]');
    const dock = container.querySelector('[data-testid="dock-timeline"]');
    const firstShape = container.querySelector(
      '[data-testid="dock-marker-shape-0"]'
    );

    expect(focusMainRow).not.toBeNull();
    expect(dockRail).not.toBeNull();
    expect(focusMainRow?.firstElementChild).toBe(dockRail);
    expect(dock?.getAttribute('data-orientation')).toBe('vertical');
    expect(dock?.className).toContain('h-2/3');
    expect(firstShape?.getAttribute('class')).toContain('h-1');
    expect(firstShape?.getAttribute('class')).toContain('w-3');
  });

  it('places the focus mode dock position label above the vertical dock', () => {
    const { container } = renderSection({
      viewState: multiCardViewState,
      viewMode: 'focus',
    });

    const positionLabel = container.querySelector(
      '[data-testid="dock-timeline-position"]'
    );
    const labelClass = positionLabel?.getAttribute('class') ?? '';

    expect(positionLabel?.textContent).toBe('2 / 3');
    expect(labelClass).toContain('-top-5');
    expect(labelClass).toContain('left-1/2');
    expect(labelClass).not.toContain('top-1/2');
  });

  it('regenerates the active focus card from the shortcut action', () => {
    const actions: InterviewUserAction[] = [];

    renderSection({
      viewState: multiCardViewState,
      viewMode: 'focus',
      onOverlayAction: action => actions.push(action),
    });

    const regenerateHandler = shortcutWiringCalls.find(
      call => call.onAiRegenerate
    )?.onAiRegenerate;
    expect(regenerateHandler).toBeTypeOf('function');

    act(() => {
      regenerateHandler?.();
    });

    expect(actions).toContainEqual({
      type: 'AI_REQUEST_ANSWER',
      question: 'How do queues help?',
      cardId: 'card-2',
    });
  });
});
