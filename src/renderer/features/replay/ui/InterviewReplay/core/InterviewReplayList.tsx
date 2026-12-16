import { createI18nTextProxy } from 'i18n/proxyText';
import { AlertTriangle, RefreshCw, Settings } from 'lucide-react';
// InterviewReplayList renders the session list sidebar.
import { type ReactNode, useCallback, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';

import type { InterviewMode } from 'renderer/application/domain/interviewMode/interviewModeTypes';
import { getInterviewSessionKind } from 'renderer/application/domain/interviewMode/interviewSessionKind';
import type { ReplayLoadStatus } from 'renderer/application/types/InterviewReplayTypes';
import { LoadingIndicator } from 'renderer/shared/ui/LoadingIndicator';
import { UI_SURFACE } from 'renderer/shared/ui/shared/ui/surfaceStyles';
import type { InterviewSession } from 'shared/interview-replay/types';
import { InterviewReplayListFilters } from '../list/InterviewReplayListFilters';
import { InterviewReplayListHeader } from '../list/InterviewReplayListHeader';
import { InterviewReplayListItem } from '../list/InterviewReplayListItem';

export interface InterviewReplayListProps {
  sessions: InterviewSession[];
  selectedSessionId: string | null;
  query: string;
  onQueryChange: (value: string) => void;
  isCollapsed: boolean;
  onCollapse: () => void;
  onExpand: () => void;
  onCreateSession: () => void;
  navItems: { id: string; label: string }[];
  /** 中文：上层提供账户等全局入口；列表不读取或管理账户业务状态。 */
  footer?: ReactNode;
  updateBadge?: {
    label: string;
    ariaLabel: string;
    onClick: () => void;
    disabled?: boolean;
    status?: string;
  };
  onNavSelect: (id: string) => void;
  onSelectSession: (sessionId: string) => void;
  isBulkMode: boolean;
  selectedSessionIds: string[];
  pendingDeleteIds: string[];
  openMenuSessionId: string | null;
  onToggleBulkMode: () => void;
  onToggleSessionSelection: (sessionId: string) => void;
  onSelectAllSessions: () => void;
  onClearSelection: () => void;
  onOpenMenu: (sessionId: string) => void;
  onCloseMenu: () => void;
  onRequestDelete: (sessionIds: string[]) => void;
  onConfirmDelete: () => void;
  onCancelDelete: () => void;
  onLoadMoreSessions: () => void;
  /** 中文：从正式回放服务重新读取首屏会话列表。 */
  onRetryLoadSessions: () => void;
  sessionsHasMore: boolean;
  sessionsStatus: ReplayLoadStatus;
  /** 当前面试模式；用于在搜索框右侧展示模式切换。 */
  interviewMode?: InterviewMode;
  /** STT 运行中禁止切换面试模式。 */
  interviewModeLocked?: boolean;
  /** 切换面试模式；由 replay state 负责清理草稿等业务状态。 */
  onInterviewModeChange?: (mode: InterviewMode) => void;
}

const INTERVIEW_REPLAY_LIST_TEXT_FALLBACK = {
  heading: 'Interviews',
  liveGroup: 'Live interviews',
  mockGroup: 'Mock interviews',
  collapse: 'Collapse interviews',
  expand: 'Expand interviews',
  create: 'New interview',
  searchLabel: 'Search interviews',
  searchPlaceholder: 'Search sessions',
  empty: 'No interviews yet.',
  loadErrorTitle: 'Unable to load interviews',
  loadErrorDescription: 'The session list could not be read. Try again.',
  refreshError: 'Could not refresh the session list. Showing loaded sessions.',
  retry: 'Retry',
  bulk: {
    toggle: 'Toggle selection mode',
    selectAll: 'Select all sessions',
    clear: 'Clear selection',
    delete: 'Delete selected sessions',
    cancel: 'Cancel delete',
  },
  menu: {
    delete: 'Delete session',
  },
  confirm: {
    single: 'Delete this session?',
    multiplePrefix: 'Delete ',
    multipleSuffix: ' sessions?',
    approve: 'Confirm delete',
  },
  mode: {
    label: 'Interview mode',
    interviewee: 'Interviewee',
    interviewer: 'Interviewer',
    intervieweeAria: 'Interviewee mode',
    interviewerAria: 'Interviewer mode',
    lockedHint: 'Stop speech recognition to switch mode',
  },
} as const;

const TEXT = createI18nTextProxy(
  'interview',
  'replayList',
  INTERVIEW_REPLAY_LIST_TEXT_FALLBACK
);

export const InterviewReplayList = ({
  sessions,
  selectedSessionId,
  query,
  onQueryChange,
  isCollapsed,
  onCollapse,
  onExpand,
  onCreateSession,
  navItems,
  footer,
  updateBadge,
  onNavSelect,
  onSelectSession,
  isBulkMode,
  selectedSessionIds,
  pendingDeleteIds,
  openMenuSessionId,
  onToggleBulkMode,
  onToggleSessionSelection,
  onSelectAllSessions,
  onClearSelection,
  onOpenMenu,
  onCloseMenu,
  onRequestDelete,
  onConfirmDelete,
  onCancelDelete,
  onLoadMoreSessions,
  onRetryLoadSessions,
  sessionsHasMore,
  sessionsStatus,
  interviewMode,
  interviewModeLocked,
  onInterviewModeChange,
}: InterviewReplayListProps) => {
  const { t } = useTranslation('interview');
  const selectedCount = selectedSessionIds.length;
  const isPendingDelete = pendingDeleteIds.length > 0;
  const isBulkConfirm = isBulkMode && isPendingDelete;

  const scrollRef = useRef<HTMLDivElement>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const lastLoadMoreTimeRef = useRef(0);
  const LOAD_MORE_COOLDOWN_MS = 1500;

  // IntersectionObserver trigger (primary)
  useEffect(() => {
    const sentinel = sentinelRef.current;
    const root = scrollRef.current;
    if (!sessionsHasMore || !sentinel || !root) return;

    const observer = new IntersectionObserver(
      entries => {
        const entry = entries[0];
        if (
          entry?.isIntersecting &&
          Date.now() - lastLoadMoreTimeRef.current > LOAD_MORE_COOLDOWN_MS
        ) {
          lastLoadMoreTimeRef.current = Date.now();
          onLoadMoreSessions();
        }
      },
      { root, threshold: 0.1 }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [sessionsHasMore, onLoadMoreSessions]);

  // onScroll fallback trigger
  const handleLoadMoreScroll = useCallback(() => {
    const el = scrollRef.current;
    if (!el || sessions.length === 0) return;
    const distanceToBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    if (
      distanceToBottom < 40 &&
      Date.now() - lastLoadMoreTimeRef.current > LOAD_MORE_COOLDOWN_MS
    ) {
      lastLoadMoreTimeRef.current = Date.now();
      onLoadMoreSessions();
    }
  }, [onLoadMoreSessions, sessions.length]);
  const pendingLabel =
    pendingDeleteIds.length <= 1
      ? TEXT.confirm.single
      : `${TEXT.confirm.multiplePrefix}${pendingDeleteIds.length}${TEXT.confirm.multipleSuffix}`;
  const retryButton = (
    <button
      type="button"
      data-testid="session-load-retry"
      onClick={onRetryLoadSessions}
      className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[var(--ui-action)] px-3 text-xs font-medium text-[color:var(--ui-action-foreground)] transition hover:brightness-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ui-focus-ring)]"
    >
      <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
      {TEXT.retry}
    </button>
  );
  return (
    <aside
      className={[
        '@container flex h-full w-full flex-col gap-3 rounded-2xl px-2 pt-2',
        footer ? 'overflow-visible' : 'overflow-hidden',
        UI_SURFACE.surface1,
        UI_SURFACE.ring,
        UI_SURFACE.shadow,
      ].join(' ')}
      data-testid="replay-list"
      data-collapsed={isCollapsed ? 'true' : 'false'}
    >
      <div>
        <InterviewReplayListHeader
          isCollapsed={isCollapsed}
          isBulkMode={isBulkMode}
          expandLabel={TEXT.expand}
          collapseLabel={TEXT.collapse}
          createLabel={TEXT.create}
          bulkToggleLabel={TEXT.bulk.toggle}
          updateBadge={updateBadge}
          onCollapse={onCollapse}
          onExpand={onExpand}
          onCreateSession={onCreateSession}
          onToggleBulkMode={onToggleBulkMode}
        />
        {isCollapsed ? null : (
          <InterviewReplayListFilters
            query={query}
            searchLabel={TEXT.searchLabel}
            searchPlaceholder={TEXT.searchPlaceholder}
            isBulkMode={isBulkMode}
            selectedSessionIds={selectedSessionIds}
            selectedCount={selectedCount}
            isBulkConfirm={isBulkConfirm}
            pendingLabel={pendingLabel}
            selectAllLabel={TEXT.bulk.selectAll}
            clearLabel={TEXT.bulk.clear}
            deleteLabel={TEXT.bulk.delete}
            cancelLabel={TEXT.bulk.cancel}
            confirmApproveLabel={TEXT.confirm.approve}
            interviewMode={interviewMode}
            interviewModeText={TEXT.mode}
            interviewModeLocked={interviewModeLocked}
            interviewModeLockedHint={TEXT.mode.lockedHint}
            onInterviewModeChange={onInterviewModeChange}
            onQueryChange={onQueryChange}
            onSelectAllSessions={onSelectAllSessions}
            onClearSelection={onClearSelection}
            onRequestDelete={onRequestDelete}
            onConfirmDelete={onConfirmDelete}
            onCancelDelete={onCancelDelete}
          />
        )}
      </div>

      <div
        ref={scrollRef}
        onScroll={handleLoadMoreScroll}
        className={[
          'flex-1 overflow-y-auto custom-scrollbar minimal pr-1',
          isCollapsed ? 'hidden' : 'block',
        ].join(' ')}
      >
        {sessions.length === 0 && sessionsStatus === 'loading' ? (
          <div className="flex flex-col items-center justify-center py-8">
            <LoadingIndicator
              variant="shimmer"
              size="md"
              count={3}
              shape="item"
              label={t('loading.sessions')}
              orientation="vertical"
            />
          </div>
        ) : sessions.length === 0 && sessionsStatus === 'error' ? (
          <div
            className="mt-5 flex flex-col items-start gap-2 px-3"
            data-testid="session-load-error"
            role="alert"
          >
            <div className="flex items-center gap-2">
              <AlertTriangle
                className="h-4 w-4 shrink-0 text-[color:var(--ui-status-error)]"
                aria-hidden="true"
              />
              <p className={`text-sm font-medium ${UI_SURFACE.textPrimary}`}>
                {TEXT.loadErrorTitle}
              </p>
            </div>
            <p className={`text-xs leading-5 ${UI_SURFACE.textSecondary}`}>
              {TEXT.loadErrorDescription}
            </p>
            {retryButton}
          </div>
        ) : sessions.filter(session => interviewMode !== 'interviewer' || getInterviewSessionKind(session.metadata) === 'live').length === 0 && !sessionsHasMore ? (
          <p className={`mt-4 select-text text-sm ${UI_SURFACE.textMuted}`}>
            {TEXT.empty}
          </p>
        ) : (
          <div className="flex flex-col gap-1.5">
            {sessionsStatus === 'error' && (
              <div
                className="flex flex-col items-start gap-2 rounded-md bg-[var(--ui-status-error-surface)] px-3 py-2"
                data-testid="session-load-warning"
                role="alert"
              >
                <p className={`text-xs leading-5 ${UI_SURFACE.textSecondary}`}>
                  {TEXT.refreshError}
                </p>
                {retryButton}
              </div>
            )}
            {(['live', 'mock'] as const).map(kind => {
              if (kind === 'mock' && interviewMode === 'interviewer') return null;
              const group = sessions.filter(
                session => getInterviewSessionKind(session.metadata) === kind
              );
              if (!group.length) return null;
              return (
                <section key={kind} data-session-group={kind}>
                  <h3 className="px-3 pb-1 pt-3 text-xs text-[var(--ui-text-subtle)]">
                    {kind === 'live' ? TEXT.liveGroup : TEXT.mockGroup}
                  </h3>
                  {group.map(session => {
                    const isActive = session.id === selectedSessionId;
                    const isSelected = selectedSessionIds.includes(session.id);
                    const isMenuOpen = openMenuSessionId === session.id;
                    const isSingleConfirm =
                      !isBulkMode &&
                      isMenuOpen &&
                      pendingDeleteIds.includes(session.id);
                    return (
                      <InterviewReplayListItem
                        key={session.id}
                        session={session}
                        isActive={isActive}
                        isSelected={isSelected}
                        isBulkMode={isBulkMode}
                        isMenuOpen={isMenuOpen}
                        isSingleConfirm={isSingleConfirm}
                        deleteLabel={TEXT.menu.delete}
                        confirmApproveLabel={TEXT.confirm.approve}
                        cancelLabel={TEXT.bulk.cancel}
                        onSelectSession={onSelectSession}
                        onToggleSessionSelection={onToggleSessionSelection}
                        onOpenMenu={onOpenMenu}
                        onCloseMenu={onCloseMenu}
                        onRequestDelete={onRequestDelete}
                        onConfirmDelete={onConfirmDelete}
                        onCancelDelete={onCancelDelete}
                      />
                    );
                  })}
                </section>
              );
            })}
            {sessionsHasMore && (
              <div
                ref={sentinelRef}
                data-testid="replay-list-sentinel"
                className="h-8 pointer-events-none"
              />
            )}
            {sessionsStatus === 'loadingMore' && (
              <LoadingIndicator
                variant="shimmer"
                size="md"
                count={3}
                shape="item"
                label={t('loading.more')}
                orientation="vertical"
                bare
              />
            )}
          </div>
        )}
      </div>

      {isCollapsed || navItems.length === 0 ? null : (
        <nav className="mt-auto border-t border-[var(--ui-border)] px-3 py-2">
          {navItems.map(item => (
            <button
              key={item.id}
              type="button"
              data-testid={
                item.id === 'settings' ? 'settings-entry-button' : undefined
              }
              onClick={() => onNavSelect(item.id)}
              className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-sm transition hover:bg-[var(--ui-neutral-hover)] hover:text-[color:var(--ui-text-primary)] text-[color:var(--ui-text-secondary)]"
            >
              {item.id === 'settings' && (
                <Settings className="w-4 h-4 flex-shrink-0" />
              )}
              <span>{item.label}</span>
            </button>
          ))}
        </nav>
      )}
      {!isCollapsed && footer ? (
        <div className="mt-auto px-1 pb-3" data-testid="replay-list-footer">
          {footer}
        </div>
      ) : null}
    </aside>
  );
};
