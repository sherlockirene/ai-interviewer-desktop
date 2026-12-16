// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

const renderStats = vi.hoisted(() => ({ replayList: 0 }));

vi.mock(
  'renderer/features/replay/ui/InterviewReplay/core/InterviewReplayList',
  () => ({
    InterviewReplayList: ({ onSelectSession }: { onSelectSession: (id: string) => void }) => {
      renderStats.replayList += 1;
      return <div data-testid="replay-list-mock"><button type="button" onClick={() => onSelectSession('session-2')}>其他会话</button><button type="button" onClick={() => onSelectSession('session-1')}>当前会话</button></div>;
    },
  })
);

import { MainReplaySidebar } from '../mainReplaySidebar';

const mountedRoots: Array<ReturnType<typeof createRoot>> = [];

const createReplayState = () => {
  const noop = vi.fn();
  const viewState = {
    sessions: [],
    selectedSessionId: 'session-1',
    sessionQuery: '',
    sessionsHasMore: false,
    status: 'idle',
  };

  return {
    viewState,
    onSessionQueryChange: noop,
    onCreateSession: noop,
    onSelectSession: noop,
    isBulkMode: false,
    selectedSessionIds: [],
    pendingDeleteIds: [],
    openMenuSessionId: null,
    onToggleBulkMode: noop,
    onToggleSessionSelection: noop,
    onSelectAllSessions: noop,
    onClearSelection: noop,
    onOpenMenu: noop,
    onCloseMenu: noop,
    onRequestDelete: noop,
    onConfirmDelete: noop,
    onCancelDelete: noop,
    onLoadMoreSessions: noop,
    interviewMode: 'interviewee',
    isInterviewModeLocked: false,
    onSetInterviewMode: noop,
  } as {
    viewState: typeof viewState;
    [key: string]: unknown;
  };
};

afterEach(() => {
  for (const root of mountedRoots.splice(0)) {
    act(() => {
      root.unmount();
    });
  }
  renderStats.replayList = 0;
  document.body.innerHTML = '';
});

describe('MainReplaySidebar render isolation', () => {
  it('换会话先置顶再触发加载，重复点击当前会话不改变滚动', () => {
    const host = document.createElement('div'); document.body.append(host);
    const root = createRoot(host); mountedRoots.push(root);
    const order: string[] = [];
    const replayState = { ...createReplayState(), onSelectSession: () => order.push('select') };
    act(() => root.render(<MainReplaySidebar isReplayListCollapsed={false} appNavItems={[]} onCollapseReplayList={() => {}} onNavSelect={() => {}} replayState={replayState as never} onBeforeSelectSession={() => order.push('top')} />));
    const buttons = host.querySelectorAll('button');
    act(() => buttons[0].click());
    expect(order).toEqual(['top', 'select']);
    order.length = 0;
    act(() => buttons[1].click());
    expect(order).toEqual(['select']);
  });
  it('does not rerender the replay list when only the parent state object is recreated', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);
    const replayState = createReplayState();
    const sharedProps = {
      isReplayListCollapsed: false,
      appNavItems: [{ id: 'settings', label: '设置' }],
      onCollapseReplayList: vi.fn(),
      onNavSelect: vi.fn(),
    };

    act(() => {
      root.render(
        <MainReplaySidebar
          {...sharedProps}
          replayState={replayState as never}
        />
      );
    });

    act(() => {
      root.render(
        <MainReplaySidebar
          {...sharedProps}
          replayState={
            {
              ...replayState,
              viewState: { ...replayState.viewState },
            } as never
          }
        />
      );
    });

    expect(renderStats.replayList).toBe(1);
  });
});
