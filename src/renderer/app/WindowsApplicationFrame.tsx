import { type ReactNode, useEffect, useState } from 'react';

import { createI18nTextProxy } from 'i18n/proxyText';
import { WindowToolbarSlot } from './WindowToolbarSlot';
import { WindowsTitleBar } from 'renderer/shared/ui/WindowsTitleBar/WindowsTitleBar';
import { displayName } from '~/package.json';

const TEXT = createI18nTextProxy('common', 'windowControls', {
  minimize: 'Minimize window',
  maximize: 'Maximize window',
  restore: 'Restore window',
  close: 'Close window',
});

/** 中文：Windows 应用根部窗口框架；内容视口自动避开自绘标题栏。 */
export function WindowsApplicationFrame({ children }: { children: ReactNode }) {
  const [isMaximized, setIsMaximized] = useState(false);
  const [toolbarSlot, setToolbarSlot] = useState<HTMLDivElement | null>(null);

  useEffect(() => {
    let isMounted = true;
    const windowControls = window.App.window;
    const unsubscribe = windowControls.onMaximizedChange(maximized => {
      if (isMounted) setIsMaximized(maximized);
    });

    void windowControls.isMaximized().then(
      maximized => {
        if (isMounted) setIsMaximized(maximized);
      },
      () => undefined
    );

    return () => {
      isMounted = false;
      unsubscribe();
    };
  }, []);

  return (
    <div
      className={`flex h-full w-full min-h-0 flex-col overflow-hidden bg-[var(--ui-surface-base)] text-[var(--ui-text-primary)] ${
        isMaximized
          ? 'rounded-none border-0'
          : 'rounded-[12px] border border-[var(--ui-border)]/70'
      }`}
      data-windows-app-frame
      data-windows-maximized={isMaximized}
    >
      <WindowToolbarSlot.Provider value={toolbarSlot}>
        <WindowsTitleBar
          toolbarRef={setToolbarSlot}
          appName={displayName}
          isMaximized={isMaximized}
          onClose={() => {
            void window.App.window.close();
          }}
          onMinimize={() => {
            void window.App.window.minimize();
          }}
          onToggleMaximize={() => {
            void window.App.window.toggleMaximize().then(setIsMaximized);
          }}
          text={TEXT}
        />
        <div
          className="min-h-0 w-full flex-1 overflow-hidden"
          data-windows-app-content
        >
          {children}
        </div>
      </WindowToolbarSlot.Provider>
    </div>
  );
}
