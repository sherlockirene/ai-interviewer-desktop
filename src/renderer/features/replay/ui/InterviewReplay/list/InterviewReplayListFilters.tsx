// InterviewReplayListFilters renders search and bulk controls.

import {
  CheckSquare2,
  MessageCircleQuestion,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import type { InterviewMode } from 'renderer/application/domain/interviewMode/interviewModeTypes';
import { UI_SURFACE } from 'renderer/shared/ui/shared/ui/surfaceStyles';

export type InterviewModeSwitcherText = {
  /** 模式切换控件的无障碍标签。 */
  label: string;
  /** 面试者模式按钮文案。 */
  interviewee: string;
  /** 面试官模式按钮文案。 */
  interviewer: string;
  /** 面试者模式按钮无障碍文案。 */
  intervieweeAria: string;
  /** 面试官模式按钮无障碍文案。 */
  interviewerAria: string;
  /** STT 运行时模式锁定提示。 */
  lockedHint: string;
};

export interface InterviewReplayListFiltersProps {
  query: string;
  searchLabel: string;
  searchPlaceholder: string;
  isBulkMode: boolean;
  selectedSessionIds: string[];
  selectedCount: number;
  isBulkConfirm: boolean;
  pendingLabel: string;
  selectAllLabel: string;
  clearLabel: string;
  deleteLabel: string;
  cancelLabel: string;
  confirmApproveLabel: string;
  /** 当前面试模式；存在时在搜索框右侧显示模式切换。 */
  interviewMode?: InterviewMode;
  /** 模式切换文案；由上层 i18n 统一注入。 */
  interviewModeText?: InterviewModeSwitcherText;
  /** STT 运行中禁止切换面试模式。 */
  interviewModeLocked?: boolean;
  /** 模式被锁定时展示的说明。 */
  interviewModeLockedHint?: string;
  /** 用户切换面试模式时触发；切换后的业务状态由 application 层处理。 */
  onInterviewModeChange?: (mode: InterviewMode) => void;
  onQueryChange: (value: string) => void;
  onSelectAllSessions: () => void;
  onClearSelection: () => void;
  onRequestDelete: (sessionIds: string[]) => void;
  onConfirmDelete: () => void;
  onCancelDelete: () => void;
}

export const InterviewReplayListFilters = ({
  query,
  searchLabel,
  searchPlaceholder,
  isBulkMode,
  selectedSessionIds,
  selectedCount,
  isBulkConfirm,
  pendingLabel,
  selectAllLabel,
  clearLabel,
  deleteLabel,
  cancelLabel,
  confirmApproveLabel,
  interviewMode,
  interviewModeText,
  interviewModeLocked = false,
  interviewModeLockedHint,
  onInterviewModeChange,
  onQueryChange,
  onSelectAllSessions,
  onClearSelection,
  onRequestDelete,
  onConfirmDelete,
  onCancelDelete,
}: InterviewReplayListFiltersProps) => {
  const actionButtonClass = [
    'rounded-md p-2 transition',
    UI_SURFACE.surface2,
    UI_SURFACE.textSecondary,
    'hover:bg-[var(--ui-neutral-hover)] hover:text-[color:var(--ui-text-primary)]',
  ].join(' ');
  const showModeSwitcher = Boolean(
    interviewMode && interviewModeText && onInterviewModeChange
  );
  const modeButtonClass = (mode: InterviewMode) =>
    [
      'flex min-h-8 min-w-8 items-center justify-center gap-1 rounded-md',
      'px-2 text-xs transition',
      interviewMode === mode
        ? 'bg-[var(--ui-action)] text-[color:var(--ui-action-foreground)] shadow-[var(--ui-shadow-sm)] hover:bg-[var(--ui-action-hover)]'
        : 'text-[color:var(--ui-text-secondary)] hover:bg-[var(--ui-neutral-hover)] hover:text-[color:var(--ui-text-primary)]',
      'disabled:cursor-not-allowed disabled:opacity-50',
    ].join(' ');

  return (
    <>
      <label className="sr-only" htmlFor="replay-search">
        {searchLabel}
      </label>
      <div className="mt-2 flex items-center gap-2">
        <input
          id="replay-search"
          type="text"
          value={query}
          onChange={event => onQueryChange(event.target.value)}
          placeholder={searchPlaceholder}
          className={[
            'max-w-[220px] flex-1 min-w-0 rounded-xl px-3 py-2 text-sm',
            UI_SURFACE.surface2,
            UI_SURFACE.textPrimary,
            'ui-field placeholder:text-[color:var(--ui-text-secondary)]',
          ].join(' ')}
        />
        {showModeSwitcher ? (
          <fieldset
            aria-label={interviewModeText?.label}
            aria-disabled={interviewModeLocked}
            className={[
              'flex min-w-0 shrink-0 items-center rounded-lg border-0 p-0.5',
              UI_SURFACE.surface2,
              UI_SURFACE.ring,
            ].join(' ')}
            data-testid="interview-mode-switcher"
          >
            <button
              type="button"
              aria-label={interviewModeText?.intervieweeAria}
              title={
                interviewModeLocked
                  ? interviewModeLockedHint
                  : interviewModeText?.interviewee
              }
              aria-pressed={interviewMode === 'interviewee'}
              disabled={interviewModeLocked}
              className={modeButtonClass('interviewee')}
              onClick={() => onInterviewModeChange?.('interviewee')}
            >
              <MessageCircleQuestion size={14} aria-hidden="true" />
              <span className="hidden @xs:inline">
                {interviewModeText?.interviewee}
              </span>
            </button>
            <button
              type="button"
              aria-label={interviewModeText?.interviewerAria}
              title={
                interviewModeLocked
                  ? interviewModeLockedHint
                  : interviewModeText?.interviewer
              }
              aria-pressed={interviewMode === 'interviewer'}
              disabled={interviewModeLocked}
              className={modeButtonClass('interviewer')}
              onClick={() => onInterviewModeChange?.('interviewer')}
            >
              <UserCheck size={14} aria-hidden="true" />
              <span className="hidden @xs:inline">
                {interviewModeText?.interviewer}
              </span>
            </button>
          </fieldset>
        ) : null}
        {isBulkMode ? (
          <>
            <span className={`select-text text-xs ${UI_SURFACE.textMuted}`}>
              {selectedCount}
            </span>
            <button
              type="button"
              onClick={onSelectAllSessions}
              aria-label={selectAllLabel}
              title={selectAllLabel}
              className={actionButtonClass}
            >
              <CheckSquare2 size={14} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={onClearSelection}
              aria-label={clearLabel}
              title={clearLabel}
              className={actionButtonClass}
            >
              <X size={14} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onRequestDelete(selectedSessionIds)}
              aria-label={deleteLabel}
              disabled={selectedCount === 0}
              title={deleteLabel}
              className={[
                actionButtonClass,
                'disabled:cursor-not-allowed disabled:opacity-50',
              ].join(' ')}
            >
              <Trash2 size={14} aria-hidden="true" />
            </button>
          </>
        ) : null}
      </div>
      {isBulkConfirm ? (
        <div
          className={[
            'mt-2 flex items-center justify-between rounded-lg px-2 py-2',
            UI_SURFACE.surface2,
            UI_SURFACE.ring,
          ].join(' ')}
        >
          <span className={`select-text text-xs ${UI_SURFACE.textMuted}`}>
            {pendingLabel}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onConfirmDelete}
              aria-label={confirmApproveLabel}
              title={confirmApproveLabel}
              className={actionButtonClass}
            >
              <Trash2 size={14} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={onCancelDelete}
              aria-label={cancelLabel}
              title={cancelLabel}
              className={actionButtonClass}
            >
              <X size={14} aria-hidden="true" />
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
};
