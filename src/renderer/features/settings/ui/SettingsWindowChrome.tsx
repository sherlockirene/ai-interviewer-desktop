// 中文：设置页与面试页共用窗口控制区和状态栏的布局入口。
import type { ReactNode } from 'react';
import { InterviewToolbar } from 'renderer/features/interview/ui/layout/InterviewToolbar';
import { InterviewToolbarPlacement } from 'renderer/features/interview/ui/layout/InterviewToolbarPlacement';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import { SettingsPageHeader } from './SettingsPage/sections/common/ui/SettingsPageHeader';
import { SETTINGS_PAGE_TEXT } from './SettingsPage/text/settingsPageText';

/** 中文：接收既有状态和内容，不创建额外业务运行时。 */
export function SettingsWindowChrome({
  children,
  statusBar,
  notification,
}: { children: ReactNode; statusBar: ReactNode; notification: ReactNode }) {
  const opacity = useSettingsStore(state => state.overlayOpacity);
  const alwaysOnTop = useSettingsStore(state => state.alwaysOnTop);
  const setOpacity = useSettingsStore(state => state.setOverlayOpacity);
  const toggleAlwaysOnTop = useSettingsStore(state => state.toggleAlwaysOnTop);
  return (
    <div className="settings-window-chrome">
      <InterviewToolbarPlacement>
        <InterviewToolbar
          title={
            <SettingsPageHeader
              title={SETTINGS_PAGE_TEXT.title}
              description=""
            />
          }
          opacityPercent={opacity}
          isAlwaysOnTop={alwaysOnTop}
          onOpacityChange={value => {
            setOpacity(value);
            void window.App?.window?.setOpacity?.(value);
          }}
          onToggleAlwaysOnTop={() => {
            toggleAlwaysOnTop();
            void window.App?.window?.setAlwaysOnTop?.(!alwaysOnTop);
          }}
          notification={notification}
        />
      </InterviewToolbarPlacement>
      {children}
      <div className="app-no-drag status-bar-layer relative z-20 w-full">{statusBar}</div>
    </div>
  );
}
