import { describe, expect, it, vi } from 'vitest';

import { registerWindowControlsIpc } from '../registerWindowControlsIpc';

type InvokeHandler = (event: { sender: unknown }) => unknown;

const createHarness = () => {
  const handlers = new Map<string, InvokeHandler>();
  const windowEvents = new Map<string, () => void>();
  const webContents = { send: vi.fn() };
  const window = {
    webContents,
    minimize: vi.fn(),
    maximize: vi.fn(),
    unmaximize: vi.fn(),
    close: vi.fn(),
    isMaximized: vi.fn(() => false),
    on: vi.fn((event: string, callback: () => void) => {
      windowEvents.set(event, callback);
    }),
  };
  const ipcMain = {
    handle: vi.fn((channel: string, handler: InvokeHandler) => {
      handlers.set(channel, handler);
    }),
  };

  registerWindowControlsIpc(window, ipcMain);

  return { handlers, ipcMain, webContents, window, windowEvents };
};

describe('registerWindowControlsIpc', () => {
  it('仅允许主窗口 renderer 请求窗口控制，并保持关闭走 BrowserWindow.close', () => {
    const { handlers, webContents, window } = createHarness();
    const sender = { sender: webContents };
    const untrustedSender = { sender: {} };

    expect(handlers.get('window:minimize')?.(untrustedSender)).toBe(false);
    expect(window.minimize).not.toHaveBeenCalled();
    expect(handlers.get('window:minimize')?.(sender)).toBe(true);
    expect(window.minimize).toHaveBeenCalledOnce();

    expect(handlers.get('window:close')?.(sender)).toBe(true);
    expect(window.close).toHaveBeenCalledOnce();
    expect(handlers.get('window:close')?.(untrustedSender)).toBe(false);
    expect(window.close).toHaveBeenCalledOnce();
  });

  it('根据窗口当前状态切换最大化，并广播原生状态变化', () => {
    const { handlers, webContents, window, windowEvents } = createHarness();
    window.isMaximized.mockReturnValueOnce(false).mockReturnValueOnce(true);

    expect(
      handlers.get('window:toggle-maximize')?.({ sender: webContents })
    ).toBe(true);
    expect(window.maximize).toHaveBeenCalledOnce();
    expect(window.unmaximize).not.toHaveBeenCalled();

    window.isMaximized.mockReturnValueOnce(true).mockReturnValueOnce(false);
    expect(
      handlers.get('window:toggle-maximize')?.({ sender: webContents })
    ).toBe(false);
    expect(window.unmaximize).toHaveBeenCalledOnce();

    windowEvents.get('maximize')?.();
    windowEvents.get('unmaximize')?.();
    expect(webContents.send).toHaveBeenCalledWith(
      'window:maximized-change',
      true
    );
    expect(webContents.send).toHaveBeenCalledWith(
      'window:maximized-change',
      false
    );
    expect(webContents.send).toHaveBeenCalledTimes(2);
  });

  it('提供当前最大化状态并拒绝非主窗口查询', () => {
    const { handlers, webContents, window } = createHarness();
    window.isMaximized.mockReturnValue(true);

    expect(handlers.get('window:is-maximized')?.({ sender: webContents })).toBe(
      true
    );
    expect(handlers.get('window:is-maximized')?.({ sender: {} })).toBe(false);
  });
});
