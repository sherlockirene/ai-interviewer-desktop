// Floating replay controls shown when the replay sidebar is collapsed.
import { PanelRightClose, SquarePen } from 'lucide-react';
import { UI_SURFACE } from 'renderer/shared/ui/shared/ui/surfaceStyles';

export type ReplayFloatingControlsProps = {
  /** 展开复盘列表按钮的无障碍文案。 */
  expandLabel: string;
  /** 创建面试会话按钮的无障碍文案。 */
  createLabel: string;
  /** 用户点击展开复盘列表时触发。 */
  onExpandReplayList: () => void;
  /** 用户点击创建面试会话时触发。 */
  onCreateSession: () => void;
};

export const ReplayFloatingControls = ({
  expandLabel,
  createLabel,
  onExpandReplayList,
  onCreateSession,
}: ReplayFloatingControlsProps) => {
  return (
    <div
      className={[
        'app-no-drag pointer-events-auto absolute left-6 top-6 z-40',
        'flex flex-col gap-2 rounded-xl p-2 backdrop-blur',
        UI_SURFACE.surface1,
        UI_SURFACE.ring,
        UI_SURFACE.shadow,
      ].join(' ')}
      data-testid="replay-floating-controls"
    >
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onExpandReplayList}
          aria-label={expandLabel}
          className={[
            'rounded-lg p-2 transition',
            UI_SURFACE.surface2,
            UI_SURFACE.textPrimary,
            'hover:bg-[var(--ui-neutral-hover)] active:bg-[var(--ui-surface-raised)]',
          ].join(' ')}
        >
          <PanelRightClose size={16} aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={onCreateSession}
          aria-label={createLabel}
          className={[
            'rounded-lg p-2 transition',
            UI_SURFACE.surface2,
            UI_SURFACE.textPrimary,
            'hover:bg-[var(--ui-neutral-hover)] active:bg-[var(--ui-surface-raised)]',
          ].join(' ')}
        >
          <SquarePen size={16} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
};
