// @vitest-environment jsdom
// Tests for InterviewReplayList behavior.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as React from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';

import type { UpdateState } from 'shared/update/types';

const { mockUseAppUpdateState } = vi.hoisted(() => ({
  mockUseAppUpdateState: vi.fn<() => UpdateState>(() => ({
    status: 'available' as const,
  })),
}));

vi.mock('renderer/features/interview/hooks/useAppUpdateState', () => ({
  useAppUpdateState: () => mockUseAppUpdateState(),
}));

import { InterviewReplayList } from '../core/InterviewReplayList';
import type { InterviewMode } from
  'renderer/application/domain/interviewMode/interviewModeTypes';

// Mock IntersectionObserver for jsdom
const mockObserve = vi.fn();
const mockDisconnect = vi.fn();
beforeEach(() => {
  vi.stubGlobal(
    'IntersectionObserver',
    vi.fn().mockImplementation(() => ({
      observe: mockObserve,
      disconnect: mockDisconnect,
      unobserve: vi.fn(),
    }))
  );
});

const SESSION_FIXTURES = [
  {
    id: 'session-1',
    title: 'Interview A',
    description: '',
    interviewer: 'Alex',
    startedAt: 1,
    endedAt: null,
    tags: [],
    metadata: {},
  },
  {
    id: 'session-2',
    title: 'Interview B',
    description: '',
    interviewer: '',
    startedAt: 2,
    endedAt: null,
    tags: [],
    metadata: {},
  },
];

const NAV_ITEMS = [
  { id: 'settings', label: 'Settings' },
  { id: 'about', label: 'About' },
];

const mountedRoots: ReturnType<typeof createRoot>[] = [];

const renderList = (
  props: Partial<React.ComponentProps<typeof InterviewReplayList>> = {}
) => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  mountedRoots.push(root);
  const onSelectSession = vi.fn();
  const onToggleSessionSelection = vi.fn();
  const onToggleBulkMode = vi.fn();
  const onRequestDelete = vi.fn();
  const onConfirmDelete = vi.fn();
  const onCancelDelete = vi.fn();
  const onOpenMenu = vi.fn();
  const onCloseMenu = vi.fn();
  const onInterviewModeChange = vi.fn<(mode: InterviewMode) => void>();

  act(() => {
    root.render(
      <InterviewReplayList
        sessions={SESSION_FIXTURES}
        selectedSessionId="session-1"
        query=""
        onQueryChange={() => undefined}
        isCollapsed={false}
        onCollapse={() => undefined}
        onExpand={() => undefined}
        onCreateSession={() => undefined}
        navItems={NAV_ITEMS}
        onNavSelect={() => undefined}
        isBulkMode={false}
        selectedSessionIds={[]}
        pendingDeleteIds={[]}
        openMenuSessionId={null}
        onToggleBulkMode={onToggleBulkMode}
        onToggleSessionSelection={onToggleSessionSelection}
        onSelectAllSessions={() => undefined}
        onClearSelection={() => undefined}
        onOpenMenu={onOpenMenu}
        onCloseMenu={onCloseMenu}
        onRequestDelete={onRequestDelete}
        onConfirmDelete={onConfirmDelete}
        onCancelDelete={onCancelDelete}
        onSelectSession={onSelectSession}
        onLoadMoreSessions={() => undefined}
        onRetryLoadSessions={() => undefined}
        sessionsHasMore={false}
        sessionsStatus="idle"
        interviewMode="interviewee"
        onInterviewModeChange={onInterviewModeChange}
        {...props}
      />
    );
  });

  return {
    container,
    onSelectSession,
    onToggleSessionSelection,
    onToggleBulkMode,
    onRequestDelete,
    onConfirmDelete,
    onCancelDelete,
    onOpenMenu,
    onCloseMenu,
    onInterviewModeChange,
  };
};

afterEach(() => {
  for (const root of mountedRoots.splice(0)) {
    act(() => {
      root.unmount();
    });
  }
  document.body.innerHTML = '';
});

describe('InterviewReplayList', () => {
  it('shows the empty state only after a successful empty session load', () => {
    const { container } = renderList({
      sessions: [],
      selectedSessionId: null,
      sessionsStatus: 'ready',
    });

    expect(container.textContent).toMatch(/No interviews yet\.|暂无面试记录/);
    expect(container.querySelector('[data-testid="session-load-error"]')).toBeNull();
  });

  it('renders a rounded keyboard focus treatment on the session row', () => {
    const { container } = renderList();
    const row = container.querySelector('[data-testid="session-item"]');
    const button = row?.querySelector('button');
    expect(row?.className).toContain('interview-session-row');
    expect(button?.className).toContain('focus-visible:outline-none');
  });

  it('shows a retryable error instead of the empty state when loading fails', () => {
    const { container } = renderList({
      sessions: [],
      selectedSessionId: null,
      sessionsStatus: 'error',
    });

    expect(
      container.querySelector('[data-testid="session-load-error"]')
    ).not.toBeNull();
    expect(container.textContent).not.toMatch(/No interviews yet\.|暂无面试记录/);
  });

  it('keeps already loaded sessions visible and warns when a later refresh fails', () => {
    const { container } = renderList({ sessionsStatus: 'error' });

    expect(container.querySelector('[data-testid="session-item"]')).not.toBeNull();
    expect(
      container.querySelector('[data-testid="session-load-warning"]')
    ).not.toBeNull();
  });

  it('calls the session reload action when the error retry button is clicked', async () => {
    const onRetryLoadSessions = vi.fn();
    const { container } = renderList({
      sessions: [],
      selectedSessionId: null,
      sessionsStatus: 'error',
      onRetryLoadSessions,
    });
    const retryButton = container.querySelector(
      '[data-testid="session-load-retry"]'
    );

    expect(retryButton).not.toBeNull();
    await act(async () => {
      retryButton?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    expect(onRetryLoadSessions).toHaveBeenCalledTimes(1);
  });

  it('toggles bulk mode via icon button', async () => {
    const { container, onToggleBulkMode } = renderList();
    const toggleButton = Array.from(container.querySelectorAll('button')).find(
      button =>
        /Toggle selection mode|切换选择模式/.test(
          button.getAttribute('aria-label') ?? ''
        )
    ) as HTMLButtonElement | undefined;
    if (!toggleButton) {
      throw new Error('Bulk toggle button not found');
    }

    await act(async () => {
      toggleButton.dispatchEvent(
        new MouseEvent('click', { bubbles: true })
      );
    });
    expect(onToggleBulkMode).toHaveBeenCalled();
  });

  it('renders interview mode switcher to the right of search input', async () => {
    const { container, onInterviewModeChange } = renderList();
    const search = container.querySelector(
      '#replay-search'
    ) as HTMLInputElement | null;
    const switcher = container.querySelector(
      '[data-testid="interview-mode-switcher"]'
    );
    const interviewerButton = Array.from(
      container.querySelectorAll('button')
    ).find(button =>
      /Interviewer mode|面试官模式/.test(
        button.getAttribute('aria-label') ?? ''
      )
    );

    expect(search).not.toBeNull();
    expect(switcher).not.toBeNull();
    expect(search?.parentElement).toBe(switcher?.parentElement);
    expect(interviewerButton).not.toBeUndefined();

    await act(async () => {
      interviewerButton?.dispatchEvent(
        new MouseEvent('click', { bubbles: true })
      );
    });

    expect(onInterviewModeChange).toHaveBeenCalledWith('interviewer');
  });

  it('uses the solid theme accent for the active interview mode', () => {
    const { container } = renderList({ interviewMode: 'interviewee' });
    const switcher = container.querySelector(
      '[data-testid="interview-mode-switcher"]'
    );
    const selectedButton = switcher?.querySelector(
      'button[aria-pressed="true"]'
    );
    const unselectedButton = switcher?.querySelector(
      'button[aria-pressed="false"]'
    );

    expect(selectedButton?.classList.contains('bg-[var(--ui-action)]')).toBe(
      true
    );
    expect(
      selectedButton?.classList.contains(
        'text-[color:var(--ui-action-foreground)]'
      )
    ).toBe(true);
    expect(
      selectedButton?.classList.contains('shadow-[var(--ui-shadow-sm)]')
    ).toBe(true);
    expect(unselectedButton?.classList.contains('bg-[var(--ui-action)]')).toBe(
      false
    );
  });

  it('disables both mode buttons while STT locks mode switching', async () => {
    const { container, onInterviewModeChange } = renderList({
      interviewModeLocked: true,
    });
    const modeButtons = Array.from(container.querySelectorAll('button')).filter(
      button =>
        /Interviewee mode|Interviewer mode|面试者模式|面试官模式/.test(
          button.getAttribute('aria-label') ?? ''
        )
    );

    expect(modeButtons).toHaveLength(2);
    expect(modeButtons.every(button => button.disabled)).toBe(true);
    expect(
      modeButtons.every(button =>
        /Stop speech recognition to switch mode|停止语音识别后可切换模式/.test(
          button.title
        )
      )
    ).toBe(true);

    await act(async () => {
      modeButtons[1]?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    expect(onInterviewModeChange).not.toHaveBeenCalled();
  });

  it('selects sessions differently in bulk mode', async () => {
    const { container, onSelectSession, onToggleSessionSelection } =
      renderList({ isBulkMode: true });
    const sessionButton = container.querySelector(
      '[data-session-id="session-1"] button'
    );
    if (!sessionButton) {
      throw new Error('Session button not found');
    }

    await act(async () => {
      sessionButton.dispatchEvent(
        new MouseEvent('click', { bubbles: true })
      );
    });
    expect(onToggleSessionSelection).toHaveBeenCalledWith('session-1');
    expect(onSelectSession).not.toHaveBeenCalled();
  });

  it('requests delete for a session from the hover action', async () => {
    const { container, onRequestDelete, onOpenMenu, onSelectSession } = renderList();
    const deleteButton = Array.from(container.querySelectorAll('button')).find(
      button =>
        /Delete session|删除会话/.test(
          button.getAttribute('aria-label') ?? ''
        )
    );
    if (!deleteButton) {
      throw new Error('Delete action not found');
    }
    await act(async () => {
      deleteButton.dispatchEvent(
        new MouseEvent('click', { bubbles: true })
      );
    });
    expect(onRequestDelete).toHaveBeenCalledWith(['session-1']);
    expect(onOpenMenu).toHaveBeenCalledWith('session-1');
    expect(onSelectSession).toHaveBeenCalledWith('session-1');
  });

  it('confirms or cancels single delete inline', async () => {
    const { container, onConfirmDelete, onCancelDelete, onCloseMenu } =
      renderList({
        openMenuSessionId: 'session-1',
        pendingDeleteIds: ['session-1'],
      });

    const confirmButton = Array.from(container.querySelectorAll('button')).find(
      button =>
        /Confirm delete|确认删除/.test(
          button.getAttribute('aria-label') ?? ''
        )
    );
    if (!confirmButton) {
      throw new Error('Confirm delete button not found');
    }
    await act(async () => {
      confirmButton.dispatchEvent(
        new MouseEvent('click', { bubbles: true })
      );
    });
    expect(onConfirmDelete).toHaveBeenCalled();

    const cancelButton = Array.from(container.querySelectorAll('button')).find(
      button =>
        /Cancel delete|取消删除/.test(
          button.getAttribute('aria-label') ?? ''
        )
    );
    if (!cancelButton) {
      throw new Error('Cancel delete button not found');
    }
    await act(async () => {
      cancelButton.dispatchEvent(
        new MouseEvent('click', { bubbles: true })
      );
    });
    expect(onCancelDelete).toHaveBeenCalled();
    expect(onCloseMenu).toHaveBeenCalled();
  });

  it('requests bulk delete and confirms', async () => {
    const { container, onRequestDelete, onConfirmDelete, onCancelDelete } =
      renderList({
        isBulkMode: true,
        selectedSessionIds: ['session-1', 'session-2'],
        pendingDeleteIds: ['session-1', 'session-2'],
      });
    const deleteSelected = Array.from(container.querySelectorAll('button')).find(
      button =>
        /Delete selected sessions|删除已选会话/.test(
          button.getAttribute('aria-label') ?? ''
        )
    );
    if (!deleteSelected) {
      throw new Error('Delete selected button not found');
    }
    await act(async () => {
      deleteSelected.dispatchEvent(
        new MouseEvent('click', { bubbles: true })
      );
    });
    expect(onRequestDelete).toHaveBeenCalledWith([
      'session-1',
      'session-2',
    ]);

    const confirmButton = Array.from(container.querySelectorAll('button')).find(
      button =>
        /Confirm delete|确认删除/.test(
          button.getAttribute('aria-label') ?? ''
        )
    );
    if (!confirmButton) {
      throw new Error('Confirm delete button not found');
    }
    await act(async () => {
      confirmButton.dispatchEvent(
        new MouseEvent('click', { bubbles: true })
      );
    });
    expect(onConfirmDelete).toHaveBeenCalled();

    const cancelButton = Array.from(container.querySelectorAll('button')).find(
      button =>
        /Cancel delete|取消删除/.test(
          button.getAttribute('aria-label') ?? ''
        )
    );
    if (!cancelButton) {
      throw new Error('Cancel delete button not found');
    }
    await act(async () => {
      cancelButton.dispatchEvent(
        new MouseEvent('click', { bubbles: true })
      );
    });
    expect(onCancelDelete).toHaveBeenCalled();
  });

  it('renders update capsule and triggers install action via dialog', async () => {
    const onInstallUpdate = vi.fn();
    const { container } = renderList({
      updateBadge: {
        label: 'Update',
        ariaLabel: 'Install update',
        onClick: onInstallUpdate,
        status: 'available',
      },
    });
    const badgeButton = Array.from(container.querySelectorAll('button')).find(
      button =>
        /Install update/.test(button.getAttribute('aria-label') ?? '')
    );
    if (!badgeButton) {
      throw new Error('Update badge button not found');
    }

    expect(badgeButton.textContent).toContain('Update');

    // Click the badge to open the dialog
    await act(async () => {
      badgeButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    // Badge onClick is not called — it's deferred to the dialog button
    expect(onInstallUpdate).not.toHaveBeenCalled();

    // Click the Download button inside the dialog
    const downloadButton = Array.from(document.querySelectorAll('button')).find(
      b => b.textContent?.includes('Download Update')
    ) as HTMLButtonElement;
    expect(downloadButton).not.toBeNull();

    await act(async () => {
      downloadButton.click();
    });

    expect(onInstallUpdate).toHaveBeenCalledTimes(1);
  });

  it('exposes the e2e settings entry test id in the sidebar footer', async () => {
    const onNavSelect = vi.fn();
    const { container } = renderList({ onNavSelect });

    const settingsButton = container.querySelector(
      '[data-testid="settings-entry-button"]'
    ) as HTMLButtonElement | null;
    expect(settingsButton).not.toBeNull();
    expect(settingsButton?.textContent).toContain('Settings');

    await act(async () => {
      settingsButton?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    expect(onNavSelect).toHaveBeenCalledWith('settings');
  });

  describe('sentinel positioning for scroll pagination', () => {
    it('sentinel is inside the items container (not outside) when sessions exist', () => {
      const { container } = renderList({
        sessionsHasMore: true,
        sessionsStatus: 'ready',
      });

      const sentinel = container.querySelector('[data-testid="replay-list-sentinel"]');
      expect(sentinel).not.toBeNull();

      // The items container is div.flex.flex-col.gap-1.5
      const itemsContainer = container.querySelector('.flex.flex-col.gap-1\\.5');
      expect(itemsContainer).not.toBeNull();

      // Sentinel must be inside the items container
      expect(itemsContainer?.contains(sentinel)).toBe(true);
    });

    it('sentinel appears before shimmer in DOM order when loadingMore', () => {
      const { container } = renderList({
        sessionsHasMore: true,
        sessionsStatus: 'loadingMore',
      });

      const sentinel = container.querySelector('[data-testid="replay-list-sentinel"]');
      expect(sentinel).not.toBeNull();

      const itemsContainer = container.querySelector('.flex.flex-col.gap-1\\.5');
      expect(itemsContainer).not.toBeNull();

      // Sentinel must be inside items container
      expect(itemsContainer?.contains(sentinel)).toBe(true);

      // Find shimmer items by their shimmer animation overlay
      const shimmerOverlays = itemsContainer?.querySelectorAll('[class*="animate-"]') ?? [];
      expect(shimmerOverlays.length).toBeGreaterThan(0);
      // Get the shimmer wrapper (overlay → shimmer item → shimmer wrapper)
      const shimmerWrapper = shimmerOverlays[0]?.parentElement?.parentElement;
      expect(shimmerWrapper).not.toBeNull();

      // Sentinel must come BEFORE shimmer in DOM order
      const children = Array.from(itemsContainer?.children ?? []);
      const sentinelIdx = children.indexOf(sentinel as Element);
      const shimmerIdx = children.indexOf(shimmerWrapper as Element);
      expect(sentinelIdx).toBeLessThan(shimmerIdx);
    });

    it('sentinel is NOT rendered when sessionsHasMore is false', () => {
      const { container } = renderList({
        sessionsHasMore: false,
        sessionsStatus: 'ready',
      });

      const sentinel = container.querySelector('[data-testid="replay-list-sentinel"]');
      expect(sentinel).toBeNull();
    });
  });
});

it('按来源分组并将旧会话归入实时面试', () => {
  const { container } = renderList({ sessions: [SESSION_FIXTURES[0], { ...SESSION_FIXTURES[1], metadata: { kind: 'mock' } }] });
  expect(container.querySelector('[data-session-group="live"]')?.textContent).toContain('Interview A');
  expect(container.querySelector('[data-session-group="mock"]')?.textContent).toContain('Interview B');
});

it('面试官模式隐藏模拟会话并保留实时和旧会话', () => {
  const { container } = renderList({ interviewMode: 'interviewer', sessions: [SESSION_FIXTURES[0], { ...SESSION_FIXTURES[1], metadata: { kind: 'mock' } }] });
  expect(container.querySelector('[data-session-group="live"]')?.textContent).toContain('Interview A');
  expect(container.querySelector('[data-session-group="mock"]')).toBeNull();
});

it('两组会话均可从侧栏打开且不会创建新会话', () => {
  const onCreateSession = vi.fn();
  const { container, onSelectSession } = renderList({
    sessions: [SESSION_FIXTURES[0], { ...SESSION_FIXTURES[1], metadata: { kind: 'mock' } }],
    onCreateSession,
  });
  const live = container.querySelector<HTMLButtonElement>('[data-session-group="live"] [data-session-id="session-1"] button');
  const mock = container.querySelector<HTMLButtonElement>('[data-session-group="mock"] [data-session-id="session-2"] button');
  expect(live).not.toBeNull();
  expect(mock).not.toBeNull();
  act(() => { live?.click(); mock?.click(); });
  expect(onSelectSession.mock.calls).toEqual([['session-1'], ['session-2']]);
  expect(onCreateSession).not.toHaveBeenCalled();
});
