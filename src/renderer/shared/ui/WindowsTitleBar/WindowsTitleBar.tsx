import { Copy, Minus, Square, X } from 'lucide-react';
import type { CSSProperties, MouseEvent } from 'react';
import appIcon from 'resources/public/logo.png';

export interface WindowsTitleBarText {
  minimize: string;
  maximize: string;
  restore: string;
  close: string;
}

export interface WindowsTitleBarProps {
  appName: string;
  isMaximized: boolean;
  text: WindowsTitleBarText;
  onMinimize: () => void;
  onToggleMaximize: () => void;
  onClose: () => void;
  /** 中文：面试页面工具栏的挂载位置。 */
  toolbarRef?: (node: HTMLDivElement | null) => void;
}

/** 中文：Windows 自绘标题栏；品牌和窗口操作与应用主题共用同一视觉语义。 */
export function WindowsTitleBar({
  appName,
  isMaximized,
  text,
  onMinimize,
  onToggleMaximize,
  onClose,
  toolbarRef,
}: WindowsTitleBarProps) {
  const handleDoubleClick = (event: MouseEvent<HTMLElement>) => {
    if (
      (event.target as HTMLElement).closest(
        '[data-window-control], .app-no-drag'
      )
    )
      return;
    onToggleMaximize();
  };

  const controlClassName =
    'app-no-drag inline-flex h-[34px] w-[44px] items-center justify-center rounded-md text-[var(--ui-text-secondary)] transition-colors duration-150 hover:bg-[var(--ui-neutral-hover)] hover:text-[var(--ui-text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ui-accent)] focus-visible:ring-inset active:bg-[var(--ui-neutral-active)]';

  return (
    <header
      className="app-drag relative z-50 flex h-10 shrink-0 select-none items-center bg-[var(--ui-surface-base)] px-2.5 text-[var(--ui-text-primary)]"
      data-windows-titlebar
      data-testid="windows-titlebar-drag-region"
      onDoubleClick={handleDoubleClick}
      style={{ WebkitAppRegion: 'drag' } as CSSProperties}
    >
      <div
        className="app-no-drag relative z-10 flex min-w-0 items-center gap-2 px-1.5"
        style={{ WebkitAppRegion: 'no-drag' } as CSSProperties}
      >
        <img
          alt=""
          aria-hidden="true"
          className="h-[18px] w-[18px] shrink-0 object-contain"
          data-testid="windows-titlebar-logo"
          draggable={false}
          src={appIcon}
        />
        <span className="truncate text-[length:var(--ui-font-size-11px)] font-medium tracking-[0.01em]">
          {appName}
        </span>
      </div>

      <div ref={toolbarRef} className="min-w-0 flex-1" />

      <div
        className="app-no-drag relative z-10 flex h-full shrink-0 items-center gap-0.5 pl-2"
        style={{ WebkitAppRegion: 'no-drag' } as CSSProperties}
      >
        <button
          aria-label={text.minimize}
          className={controlClassName}
          data-window-control="minimize"
          onClick={onMinimize}
          title={text.minimize}
          type="button"
        >
          <Minus aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={1.8} />
        </button>
        <button
          aria-label={isMaximized ? text.restore : text.maximize}
          className={controlClassName}
          data-window-control="maximize"
          onClick={onToggleMaximize}
          title={isMaximized ? text.restore : text.maximize}
          type="button"
        >
          {isMaximized ? (
            <Copy aria-hidden="true" className="h-3 w-3" strokeWidth={1.7} />
          ) : (
            <Square aria-hidden="true" className="h-3 w-3" strokeWidth={1.7} />
          )}
        </button>
        <button
          aria-label={text.close}
          className={`${controlClassName} hover:bg-[var(--ui-status-danger-surface)] hover:text-[var(--ui-status-danger)] active:bg-[var(--ui-status-danger-surface)]`}
          data-window-control="close"
          onClick={onClose}
          title={text.close}
          type="button"
        >
          <X aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={1.8} />
        </button>
      </div>
    </header>
  );
}
