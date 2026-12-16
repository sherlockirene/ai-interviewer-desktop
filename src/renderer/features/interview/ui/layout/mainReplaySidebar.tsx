// Main replay sidebar for MainScreen.
import { type ReactNode, memo } from 'react';
import { InterviewReplayList } from 'renderer/features/replay/ui/InterviewReplay/core/InterviewReplayList';

import type { MainScreenState } from '../../hooks/main/useMainScreenState';

type MainReplaySidebarProps = {
  /** 在领域会话选择开始之前复位主内容视口。 */
  onBeforeSelectSession?: () => void;
  /** 中文：共用账户入口展示，替代主侧栏独立设置按钮。 */
  accountEntry?: ReactNode;
  isReplayListCollapsed: boolean;
  replayState: MainScreenState['replayState'];
  appNavItems: { id: string; label: string }[];
  updateBadge?: {
    label: string;
    ariaLabel: string;
    onClick: () => void;
    disabled?: boolean;
    status?: string;
  };
  onCollapseReplayList: () => void;
  onNavSelect: (id: string) => void;
};

export const MainReplaySidebar = memo(function MainReplaySidebar({
  onBeforeSelectSession,
  isReplayListCollapsed,
  replayState,
  appNavItems,
  updateBadge,
  onCollapseReplayList,
  onNavSelect,
  accountEntry,
}: MainReplaySidebarProps) {
  return (
    <div
      className={[
        'app-no-drag h-full w-full transition-none',
        isReplayListCollapsed ? 'w-0' : '',
      ].join(' ')}
      data-testid="replay-sidebar"
      data-product-tour="session-list"
      data-collapsed={isReplayListCollapsed ? 'true' : 'false'}
    >
      {isReplayListCollapsed ? null : (
        <InterviewReplayList
          sessions={replayState.viewState.sessions}
          selectedSessionId={replayState.viewState.selectedSessionId}
          query={replayState.viewState.sessionQuery}
          onQueryChange={replayState.onSessionQueryChange}
          isCollapsed={isReplayListCollapsed}
          onCollapse={onCollapseReplayList}
          onExpand={onCollapseReplayList}
          onCreateSession={replayState.onReturnHome}
          navItems={
            accountEntry
              ? appNavItems.filter(item => item.id !== 'settings')
              : appNavItems
          }
          footer={accountEntry}
          updateBadge={updateBadge}
          onNavSelect={onNavSelect}
          onSelectSession={id => {
            if (id !== replayState.viewState.selectedSessionId)
              onBeforeSelectSession?.();
            replayState.onSelectSession(id);
          }}
          isBulkMode={replayState.isBulkMode}
          selectedSessionIds={replayState.selectedSessionIds}
          pendingDeleteIds={replayState.pendingDeleteIds}
          openMenuSessionId={replayState.openMenuSessionId}
          onToggleBulkMode={replayState.onToggleBulkMode}
          onToggleSessionSelection={replayState.onToggleSessionSelection}
          onSelectAllSessions={replayState.onSelectAllSessions}
          onClearSelection={replayState.onClearSelection}
          onOpenMenu={replayState.onOpenMenu}
          onCloseMenu={replayState.onCloseMenu}
          onRequestDelete={replayState.onRequestDelete}
          onConfirmDelete={replayState.onConfirmDelete}
          onCancelDelete={replayState.onCancelDelete}
          onLoadMoreSessions={replayState.onLoadMoreSessions}
          onRetryLoadSessions={replayState.onRetryLoadSessions}
          sessionsHasMore={replayState.viewState.sessionsHasMore}
          sessionsStatus={replayState.viewState.status}
          interviewMode={replayState.interviewMode}
          interviewModeLocked={replayState.isInterviewModeLocked}
          onInterviewModeChange={replayState.onSetInterviewMode}
        />
      )}
    </div>
  );
}, areMainReplaySidebarPropsEqual);

/**
 * 左侧列表只比较它真正使用的字段；主屏的其他 AI 流状态变化不能使列表重算。
 */
function areMainReplaySidebarPropsEqual(
  previous: MainReplaySidebarProps,
  next: MainReplaySidebarProps
): boolean {
  if (
    previous.onBeforeSelectSession !== next.onBeforeSelectSession ||
    previous.isReplayListCollapsed !== next.isReplayListCollapsed ||
    previous.accountEntry !== next.accountEntry ||
    previous.appNavItems !== next.appNavItems ||
    previous.updateBadge !== next.updateBadge ||
    previous.onCollapseReplayList !== next.onCollapseReplayList ||
    previous.onNavSelect !== next.onNavSelect
  ) {
    return false;
  }

  const previousReplay = previous.replayState;
  const nextReplay = next.replayState;
  const previousView = previousReplay.viewState;
  const nextView = nextReplay.viewState;

  return (
    previousView.sessions === nextView.sessions &&
    previousView.selectedSessionId === nextView.selectedSessionId &&
    previousView.sessionQuery === nextView.sessionQuery &&
    previousView.sessionsHasMore === nextView.sessionsHasMore &&
    previousView.status === nextView.status &&
    previousReplay.onSessionQueryChange === nextReplay.onSessionQueryChange &&
    previousReplay.onReturnHome === nextReplay.onReturnHome &&
    previousReplay.onSelectSession === nextReplay.onSelectSession &&
    previousReplay.isBulkMode === nextReplay.isBulkMode &&
    previousReplay.selectedSessionIds === nextReplay.selectedSessionIds &&
    previousReplay.pendingDeleteIds === nextReplay.pendingDeleteIds &&
    previousReplay.openMenuSessionId === nextReplay.openMenuSessionId &&
    previousReplay.onToggleBulkMode === nextReplay.onToggleBulkMode &&
    previousReplay.onToggleSessionSelection ===
      nextReplay.onToggleSessionSelection &&
    previousReplay.onSelectAllSessions === nextReplay.onSelectAllSessions &&
    previousReplay.onClearSelection === nextReplay.onClearSelection &&
    previousReplay.onOpenMenu === nextReplay.onOpenMenu &&
    previousReplay.onCloseMenu === nextReplay.onCloseMenu &&
    previousReplay.onRequestDelete === nextReplay.onRequestDelete &&
    previousReplay.onConfirmDelete === nextReplay.onConfirmDelete &&
    previousReplay.onCancelDelete === nextReplay.onCancelDelete &&
    previousReplay.onLoadMoreSessions === nextReplay.onLoadMoreSessions &&
    previousReplay.onRetryLoadSessions === nextReplay.onRetryLoadSessions &&
    previousReplay.interviewMode === nextReplay.interviewMode &&
    previousReplay.isInterviewModeLocked === nextReplay.isInterviewModeLocked &&
    previousReplay.onSetInterviewMode === nextReplay.onSetInterviewMode
  );
}

MainReplaySidebar.displayName = 'MainReplaySidebar';
