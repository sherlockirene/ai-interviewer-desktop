import { join } from 'node:path';
import { BrowserWindow } from 'electron';

import type { WindowProps } from 'shared/types';

import { registerRoute } from 'lib/electron-router-dom';
import { createAppLogger } from 'lib/logger';
import {
  resolveRendererDevServerUrl,
  resolveRendererDevUrl,
} from './rendererDevRoute';

export function createWindow({ id, query, ...settings }: WindowProps) {
  const window = new BrowserWindow(settings);
  window.webContents.on('preload-error', (_event, preloadPath, error) => {
    createAppLogger('main').error('preload.load.failed', {
      /** 中文：发生初始化失败的 Preload 脚本路径。 */
      preloadPath,
      /** 中文：Electron 提供的错误名称和原因，便于定位装配故障。 */
      name: error.name,
      message: error.message,
    });
  });

  const rendererDevServerUrl = resolveRendererDevServerUrl({
    /** 中文：打包开发 Shell 可能由 LaunchServices 传入命令行参数。 */
    argv: process.argv,
    /** 中文：普通 electron-vite 开发进程直接继承环境变量。 */
    envValue: process.env.ELECTRON_RENDERER_URL,
  });
  if (rendererDevServerUrl) {
    window.loadURL(
      resolveRendererDevUrl({
        /** 中文：正式权限 Bundle 连接的 Renderer HMR 地址。 */
        serverUrl: rendererDevServerUrl,
        /** 中文：当前窗口的 hash 路由标识。 */
        windowId: id,
        /** 中文：保持既有窗口启动查询参数不变。 */
        query,
      })
    );
  } else {
    registerRoute({
      id,
      ...(query ? { query } : {}),
      browserWindow: window,
      htmlFile: join(__dirname, '../renderer/index.html'),
    });
  }

  window.on('closed', window.destroy);

  return window;
}
