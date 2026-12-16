// MainScreen shell layout that composes sidebar, content, overlays.
import {
  type ReactNode,
  type RefObject,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { ChartViewportScope } from 'renderer/shared/ui/primitives/charts/ChartViewportScope';
import {
  ReplayContentViewport,
  resetReplayContentScroll,
} from './ReplayContentViewport';

import { UI_SURFACE } from 'renderer/shared/ui/shared/ui/surfaceStyles';
import { ResizableSplitter } from './ResizableSplitter';
import { resolveMainScreenStartupScaleFromWindow } from './mainScreenScale';

type MainScreenShellProps = {
  /** 正在选择的会话标识；仅会话变化置顶，切卡不改变外层滚动。 */
  navigationKey?: string | null;
  /** 等待新会话快照时暂停旧报告的绘制和交互。 */
  contentLoading?: boolean;
  /** 点击会话之前复位主滚动区的 UI 引用。 */
  contentScrollRef?: RefObject<HTMLDivElement | null>;
  isReplayListCollapsed: boolean;
  sidebar: ReactNode;
  content: ReactNode;
  statusBar: ReactNode;
  pendingQuestion: ReactNode;
  dialogs: ReactNode;
  quickControls: ReactNode;
  notifications: ReactNode;
  sidebarWidthPercent?: number;
  onSidebarWidthChange?: (widthPercent: number) => void;
  isFocusModeActive?: boolean;
  /** Floating controls overlay rendered directly under main (outside sidebar wrapper) */
  replayFloatingOverlay?: ReactNode;
};

export const MainScreenShell = ({
  navigationKey,
  contentLoading = false,
  contentScrollRef,
  isReplayListCollapsed,
  sidebar,
  content,
  statusBar,
  pendingQuestion,
  dialogs,
  quickControls,
  notifications,
  sidebarWidthPercent = 20,
  onSidebarWidthChange,
  isFocusModeActive = false,
  replayFloatingOverlay,
}: MainScreenShellProps) => {
  const internalScrollRef = useRef<HTMLDivElement>(null);
  const pendingLaneRef = useRef<HTMLDivElement>(null);
  const contentColumnRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const lane = pendingLaneRef.current;
    const column = contentColumnRef.current;
    if (!lane || !column) return;
    // 中文：使用布局高度，避免窗口缩放使避让距离被重复缩放。
    const update = () =>
      column.style.setProperty(
        '--pending-composer-height',
        `${lane.offsetHeight}px`
      );
    update();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(update);
    observer.observe(lane);
    return () => observer.disconnect();
  }, []);
  const scrollRef = contentScrollRef ?? internalScrollRef;
  useLayoutEffect(() => {
    resetReplayContentScroll(scrollRef.current);
  }, [navigationKey, scrollRef]);
  const [startupUiScale] = useState(() =>
    resolveMainScreenStartupScaleFromWindow()
  );
  const isWindowsWindow =
    typeof window !== 'undefined' && window.App?.runtime?.platform === 'win32';
  const compensatedWidthVw = Number((100 / startupUiScale).toFixed(2));
  const compensatedHeightVh = Number((100 / startupUiScale).toFixed(2));

  return (
    <main
      data-testid="main-screen-shell"
      data-focus-mode={isFocusModeActive ? 'true' : 'false'}
      className={[
        `app-drag relative flex ${isWindowsWindow ? 'h-full w-full' : 'h-screen w-screen'} flex-col overflow-hidden`,
        UI_SURFACE.surface0,
      ].join(' ')}
      style={{
        zoom: startupUiScale,
        // 中文：Windows 在有明确父视口时用 100% 填满；再按 zoom 反向缩小会重复补偿并露出右/下边隙。
        width: isWindowsWindow ? '100%' : `${compensatedWidthVw}vw`,
        height: isWindowsWindow ? '100%' : `${compensatedHeightVh}vh`,
      }}
    >
      {/* 拖拽区域 — 直接放在 main 下，避开 scroll container 的 bounding box */}
      {!isWindowsWindow ? (
        <div
          className="absolute inset-x-0 top-0 h-6"
          style={{ WebkitAppRegion: 'drag' } as React.CSSProperties}
        />
      ) : null}

      {quickControls}

      <div className="flex min-h-0 flex-1 px-3 pt-1">
        {/* Sidebar with dynamic width */}
        <div
          className={[
            'app-no-drag h-full transition-none',
            isReplayListCollapsed ? 'w-0 flex-shrink-0' : 'flex-shrink-0',
          ].join(' ')}
          style={{
            width: isReplayListCollapsed ? '0%' : `${sidebarWidthPercent}%`,
          }}
        >
          {sidebar}
        </div>

        {/* ResizableSplitter - 只在 sidebar 展开时显示 */}
        {!isReplayListCollapsed && (
          <ResizableSplitter
            initialWidth={sidebarWidthPercent}
            minWidth={15}
            maxWidth={40}
            onWidthChange={onSidebarWidthChange}
          />
        )}

        {/* Content area — 移除 app-no-drag，继承 main 的 app-drag */}
        <div
          ref={contentColumnRef}
          data-has-session={navigationKey ? 'true' : 'false'}
          className="main-content-column relative flex min-w-0 flex-1 flex-col"
        >
          <div
            data-testid="main-shell-content-scroll"
            data-chart-viewport-root
            ref={scrollRef}
            className="app-no-drag main-content-fade-scroll flex min-h-0 flex-1 flex-col overflow-y-auto custom-scrollbar minimal [scrollbar-gutter:stable]"
            style={{ overscrollBehavior: 'contain' }}
          >
            <ChartViewportScope
              navigationKey={navigationKey}
              suspended={contentLoading}
            >
              <ReplayContentViewport
                content={content}
                loading={contentLoading}
              />
            </ChartViewportScope>
          </div>
          <div
            ref={pendingLaneRef}
            data-testid="main-shell-pending-lane"
            className={[
              // 中文：STT 临时转写浮层需越过主内容滚动区；大屏不裁切，窄屏仍可滚动输入区。
              'app-no-drag main-pending-fade-lane relative z-10 shrink-0 overflow-y-auto lg:overflow-visible custom-scrollbar minimal [scrollbar-gutter:stable]',
              'main-composer-lane',
            ].join(' ')}
          >
            {pendingQuestion}
          </div>
        </div>
      </div>

      {/* Floating controls overlay — direct child of main, outside sidebar wrapper */}
      {isReplayListCollapsed && replayFloatingOverlay}

      {/* StatusBar at bottom */}
      <div className="app-no-drag status-bar-layer relative z-20 w-full" data-testid="main-shell-status-bar">
        {statusBar}
      </div>

      {dialogs}
      {notifications}
    </main>
  );
};
