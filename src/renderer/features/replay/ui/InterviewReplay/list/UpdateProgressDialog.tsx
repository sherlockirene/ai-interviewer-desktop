// UpdateProgressDialog renders the app update action dialog outside scaled UI.
import { AlertCircle, ArrowDownToLine, CheckCircle2, X } from 'lucide-react';
import { useContext } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';

import { MAIN_SCREEN_TEXT } from 'renderer/features/interview/text/mainScreenText';
import { UI_SURFACE } from 'renderer/shared/ui/shared/ui/surfaceStyles';
import { ThemePortalHostContext } from 'renderer/shared/ui/theme/themePortalHost';
import type { UpdateState } from 'shared/update/types';

/** 更新动作的展示与执行入口；主题切换不调用执行回调。 */
export interface UpdateProgressDialogBadge {
  /** 本地化按钮文字。 */
  label: string;
  /** 无障碍动作说明。 */
  ariaLabel: string;
  /** 用户主动下载、安装或重试时调用。 */
  onClick: () => void;
  /** 更新进行中禁止重复操作。 */
  disabled?: boolean;
  /** 更新状态，用于展示提示。 */
  status?: string;
}

/** 更新弹层只展示既有更新状态，不自行启动更新。 */
export interface UpdateProgressDialogProps {
  /** 是否展示弹层。 */
  isOpen: boolean;
  /** 外部提供的真实更新快照。 */
  updateState: UpdateState;
  /** 外部提供的更新操作入口。 */
  updateBadge?: UpdateProgressDialogBadge;
  /** 用户关闭、点击遮罩或按 Escape 时调用。 */
  onClose: () => void;
}

type DialogVariant = 'sky' | 'amber' | 'emerald' | 'red' | 'slate';

const applyNoDragRegion = (element: HTMLElement | null): void => {
  element?.setAttribute('style', '-webkit-app-region: no-drag;');
};

/** 仅表达更新状态；所有颜色来自中央明暗配对色，不定义本地色值。 */
const dialogColors: Record<
  DialogVariant,
  { bg: string; hover: string; active: string }
> = {
  sky: {
    bg: 'bg-[var(--ui-status-info-surface)] text-[color:var(--ui-status-info)]',
    hover: 'hover:brightness-95',
    active: 'active:brightness-90',
  },
  amber: {
    bg: 'bg-[var(--ui-status-warning-surface)] text-[color:var(--ui-status-warning)]',
    hover: 'hover:brightness-95',
    active: 'active:brightness-90',
  },
  emerald: {
    bg: 'bg-[var(--ui-status-success-surface)] text-[color:var(--ui-status-success)]',
    hover: 'hover:brightness-95',
    active: 'active:brightness-90',
  },
  red: {
    bg: 'bg-[var(--ui-status-error-surface)] text-[color:var(--ui-status-error)]',
    hover: 'hover:brightness-95',
    active: 'active:brightness-90',
  },
  slate: {
    bg: 'bg-[var(--ui-status-info-surface)] text-[color:var(--ui-status-info)]',
    hover: 'hover:brightness-95',
    active: 'active:brightness-90',
  },
};

const resolveDialogVariant = (status: string): DialogVariant => {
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

const resolveUpdateTitle = (updateState: UpdateState): string => {
  if (updateState.status === 'downloading') {
    return `${MAIN_SCREEN_TEXT.replayControls.updatingUpdate} ${updateState.percent}%`;
  }
  if (updateState.status === 'downloaded') {
    return MAIN_SCREEN_TEXT.replayControls.updateReady;
  }
  if (updateState.status === 'error') {
    return MAIN_SCREEN_TEXT.replayControls.updateError;
  }
  return MAIN_SCREEN_TEXT.replayControls.updateAvailable;
};

const resolveVersionLabel = (updateState: UpdateState): string => {
  const appVersion =
    'version' in updateState
      ? (updateState as { version?: string }).version
      : undefined;
  return appVersion
    ? MAIN_SCREEN_TEXT.replayControls.updateVersion.replace(
        '{{version}}',
        appVersion
      )
    : '';
};

export const UpdateProgressDialog = ({
  isOpen,
  updateState,
  updateBadge,
  onClose,
}: UpdateProgressDialogProps) => {
  const { t } = useTranslation('common');
  const themeHost = useContext(ThemePortalHostContext);

  if (!isOpen) {
    return null;
  }

  const portalContainer =
    themeHost === undefined
      ? typeof document === 'undefined'
        ? null
        : document.body
      : themeHost;
  if (!portalContainer) {
    return null;
  }

  const variant = resolveDialogVariant(updateState.status);
  const colors = dialogColors[variant];
  const versionLabel = resolveVersionLabel(updateState);
  const handleAction = () => {
    updateBadge?.onClick();
  };

  const dialog = (
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions
    <div
      ref={applyNoDragRegion}
      className="app-no-drag fixed inset-0 z-50 flex items-center justify-center bg-[var(--ui-overlay)] p-6"
      onClick={event => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
      onKeyDown={event => {
        if (event.key === 'Escape') {
          onClose();
        }
      }}
    >
      <dialog
        ref={applyNoDragRegion}
        open
        aria-label={t('updateProgress.dialogLabel')}
        className={[
          'app-no-drag relative m-0 w-80 rounded-xl p-6 shadow-xl',
          UI_SURFACE.surface1,
          UI_SURFACE.ring,
        ].join(' ')}
      >
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-[color:var(--ui-text-primary)]">
              {resolveUpdateTitle(updateState)}
            </h3>
            {updateState.currentVersion && versionLabel ? (
              <p className="mt-0.5 text-xs text-[color:var(--ui-text-secondary)]">
                {updateState.currentVersion} -&gt; {versionLabel}
              </p>
            ) : versionLabel ? (
              <p className="mt-0.5 text-xs text-[color:var(--ui-text-secondary)]">
                {versionLabel}
              </p>
            ) : null}
          </div>
          <button
            ref={applyNoDragRegion}
            type="button"
            onClick={onClose}
            className={[
              'app-no-drag rounded-md border p-1.5 text-[color:var(--ui-text-secondary)] transition',
              UI_SURFACE.ring,
              'border-[var(--ui-border)] bg-[var(--ui-surface-raised)] hover:bg-[var(--ui-neutral-hover)] hover:text-[color:var(--ui-text-primary)]',
            ].join(' ')}
            aria-label={t('updateProgress.close')}
          >
            <X size={14} />
          </button>
        </div>

        {updateState.status === 'available' ? (
          <button
            ref={applyNoDragRegion}
            type="button"
            onClick={handleAction}
            className={[
              'app-no-drag flex w-full items-center justify-center gap-2 rounded-lg px-4 py-2',
              'text-sm font-semibold transition',
              colors.bg,
              colors.hover,
              colors.active,
            ].join(' ')}
          >
            <ArrowDownToLine size={16} aria-hidden="true" />
            {MAIN_SCREEN_TEXT.replayControls.updateDownload}
          </button>
        ) : null}

        {updateState.status === 'downloading' ? (
          <div className="w-full">
            <div className="relative mb-2 h-2 w-full overflow-hidden rounded-full bg-[var(--ui-control-track)]">
              <div
                className={[
                  'h-full rounded-full transition-all duration-300',
                  'bg-[var(--ui-status-warning)]',
                ].join(' ')}
                style={{ width: `${updateState.percent}%` }}
              />
              {updateState.percent > 0 && updateState.percent < 100 ? (
                <div
                  className="absolute inset-0 animate-[shimmer_1.2s_ease-in-out_infinite] bg-gradient-to-r from-transparent via-[var(--ui-control-thumb)]/10 to-transparent"
                  style={{ width: '200%' }}
                />
              ) : null}
            </div>
            <p className="text-xs text-[color:var(--ui-text-secondary)]">
              {updateState.transferredBytes && updateState.totalBytes
                ? `${(updateState.transferredBytes / 1024 / 1024).toFixed(1)} MB / ${(updateState.totalBytes / 1024 / 1024).toFixed(1)} MB`
                : ''}
            </p>
          </div>
        ) : null}

        {updateState.status === 'downloaded' ? (
          <>
            <p className="mb-3 text-xs leading-relaxed text-[color:var(--ui-text-secondary)]">
              {MAIN_SCREEN_TEXT.replayControls.updateInstallHint}
            </p>
            <button
              ref={applyNoDragRegion}
              type="button"
              onClick={handleAction}
              className={[
                'app-no-drag flex w-full items-center justify-center gap-2 rounded-lg px-4 py-2',
                'text-sm font-semibold transition',
                colors.bg,
                colors.hover,
                colors.active,
              ].join(' ')}
            >
              <CheckCircle2 size={16} aria-hidden="true" />
              {MAIN_SCREEN_TEXT.replayControls.installUpdate}
            </button>
          </>
        ) : null}

        {updateState.status === 'error' ? (
          <button
            ref={applyNoDragRegion}
            type="button"
            onClick={handleAction}
            className={[
              'app-no-drag flex w-full items-center justify-center gap-2 rounded-lg px-4 py-2',
              'text-sm font-semibold transition',
              colors.bg,
              colors.hover,
              colors.active,
            ].join(' ')}
          >
            <AlertCircle size={16} aria-hidden="true" />
            {MAIN_SCREEN_TEXT.replayControls.updateRetry}
          </button>
        ) : null}
      </dialog>
    </div>
  );

  return createPortal(dialog, portalContainer);
};
