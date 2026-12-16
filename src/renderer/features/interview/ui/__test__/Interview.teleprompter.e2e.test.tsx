// @vitest-environment jsdom
// End-to-end integration tests for teleprompter functionality
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as React from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';

import { InterviewOverlay } from '../InterviewOverlay';
import type { InterviewViewState } from 'renderer/application/types/InterviewApplicationTypes';

const mountedRoots: Array<ReturnType<typeof createRoot>> = [];

// Helper to create a mock InterviewViewState
const createMockViewState = (): InterviewViewState => ({
  status: 'idle',
  stt: { status: 'idle' },
  ai: { status: 'idle' },
  pendingQuestion: {
    text: '请解释 React 的虚拟 DOM',
    source: 'stt',
    timestamp: Date.now(),
  },
  cards: {
    all: [
      {
        cardId: 'card-1',
        questionText: '请解释 React 的虚拟 DOM',
        isActive: true,
        answer: {
          summary: '虚拟 DOM 是 React 的性能优化机制。',
          keyPoints: [
            '在内存中维护虚拟节点树',
            '通过 Diff 算法比较变更',
            '批量更新真实 DOM',
          ],
          explanation:
            '虚拟 DOM 允许 React 在应用状态变化时，先在内存中计算需要更新的部分，然后批量应用到真实 DOM，减少重排重绘。',
          reasoning:
            '这是前端框架解决性能问题的经典方案。直接操作 DOM 成本高，通过抽象层可以优化渲染效率。',
        },
        answerStatus: 'done',
      },
    ],
    activeCardId: 'card-1',
    totalCount: 0,
    hasMore: false,
  },
});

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

// Mock window for settings tests
const mockLocalStorage: Record<string, string> = {};

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });

  // Mock window.App.shortcut for useShortcutActionWiring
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

  // Mock localStorage
  Object.defineProperty(window, 'localStorage', {
    value: {
      getItem: vi.fn((key: string) => mockLocalStorage[key] ?? null),
      setItem: vi.fn((key: string, value: string) => {
        mockLocalStorage[key] = value;
      }),
      removeItem: vi.fn((key: string) => {
        delete mockLocalStorage[key];
      }),
    },
    writable: true,
  });
});

afterEach(() => {
  for (const root of mountedRoots.splice(0)) {
    act(() => {
      root.unmount();
    });
  }
  document.body.innerHTML = '';
  vi.useRealTimers();
  // Clear localStorage mock
  for (const key of Object.keys(mockLocalStorage)) {
    delete mockLocalStorage[key];
  }
});

describe('Teleprompter E2E Integration', () => {
  it('renders InterviewOverlay with answer content visible', () => {
    const viewState = createMockViewState();
    const { container } = renderOverlay({
      viewState,
      isAlwaysOnTop: false,
      onUserAction: vi.fn(),
    });

    // Should show answer content
    expect(container.textContent).toContain('虚拟 DOM 是 React 的性能优化机制');
  });

  it('maintains pending question panel visibility', () => {
    const viewState = createMockViewState();
    const { container } = renderOverlay({
      viewState,
      isAlwaysOnTop: false,
      onUserAction: vi.fn(),
    });

    // Should show pending question
    expect(container.textContent).toContain('请解释 React 的虚拟 DOM');

    // Check for pending question panel testid
    const pendingPanel = container.querySelector('[data-testid="pending-question-card"]');
    expect(pendingPanel).not.toBeNull();
  });

  it('keeps StatusBar visible', () => {
    const viewState = createMockViewState();
    const { container } = renderOverlay({
      viewState,
      isAlwaysOnTop: false,
      onUserAction: vi.fn(),
    });

    // StatusBar should be visible
    expect(container.textContent).toContain('Mic idle');
    expect(container.textContent).toContain('STT idle');
  });

  it('renders answer content in standard format', () => {
    const viewState = createMockViewState();
    const { container } = renderOverlay({
      viewState,
      isAlwaysOnTop: false,
      onUserAction: vi.fn(),
    });

    // Should render answer content
    expect(container.textContent).toContain('虚拟 DOM 是 React 的性能优化机制');
    expect(container.textContent).toContain('在内存中维护虚拟节点树');
  });

  it('handles empty cards gracefully', () => {
    const viewState = createMockViewState();
    viewState.cards = { all: [], activeCardId: null, totalCount: 0, hasMore: false };

    const { container } = renderOverlay({
      viewState,
      isAlwaysOnTop: false,
      onUserAction: vi.fn(),
    });

    // Should show empty state
    expect(container.textContent).toContain('No cards yet');
  });

  it('passes correct view state to child components', () => {
    const viewState = createMockViewState();
    const { container } = renderOverlay({
      viewState,
      isAlwaysOnTop: false,
      onUserAction: vi.fn(),
    });

    // Should show question text
    expect(container.textContent).toContain('请解释 React 的虚拟 DOM');

    // Should show card timeline
    const timeline = container.querySelector('[data-testid="dock-timeline"]');
    expect(timeline).not.toBeNull();
  });

  it('renders without errors when answer fields are partial', () => {
    const viewState = createMockViewState();
    const firstCard = viewState.cards?.all[0];
    if (firstCard) {
      firstCard.answer = {
        summary: '只有摘要，没有要点',
        keyPoints: [],
        explanation: '',
      };
    }

    const { container } = renderOverlay({
      viewState,
      isAlwaysOnTop: false,
      onUserAction: vi.fn(),
    });

    // Should still render without crashing
    expect(container.textContent).toContain('只有摘要，没有要点');
  });

  it('displays summary, key points, and explanation sections', () => {
    const viewState = createMockViewState();
    const { container } = renderOverlay({
      viewState,
      isAlwaysOnTop: false,
      onUserAction: vi.fn(),
    });

    // Should show all answer sections
    expect(container.textContent).toContain('Summary');
    expect(container.textContent).toContain('Key Points');
    expect(container.textContent).toContain('Explanation');

    // Should show the actual content
    expect(container.textContent).toContain('虚拟 DOM');
    expect(container.textContent).toContain('在内存中维护虚拟节点树');
  });

  it('shows answer unavailable error when card has no answer', () => {
    const viewState = createMockViewState();
    const firstCard = viewState.cards?.all[0];
    if (firstCard) {
      firstCard.answer = undefined;
      firstCard.answerStatus = undefined;
    }

    const { container } = renderOverlay({
      viewState,
      isAlwaysOnTop: false,
      onUserAction: vi.fn(),
      showMissingAnswerError: true,
    });

    // Should show error state
    expect(container.textContent).toContain('Answer unavailable');
  });
});
