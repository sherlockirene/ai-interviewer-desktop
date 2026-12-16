import type { IpcMain, IpcMainInvokeEvent, WebContents } from 'electron';

type WindowControlTarget = {
  close: () => void;
  isMaximized: () => boolean;
  maximize: () => void;
  minimize: () => void;
  on: (
    event: 'maximize' | 'unmaximize',
    listener: () => void
  ) => unknown;
  unmaximize: () => void;
  webContents: Pick<WebContents, 'send'>;
};

type WindowControlIpc = Pick<IpcMain, 'handle'>;

type WindowControlHandler = (
  event: IpcMainInvokeEvent,
  ...args: unknown[]
) => unknown;

/** 中文：只接受主窗口自身的 Renderer 发起原生窗口控制，避免跨窗口误操作。 */
export const registerWindowControlsIpc = (
  window: WindowControlTarget,
  ipc: WindowControlIpc
) => {
  const isTrustedSender = (event: IpcMainInvokeEvent) =>
    event.sender === window.webContents;
  const register = (channel: string, handler: WindowControlHandler) =>
    ipc.handle(channel, handler);

  register('window:minimize', event => {
    if (!isTrustedSender(event)) return false;
    window.minimize();
    return true;
  });

  register('window:toggle-maximize', event => {
    if (!isTrustedSender(event)) return false;
    const shouldMaximize = !window.isMaximized();
    if (shouldMaximize) {
      window.maximize();
    } else {
      window.unmaximize();
    }
    return shouldMaximize;
  });

  register('window:is-maximized', event =>
    isTrustedSender(event) ? window.isMaximized() : false
  );

  register('window:close', event => {
    if (!isTrustedSender(event)) return false;
    // 中文：必须走 BrowserWindow.close()，从而触发现有退出确认流程。
    window.close();
    return true;
  });

  window.on('maximize', () => {
    window.webContents.send('window:maximized-change', true);
  });
  window.on('unmaximize', () => {
    window.webContents.send('window:maximized-change', false);
  });
};
