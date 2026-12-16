// 中文：正式设置页的分类侧栏与独立滚动内容区域。
import { useEffect, useRef, useState } from 'react';
import type {
  CSSProperties,
  KeyboardEvent,
  PointerEvent,
  ReactNode,
} from 'react';
import {
  SETTINGS_NAVIGATION_WIDTH,
  clampSettingsNavigationWidth,
  readSettingsNavigationWidth,
  writeSettingsNavigationWidth,
} from './settingsNavigationWidth';
import { SETTINGS_PAGE_TEXT } from './text/settingsPageText';
import './SettingsPageShell.css';

/** 中文：仅接收展示内容；账户面板由上层按当前分类传入。 */
interface SettingsPageShellProps {
  isEmbedded: boolean;
  /** 中文：公共窗口工具栏已提供标题，避免出现重复按钮。 */
  hideHeader?: boolean;
  /** 中文：只在语音/记忆分类启用已确认的紧凑行，不影响其他分类。 */
  compactRows?: boolean;
  header: ReactNode;
  authPanel?: ReactNode;
  sectionNav?: ReactNode;
  children: ReactNode;
}

export const SettingsPageShell = ({
  isEmbedded,
  hideHeader = false,
  compactRows = false,
  header,
  authPanel,
  sectionNav,
  children,
}: SettingsPageShellProps) => {
  const isWindowsWindow =
    typeof window !== 'undefined' && window.App?.runtime?.platform === 'win32';
  const [navigationWidth, setNavigationWidth] = useState(
    readSettingsNavigationWidth
  );
  const [isResizing, setIsResizing] = useState(false);
  const pointerStart = useRef<{
    /** 中文：拖拽开始时的屏幕横坐标。 */
    x: number;
    /** 中文：拖拽开始时的侧栏宽度。 */
    width: number;
    /** 中文：当前拖拽的指针编号，防止其他指针干扰。 */
    pointerId: number;
  } | null>(null);

  useEffect(() => {
    writeSettingsNavigationWidth(navigationWidth);
  }, [navigationWidth]);

  /** 中文：记录指针起点并捕获指针，保证拖动越过分隔条仍能连续调整。 */
  const handleResizePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    event.preventDefault();
    pointerStart.current = {
      x: event.clientX,
      width: navigationWidth,
      pointerId: event.pointerId,
    };
    if (typeof event.currentTarget.setPointerCapture === 'function') {
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    setIsResizing(true);
  };

  /** 中文：依据指针位移更新宽度，并在每次更新时执行范围钳制。 */
  const handleResizePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const start = pointerStart.current;
    if (!start || start.pointerId !== event.pointerId) return;
    setNavigationWidth(
      clampSettingsNavigationWidth(start.width + event.clientX - start.x)
    );
  };

  const finishResize = () => {
    pointerStart.current = null;
    setIsResizing(false);
  };

  const handleResizeKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.shiftKey
      ? SETTINGS_NAVIGATION_WIDTH.step * 3
      : SETTINGS_NAVIGATION_WIDTH.step;
    let nextWidth: number | null = null;

    if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') {
      nextWidth = navigationWidth - step;
    } else if (event.key === 'ArrowRight' || event.key === 'ArrowUp') {
      nextWidth = navigationWidth + step;
    } else if (event.key === 'Home') {
      nextWidth = SETTINGS_NAVIGATION_WIDTH.min;
    } else if (event.key === 'End') {
      nextWidth = SETTINGS_NAVIGATION_WIDTH.max;
    }

    if (nextWidth === null) return;
    event.preventDefault();
    setNavigationWidth(clampSettingsNavigationWidth(nextWidth));
  };

  const bodyStyle = {
    '--settings-navigation-width': `${navigationWidth}px`,
  } as CSSProperties;

  return (
    <main
      className={`settings-workspace${compactRows ? ' settings-compact-rows' : ''}`}
      data-embedded={isEmbedded}
      data-windows-window-frame={isWindowsWindow ? 'true' : undefined}
    >
      {!isEmbedded && !hideHeader ? (
        <div className="settings-workspace-header">{header}</div>
      ) : null}
      <div
        className="settings-workspace-body"
        data-resizing={isResizing}
        data-testid="settings-workspace-body"
        style={bodyStyle}
      >
        {sectionNav ? (
          <>
            <aside className="settings-workspace-sidebar">{sectionNav}</aside>
            <div
              aria-controls="settings-workspace-content"
              aria-label={SETTINGS_PAGE_TEXT.workspace.resizeNavigation}
              aria-orientation="vertical"
              aria-valuemax={SETTINGS_NAVIGATION_WIDTH.max}
              aria-valuemin={SETTINGS_NAVIGATION_WIDTH.min}
              aria-valuenow={navigationWidth}
              className="settings-workspace-resizer"
              onKeyDown={handleResizeKeyDown}
              onLostPointerCapture={finishResize}
              onPointerCancel={finishResize}
              onPointerDown={handleResizePointerDown}
              onPointerMove={handleResizePointerMove}
              onPointerUp={finishResize}
              role="separator"
              tabIndex={0}
            />
          </>
        ) : null}
        <div
          className="settings-workspace-content custom-scrollbar minimal"
          id="settings-workspace-content"
        >
          {children}
          {authPanel ? (
            <section
              data-settings-section-frame="account"
              data-testid="settings-billing-section"
            >
              {authPanel}
            </section>
          ) : null}
        </div>
      </div>
    </main>
  );
};
