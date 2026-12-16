// InterviewReplayListItem renders a single session row.

import { Check, CheckSquare2, Square, Trash2, X } from 'lucide-react';

import { UI_SURFACE } from 'renderer/shared/ui/shared/ui/surfaceStyles';
import type { InterviewSession } from 'shared/interview-replay/types';

export interface InterviewReplayListItemProps {
  session: InterviewSession;
  isActive: boolean;
  isSelected: boolean;
  isBulkMode: boolean;
  isMenuOpen: boolean;
  isSingleConfirm: boolean;
  deleteLabel: string;
  confirmApproveLabel: string;
  cancelLabel: string;
  onSelectSession: (sessionId: string) => void;
  onToggleSessionSelection: (sessionId: string) => void;
  onOpenMenu: (sessionId: string) => void;
  onCloseMenu: () => void;
  onRequestDelete: (sessionIds: string[]) => void;
  onConfirmDelete: () => void;
  onCancelDelete: () => void;
}

export const InterviewReplayListItem = ({
  session,
  isActive,
  isSelected,
  isBulkMode,
  isMenuOpen,
  isSingleConfirm,
  deleteLabel,
  confirmApproveLabel,
  cancelLabel,
  onSelectSession,
  onToggleSessionSelection,
  onOpenMenu,
  onCloseMenu,
  onRequestDelete,
  onConfirmDelete,
  onCancelDelete,
}: InterviewReplayListItemProps) => {
  const actionButtonClass = [
    'rounded-md p-1.5 transition',
    UI_SURFACE.surface2,
    UI_SURFACE.textSecondary,
    'hover:bg-[var(--ui-surface-raised)] hover:text-[color:var(--ui-text-primary)]',
  ].join(' ');

  return (
    <div
      data-testid="session-item"
      data-product-tour="session-row"
      data-session-id={session.id}
      className={[
        'interview-session-row group relative min-h-[52px] overflow-hidden rounded-lg',
        'px-3 py-2.5 transition',
        isActive
          ? 'bg-[var(--ui-selected-surface)]'
          : 'bg-transparent hover:bg-[var(--ui-neutral-hover)]',
      ].join(' ')}
    >
      {isActive ? (
        <span
          aria-hidden="true"
          className={`absolute bottom-1.5 left-0 top-1.5 w-0.5 rounded-r ${UI_SURFACE.accentBar}`}
        />
      ) : null}
      <button
        type="button"
        onClick={() =>
          isBulkMode
            ? onToggleSessionSelection(session.id)
            : onSelectSession(session.id)
        }
        className={[
          'flex w-full flex-col items-start gap-1 text-left focus-visible:outline-none',
        ].join(' ')}
      >
        <div className="flex items-center gap-2">
          {isBulkMode ? (
            <span className={UI_SURFACE.textSecondary}>
              {isSelected ? (
                <CheckSquare2 size={16} aria-hidden="true" />
              ) : (
                <Square size={16} aria-hidden="true" />
              )}
            </span>
          ) : null}
          <span
            className={[
              'line-clamp-1 select-text text-sm font-medium',
              UI_SURFACE.textPrimary,
            ].join(' ')}
          >
            {session.title}
          </span>
        </div>
        <span
          className={`text-[length:var(--ui-font-size-11px)] ${UI_SURFACE.textSubtle}`}
        >
          {formatDate(session.startedAt)}
        </span>
      </button>
      {isBulkMode ? null : (
        <div
          className={[
            'absolute right-3 top-1/2 flex -translate-y-1/2 items-center gap-2',
          ].join(' ')}
        >
          {isSingleConfirm && isMenuOpen ? (
            <>
              <button
                type="button"
                onClick={event => {
                  event.stopPropagation();
                  onConfirmDelete();
                }}
                aria-label={confirmApproveLabel}
                title={confirmApproveLabel}
                className={[
                  actionButtonClass,
                  'text-[color:var(--ui-status-success)]',
                ].join(' ')}
              >
                <Check size={14} aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={event => {
                  event.stopPropagation();
                  onCancelDelete();
                  onCloseMenu();
                }}
                aria-label={cancelLabel}
                title={cancelLabel}
                className={actionButtonClass}
              >
                <X size={14} aria-hidden="true" />
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={event => {
                event.stopPropagation();
                onSelectSession(session.id);
                onOpenMenu(session.id);
                onRequestDelete([session.id]);
              }}
              aria-label={deleteLabel}
              title={deleteLabel}
              className={[
                actionButtonClass,
                'text-[color:var(--ui-status-error)]',
                'opacity-0 group-hover:opacity-100',
              ].join(' ')}
            >
              <Trash2 size={14} aria-hidden="true" />
            </button>
          )}
        </div>
      )}
    </div>
  );
};

const formatDate = (value: number) => {
  return new Date(value).toLocaleString([], {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
};
