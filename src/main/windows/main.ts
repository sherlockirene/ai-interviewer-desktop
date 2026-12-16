import { readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { app, dialog, ipcMain, screen } from 'electron';
import type { BrowserWindowConstructorOptions } from 'electron';

import contextMenu from 'electron-context-menu';
import { createWindow } from 'lib/electron-app/factories/windows/create';
import { ENVIRONMENT } from 'shared/constants';
import { displayName, resources } from '~/package.json';
import { registerWindowControlsIpc } from './registerWindowControlsIpc';
import { resolveWindowShape } from './windowShape';
import { isUpdateQuitRequested } from '../update/updateQuitIntent';
import {
  isWindowsQuitRequested,
  setWindowsQuitRequested,
} from '../lifecycle/windowsQuitIntent';

const MAIN_WINDOW_ASPECT_WIDTH = 16;
const MAIN_WINDOW_ASPECT_HEIGHT = 9;
const MAIN_WINDOW_WORKAREA_WIDTH_RATIO = 0.82;
const MAIN_WINDOW_WORKAREA_HEIGHT_RATIO = 0.86;
const MAIN_WINDOW_MIN_WIDTH = 960;
const MAIN_WINDOW_MAX_WIDTH = 1728;
const MAIN_WINDOW_FALLBACK_WIDTH = 1440;
const MAIN_WINDOW_FALLBACK_HEIGHT = 810;

export const resolveMainWindowIconPath = (
  platform: NodeJS.Platform | string,
  isPackaged: boolean,
  appPath: string,
  resourcesPath: string
): string | undefined => {
  if (platform !== 'win32') return undefined;
  return isPackaged
    ? join(resourcesPath, 'windows-titlebar-icon.ico')
    : join(appPath, resources, 'build/icons/icon.ico');
};

export const resolveMainWindowPlatformOptions = (
  platform: NodeJS.Platform | string,
  iconPath: string
): Pick<BrowserWindowConstructorOptions, 'frame' | 'icon' | 'titleBarStyle'> =>
  platform === 'win32'
    ? { frame: false, icon: iconPath }
    : { titleBarStyle: 'hiddenInset' };

const resolveMainWindowStartupSize = (): { width: number; height: number } => {
  const primaryDisplay = screen.getPrimaryDisplay();
  const workAreaWidth = primaryDisplay?.workAreaSize?.width;
  const workAreaHeight = primaryDisplay?.workAreaSize?.height;
  if (
    !Number.isFinite(workAreaWidth) ||
    !Number.isFinite(workAreaHeight) ||
    workAreaWidth <= 0 ||
    workAreaHeight <= 0
  ) {
    return {
      width: MAIN_WINDOW_FALLBACK_WIDTH,
      height: MAIN_WINDOW_FALLBACK_HEIGHT,
    };
  }
  const targetWidth = Math.round(
    workAreaWidth * MAIN_WINDOW_WORKAREA_WIDTH_RATIO
  );
  const targetHeight = Math.round(
    workAreaHeight * MAIN_WINDOW_WORKAREA_HEIGHT_RATIO
  );
  const widthByHeight = Math.round(
    (targetHeight * MAIN_WINDOW_ASPECT_WIDTH) / MAIN_WINDOW_ASPECT_HEIGHT
  );
  const fittedWidth = Math.min(targetWidth, widthByHeight);
  const minWidth = Math.min(MAIN_WINDOW_MIN_WIDTH, targetWidth);
  const maxWidth = Math.max(
    minWidth,
    Math.min(MAIN_WINDOW_MAX_WIDTH, targetWidth)
  );
  const width = Math.min(maxWidth, Math.max(minWidth, fittedWidth));
  const height = Math.round(
    (width * MAIN_WINDOW_ASPECT_HEIGHT) / MAIN_WINDOW_ASPECT_WIDTH
  );
  return { width, height };
};

export async function MainWindow(platform: NodeJS.Platform = process.platform) {
  contextMenu({
    prepend: (_defaultActions, _params, browserWindow) => [
      {
        label: '设置选项',
        click: () => {
          // 向渲染进程发送导航指令
          window.webContents.send('navigate', '/settings');
        },
      },
    ],
    // 你也可以保留默认的剪切/复制/粘贴等项：
    // showCopyImage: true, showSaveImageAs: true, showInspectElement: true, …
  });

  const startupSize = resolveMainWindowStartupSize();
  const iconPath = resolveMainWindowIconPath(
    platform,
    app.isPackaged,
    app.getAppPath(),
    process.resourcesPath
  );
  const platformOptions = resolveMainWindowPlatformOptions(
    platform,
    iconPath ?? ''
  );
  const window = createWindow({
    id: 'main',
    title: displayName,
    width: startupSize.width,
    height: startupSize.height,
    show: false,
    center: true,
    movable: true,
    resizable: true,
    alwaysOnTop: false,
    autoHideMenuBar: true,
    ...platformOptions,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      // Disable webSecurity to allow CORS for provider validation requests
      webSecurity: false,
    },
  });

  if (platform === 'win32') {
    const updateWindowShape = () => {
      const [width, height] = window.getSize();
      const shape = resolveWindowShape(width, height, window.isMaximized());
      if (shape.length > 0) window.setShape(shape);
    };

    updateWindowShape();
    window.on('resize', updateWindowShape);
    window.on('maximize', updateWindowShape);
    window.on('unmaximize', updateWindowShape);

    registerWindowControlsIpc(
      {
        close: () => window.close(),
        isMaximized: () => window.isMaximized(),
        maximize: () => window.maximize(),
        minimize: () => window.minimize(),
        on: (event, listener) =>
          event === 'maximize'
            ? window.on('maximize', listener)
            : window.on('unmaximize', listener),
        unmaximize: () => window.unmaximize(),
        webContents: window.webContents,
      },
      ipcMain
    );
  }

  let windowRevealed = false;
  const revealWindow = () => {
    if (windowRevealed) {
      return;
    }
    windowRevealed = true;
    window.show();
  };

  // 中文：Renderer 开发服务可能持续保持连接，不能把主窗口显示完全绑定到加载完成事件。
  window.webContents.on('dom-ready', revealWindow);
  window.webContents.on('did-finish-load', () => {
    if (ENVIRONMENT.IS_DEV) {
      window.webContents.openDevTools({ mode: 'detach' });
    }

    revealWindow();
  });

  window.on('close', async event => {
    if (isWindowsQuitRequested() || (platform === 'win32' && isUpdateQuitRequested())) return;
    event.preventDefault();
    const quit = () => {
      setWindowsQuitRequested(true);
      app.quit();
    };

    // Read language and quit-confirm preference from settings
    let isZh = false;
    let suppressQuitConfirm = false;
    let settingsStore: Record<string, string> = {};
    const settingsPath = join(app.getPath('userData'), 'settings.json');
    try {
      const raw = readFileSync(settingsPath, 'utf8');
      settingsStore = JSON.parse(raw);
      const v1 = settingsStore['settings.v1'];
      if (typeof v1 === 'string') {
        const { state } = JSON.parse(v1);
        const lang = state?.language;
        if (lang === 'zh-CN') {
          isZh = true;
        } else if (lang === 'en') {
          isZh = false;
        } else {
          isZh = app.getLocale().startsWith('zh');
        }
      }
      suppressQuitConfirm = settingsStore['quit.suppressConfirm'] === 'true';
    } catch {
      isZh = app.getLocale().startsWith('zh');
    }

    if (suppressQuitConfirm) {
      quit();
      return;
    }

    const text = {
      cancel: isZh ? '取消' : 'Cancel',
      quit: isZh ? '退出' : 'Quit',
      message: isZh
        ? `确认退出 ${displayName}？`
        : `Are you sure you want to quit ${displayName}?`,
      detail: isZh
        ? '面试数据将会被保留。'
        : 'Your interview session data will be preserved.',
      checkboxLabel: isZh ? '不再询问' : "Don't ask again",
    };

    const { response, checkboxChecked } = await dialog.showMessageBox(window, {
      type: 'warning',
      buttons: [text.cancel, text.quit],
      defaultId: 0,
      cancelId: 0,
      message: text.message,
      detail: text.detail,
      checkboxLabel: text.checkboxLabel,
      checkboxChecked: false,
    });

    if (checkboxChecked) {
      try {
        const tempPath = `${settingsPath}.tmp-${process.pid}-${Date.now()}`;
        settingsStore['quit.suppressConfirm'] = 'true';
        writeFileSync(tempPath, JSON.stringify(settingsStore, null, 2), 'utf8');
        renameSync(tempPath, settingsPath);
      } catch {
        // Silently ignore save failure — user is quitting anyway
      }
    }

    if (response === 1) {
      quit();
    }
  });

  return window;
}
