// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MainReplaySidebar } from '../mainReplaySidebar';

const mountedRoots: Array<ReturnType<typeof createRoot>> = [];

afterEach(() => {
  for (const root of mountedRoots.splice(0)) {
    act(() => {
      root.unmount();
    });
  }
  document.body.innerHTML = '';
});

describe('MainReplaySidebar', () => {
  it('wires the session-load retry button to the replay state action', () => {
    const onRetryLoadSessions = vi.fn();
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    act(() => {
      root.render(
        <MainReplaySidebar
          isReplayListCollapsed={false}
          replayState={{
            viewState: {
              sessions: [],
              selectedSessionId: null,
              sessionQuery: '',
              sessionsHasMore: false,
              status: 'error',
            },
            onSessionQueryChange: () => {},
            onCreateSession: () => {},
            onSelectSession: () => {},
            onRetryLoadSessions,
            isBulkMode: false,
            selectedSessionIds: [],
            pendingDeleteIds: [],
            openMenuSessionId: null,
            onToggleBulkMode: () => {},
            onToggleSessionSelection: () => {},
            onSelectAllSessions: () => {},
            onClearSelection: () => {},
            onOpenMenu: () => {},
            onCloseMenu: () => {},
            onRequestDelete: () => {},
            onConfirmDelete: () => {},
            onCancelDelete: () => {},
          } as never}
          appNavItems={[]}
          onCollapseReplayList={() => {}}
          onNavSelect={() => {}}
        />
      );
    });

    const retryButton = container.querySelector(
      '[data-testid="session-load-retry"]'
    );
    expect(retryButton).not.toBeNull();
    act(() => {
      retryButton?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    expect(onRetryLoadSessions).toHaveBeenCalledTimes(1);
  });

  it('renders w-0 placeholder when collapsed', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    act(() => {
      root.render(
        <MainReplaySidebar
          isReplayListCollapsed={true}
          replayState={{
            viewState: {
              sessions: [],
              selectedSessionId: null,
              sessionQuery: '',
            },
            onSessionQueryChange: () => {},
            onCreateSession: () => {},
            onSelectSession: () => {},
            isBulkMode: false,
            selectedSessionIds: [],
            pendingDeleteIds: [],
            openMenuSessionId: null,
            onToggleBulkMode: () => {},
            onToggleSessionSelection: () => {},
            onSelectAllSessions: () => {},
            onClearSelection: () => {},
            onOpenMenu: () => {},
            onCloseMenu: () => {},
            onRequestDelete: () => {},
            onConfirmDelete: () => {},
            onCancelDelete: () => {},
          } as never}
          accountEntry={<button type="button">正式账户入口</button>}
          appNavItems={[{ id: 'settings', label: '独立设置入口' }]}
          onCollapseReplayList={() => {}}
          onNavSelect={() => {}}
        />
      );
    });

    const sidebar = container.querySelector(
      '[data-testid="replay-sidebar"]'
    ) as HTMLElement | null;
    expect(sidebar).not.toBeNull();
    expect(sidebar?.className).toContain('w-0');

    // Floating controls are no longer rendered inside MainReplaySidebar
    expect(
      container.querySelector('[data-testid="replay-floating-controls"]')
    ).toBeNull();
  });

  it('renders InterviewReplayList when expanded', () => {
    const onSetInterviewMode = vi.fn();
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    act(() => {
      root.render(
        <MainReplaySidebar
          isReplayListCollapsed={false}
          replayState={{
            viewState: {
              sessions: [{ id: 's1', createdAt: '2024-01-01', modelProvider: 'test', title: 'Test' }],
              selectedSessionId: null,
              sessionQuery: '',
            },
            onSessionQueryChange: () => {},
            onCreateSession: () => {},
            onSelectSession: () => {},
            isBulkMode: false,
            selectedSessionIds: [],
            pendingDeleteIds: [],
            openMenuSessionId: null,
            onToggleBulkMode: () => {},
            onToggleSessionSelection: () => {},
            onSelectAllSessions: () => {},
            onClearSelection: () => {},
            onOpenMenu: () => {},
            onCloseMenu: () => {},
            onRequestDelete: () => {},
            onConfirmDelete: () => {},
            onCancelDelete: () => {},
            interviewMode: 'interviewee',
            onSetInterviewMode,
          } as never}
          accountEntry={<button type="button">正式账户入口</button>}
          appNavItems={[{ id: 'settings', label: '独立设置入口' }]}
          onCollapseReplayList={() => {}}
          onNavSelect={() => {}}
        />
      );
    });

    expect(
      container.querySelector('[data-testid="replay-list"]')
    ).not.toBeNull();
    expect(container.textContent).toContain('正式账户入口');
    expect(container.textContent).not.toContain('独立设置入口');

    const interviewerButton = Array.from(
      container.querySelectorAll('button')
    ).find(button =>
      /Interviewer mode|面试官模式/.test(
        button.getAttribute('aria-label') ?? ''
      )
    );
    expect(interviewerButton).not.toBeUndefined();
    act(() => {
      interviewerButton?.dispatchEvent(
        new MouseEvent('click', { bubbles: true })
      );
    });
    expect(onSetInterviewMode).toHaveBeenCalledWith('interviewer');
  });
});
