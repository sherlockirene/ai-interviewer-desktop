// InterviewReplayListHeader renders the replay list header controls.

import {
  AlertCircle,
  CheckCircle2,
  Download,
  ListChecks,
  Loader2,
  PanelLeftClose,
  PanelRightClose,
  SquarePen,
} from 'lucide-react';
import { useCallback, useState } from 'react';
import { useAppUpdateState } from 'renderer/features/interview/hooks/useAppUpdateState';
import { UI_SURFACE } from 'renderer/shared/ui/shared/ui/surfaceStyles';
import { UpdateProgressDialog } from './UpdateProgressDialog';

export interface InterviewReplayListHeaderProps {
  isCollapsed: boolean;
  isBulkMode: boolean;
  expandLabel: string;
  collapseLabel: string;
  createLabel: string;
  bulkToggleLabel: string;
  updateBadge?: {
    label: string;
    ariaLabel: string;
    onClick: () => void;
    disabled?: boolean;
    status?: string;
  };
  onCollapse: () => void;
  onExpand: () => void;
  onCreateSession: () => void;
  onToggleBulkMode: () => void;
}

type BadgeVariant = 'sky' | 'amber' | 'emerald' | 'red' | 'slate';

/** 更新状态徽章使用中央状态配对色，与用户操作主题色独立。 */
const badgeColors: Record<
  BadgeVariant,
  {
    bg: string;
    hover: string;
    active: string;
    disabled: string;
    shadow: string;
  }
> = {
  sky: {
    bg: 'bg-[var(--ui-status-info-surface)] text-[color:var(--ui-status-info)]',
    hover: 'hover:brightness-95',
    active: 'active:brightness-90',
    disabled: 'disabled:opacity-60',
    shadow: 'shadow-[var(--ui-panel-shadow)]',
  },
  amber: {
    bg: 'bg-[var(--ui-status-warning-surface)] text-[color:var(--ui-status-warning)]',
    hover: 'hover:brightness-95',
    active: 'active:brightness-90',
    disabled: 'disabled:opacity-60',
    shadow: 'shadow-[var(--ui-panel-shadow)]',
  },
  emerald: {
    bg: 'bg-[var(--ui-status-success-surface)] text-[color:var(--ui-status-success)]',
    hover: 'hover:brightness-95',
    active: 'active:brightness-90',
    disabled: 'disabled:opacity-60',
    shadow: 'shadow-[var(--ui-panel-shadow)]',
  },
  red: {
    bg: 'bg-[var(--ui-status-error-surface)] text-[color:var(--ui-status-error)]',
    hover: 'hover:brightness-95',
    active: 'active:brightness-90',
    disabled: 'disabled:opacity-60',
    shadow: 'shadow-[var(--ui-panel-shadow)]',
  },
  slate: {
    bg: 'bg-[var(--ui-status-info-surface)] text-[color:var(--ui-status-info)]',
    hover: 'hover:brightness-95',
    active: 'active:brightness-90',
    disabled: 'disabled:opacity-60',
    shadow: 'shadow-[var(--ui-panel-shadow)]',
  },
};

const resolveBadgeVariant = (status: string): BadgeVariant => {
  switch (status) {
    case 'available':
      return 'sky';
    case 'downloading':
      return 'amber';
    case 'downloaded':
      return 'emerald';
    case 'error':
      return 'red';
    default:
      return 'slate';
  }
};

const BadgeIcon = ({ status }: { status: string }) => {
  const cls = 'mr-1 h-3 w-3';
  switch (status) {
    case 'available':
      return <Download className={cls} aria-hidden="true" />;
    case 'downloading':
      return <Loader2 className={`${cls} animate-spin`} aria-hidden="true" />;
    case 'downloaded':
      return <CheckCircle2 className={cls} aria-hidden="true" />;
    case 'error':
      return <AlertCircle className={cls} aria-hidden="true" />;
    default:
      return null;
  }
};

export const InterviewReplayListHeader = ({
  isCollapsed,
  isBulkMode,
  expandLabel,
  collapseLabel,
  createLabel,
  bulkToggleLabel,
  updateBadge,
  onCollapse,
  onExpand,
  onCreateSession,
  onToggleBulkMode,
}: InterviewReplayListHeaderProps) => {
  const updateState = useAppUpdateState();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const badgeStatus = updateBadge?.status ?? updateState.status;
  const variant = resolveBadgeVariant(badgeStatus);
  const colors = badgeColors[variant];

  const handleBadgeClick = useCallback(() => {
    setIsModalOpen(true);
  }, []);

  const handleCloseModal = useCallback(() => {
    setIsModalOpen(false);
  }, []);

  const controlButtonClass = [
    'rounded-lg p-2 transition',
    UI_SURFACE.surface2,
    UI_SURFACE.textSecondary,
    'hover:bg-[var(--ui-neutral-hover)] hover:text-[color:var(--ui-text-primary)] active:bg-[var(--ui-neutral-hover)]',
  ].join(' ');

  if (isCollapsed) {
    return (
      <div className="flex w-full items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onExpand}
            aria-label={expandLabel}
            className={controlButtonClass}
          >
            <PanelRightClose size={16} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onCreateSession}
            aria-label={createLabel}
            title={createLabel}
            className={controlButtonClass}
          >
            <SquarePen size={16} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onToggleBulkMode}
            aria-label={bulkToggleLabel}
            aria-pressed={isBulkMode}
            title={bulkToggleLabel}
            className={controlButtonClass}
          >
            <ListChecks size={16} aria-hidden="true" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex w-full flex-col gap-2">
      {/* Row 1: Main controls + Update badge */}
      <div className="flex w-full items-center flex-wrap gap-2">
        <button
          type="button"
          onClick={onCollapse}
          aria-label={collapseLabel}
          className={controlButtonClass}
        >
          <PanelLeftClose size={16} aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={onCreateSession}
          aria-label={createLabel}
          title={createLabel}
          className={controlButtonClass}
        >
          <SquarePen size={16} aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={onToggleBulkMode}
          aria-label={bulkToggleLabel}
          aria-pressed={isBulkMode}
          title={bulkToggleLabel}
          className={controlButtonClass}
        >
          <ListChecks size={16} aria-hidden="true" />
        </button>
        {updateBadge ? (
          <button
            type="button"
            onClick={handleBadgeClick}
            aria-label={updateBadge.ariaLabel}
            disabled={updateBadge.disabled}
            className={[
              'flex items-center gap-1 rounded-full px-2.5 py-2 text-xs font-semibold',
              'whitespace-nowrap leading-5',
              'transition',
              colors.bg,
              colors.hover,
              colors.active,
              colors.disabled,
              'disabled:cursor-default',
              colors.shadow,
            ].join(' ')}
          >
            <BadgeIcon status={badgeStatus} />
            <span className="select-text">{updateBadge.label}</span>
          </button>
        ) : null}
      </div>

      <UpdateProgressDialog
        isOpen={isModalOpen}
        updateState={updateState}
        updateBadge={updateBadge}
        onClose={handleCloseModal}
      />
    </div>
  );
};
