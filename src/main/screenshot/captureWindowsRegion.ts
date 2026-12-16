// Windows 先在实时桌面框选，隐藏透明覆盖层后采集；图像不写入磁盘或剪贴板。
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { BrowserWindow, app, desktopCapturer, ipcMain, screen } from 'electron';
import en from '../../locales/en/interview.json';
import zh from '../../locales/zh-CN/interview.json';
import {
  createRegionCaptureController,
  selectionToImageRect,
} from './regionCaptureController';
import type { RegionCaptureTarget } from './regionCaptureController';

const readCopy = async () => {
  let language = app.getLocale();
  try {
    const store = JSON.parse(
      await readFile(join(app.getPath('userData'), 'settings.json'), 'utf8')
    );
    const saved = JSON.parse(store['settings.v1'] ?? '{}').state?.language;
    if (saved === 'zh-CN' || saved === 'en') language = saved;
  } catch {
    /* 首次运行使用系统语言；不修改设置文件。 */
  }
  return language.startsWith('zh') ? zh.regionCapture : en.regionCapture;
};

/** 注册专属窗口 IPC 并返回框选动作；Mac 不调用此工厂。 */
export const createWindowsRegionCapture = () =>
  createRegionCaptureController({
    handle: (channel, handler) => ipcMain.handle(channel, handler),
    getTargets: async () => {
      const displays = screen.getAllDisplays();
      const copy = await readCopy();
      const cursorDisplay = screen.getDisplayNearestPoint(
        screen.getCursorScreenPoint()
      ).id;
      const focused = BrowserWindow.getFocusedWindow();
      return displays.map((display): RegionCaptureTarget => {
        return {
          width: display.bounds.width,
          height: display.bounds.height,
          copy,
          preferred: display.id === cursorDisplay,
          crop: async rect => {
            const sources = await desktopCapturer.getSources({
              types: ['screen'],
              thumbnailSize: {
                width: Math.ceil(display.size.width * display.scaleFactor),
                height: Math.ceil(display.size.height * display.scaleFactor),
              },
            });
            const source = sources.find(
              item => item.display_id === String(display.id)
            );
            if (!source || source.thumbnail.isEmpty())
              throw new Error('capture_display_unavailable');
            const image = source.thumbnail;
            const size = image.getSize();
            const selected = image.crop(
              selectionToImageRect(rect, {
                width: display.bounds.width,
                height: display.bounds.height,
                imageWidth: size.width,
                imageHeight: size.height,
              })
            );
            return {
              buffer: new Uint8Array(selected.toPNG()),
              ...selected.getSize(),
              format: 'image/png',
              source: 'region',
            };
          },
          createWindow: () => {
            const window = new BrowserWindow({
              ...display.bounds,
              frame: false,
              show: false,
              resizable: false,
              movable: false,
              minimizable: false,
              maximizable: false,
              fullscreenable: false,
              skipTaskbar: true,
              alwaysOnTop: true,
              roundedCorners: false,
              transparent: true,
              backgroundColor: '#00000000',
              webPreferences: {
                preload: join(__dirname, '../preload/regionSelection.js'),
                contextIsolation: true,
                nodeIntegration: false,
                sandbox: true,
              },
            });
            window.setContentProtection(true);
            window.setAlwaysOnTop(true, 'screen-saver');
            window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
            window.webContents.on('will-navigate', event =>
              event.preventDefault()
            );
            return {
              id: window.webContents.id,
              mainFrame: window.webContents.mainFrame,
              load: () =>
                process.env.ELECTRON_RENDERER_URL
                  ? window.loadURL(
                      new URL(
                        'regionSelection.html',
                        `${process.env.ELECTRON_RENDERER_URL}/`
                      ).href
                    )
                  : window.loadFile(
                      join(__dirname, '../renderer/regionSelection.html')
                    ),
              show: () => window.showInactive(),
              hide: () => window.hide(),
              focus: () => window.focus(),
              close: () => {
                if (!window.isDestroyed()) window.close();
              },
              onClosed: callback =>
                window.once('closed', () => {
                  callback();
                  if (focused && !focused.isDestroyed()) focused.focus();
                }),
            };
          },
        };
      });
    },
  });
