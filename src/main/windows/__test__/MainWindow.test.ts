// Unit tests for MainWindow defaults.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const {
  createWindowMock,
  contextMenuMock,
  primaryDisplayState,
  webContentsOnMock,
  ipcMainHandleMock,
} = vi.hoisted(() => ({
  createWindowMock: vi.fn(),
  contextMenuMock: vi.fn(),
  /** 中文：记录主窗口 WebContents 生命周期事件，验证窗口显示兜底。 */
  webContentsOnMock: vi.fn(),
  ipcMainHandleMock: vi.fn(),
  primaryDisplayState: {
    workAreaSize: {
      width: 1280,
      height: 720,
    },
  },
}));

vi.mock('lib/electron-app/factories/windows/create', () => ({
  createWindow: createWindowMock,
}));

vi.mock('electron-context-menu', () => ({
  default: contextMenuMock,
}));

vi.mock('electron', () => ({
  app: {
    getAppPath: () => '/app',
  },
  ipcMain: {
    handle: (...args: unknown[]) => ipcMainHandleMock(...args),
  },
  BrowserWindow: {
    getAllWindows: () => [],
  },
  screen: {
    getPrimaryDisplay: () => primaryDisplayState,
  },
}));

vi.mock('shared/constants', () => ({
  ENVIRONMENT: {
    IS_DEV: false,
  },
}));

import {
  MainWindow,
  resolveMainWindowIconPath,
  resolveMainWindowPlatformOptions,
} from '../main';

describe('MainWindow', () => {
  beforeEach(() => {
    createWindowMock.mockReset();
    contextMenuMock.mockReset();
    webContentsOnMock.mockReset();
    ipcMainHandleMock.mockReset();
    primaryDisplayState.workAreaSize.width = 1280;
    primaryDisplayState.workAreaSize.height = 720;
  });

  it('为 Windows 使用无系统标题栏和项目图标，同时保留 macOS 标题栏配置', () => {
    expect(
      resolveMainWindowPlatformOptions(
        'win32',
        '/app/src/resources/build/icons/icon.ico'
      )
    ).toEqual({
      frame: false,
      icon: '/app/src/resources/build/icons/icon.ico',
    });
    expect(resolveMainWindowPlatformOptions('darwin', '/unused/icon.ico')).toEqual({
      titleBarStyle: 'hiddenInset',
    });
  });

  it('为打包后的 Windows 窗口从物理 resources 目录加载图标', () => {
    expect(
      resolveMainWindowIconPath(
        'win32',
        true,
        '/app',
        '/electron/resources'
      )
    ).toBe('/electron/resources/windows-titlebar-icon.ico');
    expect(
      resolveMainWindowIconPath(
        'win32',
        false,
        '/app',
        '/electron/resources'
      )
    ).toBe('/app/src/resources/build/icons/icon.ico');
    expect(
      resolveMainWindowIconPath(
        'darwin',
        true,
        '/app',
        '/electron/resources'
      )
    ).toBeUndefined();
  });

  it('正式 Windows 主窗口应用无边框配置并注册窗口控制 IPC', async () => {
    const window = {
      webContents: { on: webContentsOnMock, send: vi.fn() },
      show: vi.fn(),
      on: vi.fn(),
      getSize: vi.fn(() => [1280, 720]),
      minimize: vi.fn(),
      maximize: vi.fn(),
      unmaximize: vi.fn(),
      close: vi.fn(),
      isMaximized: vi.fn(() => false),
      setShape: vi.fn(),
    };
    createWindowMock.mockReturnValue(window);

    await MainWindow('win32');

    expect(createWindowMock).toHaveBeenCalledWith(
      expect.objectContaining({
        frame: false,
        icon: '/app/src/resources/build/icons/icon.ico',
      })
    );
    expect(ipcMainHandleMock.mock.calls.map(([channel]) => channel)).toEqual([
      'window:minimize',
      'window:toggle-maximize',
      'window:is-maximized',
      'window:close',
    ]);
    expect(window.on).toHaveBeenCalledWith('maximize', expect.any(Function));
    expect(window.on).toHaveBeenCalledWith('unmaximize', expect.any(Function));
  });

  it('Windows 主窗口在普通尺寸裁切圆角区域，最大化时恢复完整矩形', async () => {
    const listeners = new Map<string, Array<() => void>>();
    const setShape = vi.fn();
    const isMaximized = vi.fn(() => false);
    createWindowMock.mockReturnValue({
      webContents: { on: webContentsOnMock, send: vi.fn() },
      show: vi.fn(),
      on: vi.fn((event: string, listener: () => void) => {
        const eventListeners = listeners.get(event) ?? [];
        eventListeners.push(listener);
        listeners.set(event, eventListeners);
      }),
      getSize: () => [100, 80],
      isMaximized,
      setShape,
      minimize: vi.fn(),
      maximize: vi.fn(),
      unmaximize: vi.fn(),
      close: vi.fn(),
    });

    await MainWindow('win32');

    expect(setShape).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({ x: 12, y: 0, width: 76 }),
      ])
    );

    isMaximized.mockReturnValue(true);
    listeners.get('maximize')?.forEach(listener => listener());

    expect(setShape).toHaveBeenLastCalledWith([
      { x: 0, y: 0, width: 100, height: 80 },
    ]);

    listeners.get('resize')?.forEach(listener => listener());
    expect(setShape).toHaveBeenCalledTimes(3);
  });

  it('正式 macOS 主窗口保留原生标题栏且不注册 Windows 控制 IPC', async () => {
    createWindowMock.mockReturnValue({
      webContents: { on: webContentsOnMock },
      show: vi.fn(),
      on: vi.fn(),
    });

    await MainWindow('darwin');

    expect(createWindowMock).toHaveBeenCalledWith(
      expect.objectContaining({ titleBarStyle: 'hiddenInset' })
    );
    expect(ipcMainHandleMock).not.toHaveBeenCalled();
  });

  it('derives startup size from display work area with 16:9 ratio', async () => {
    primaryDisplayState.workAreaSize.width = 1280;
    primaryDisplayState.workAreaSize.height = 720;
    createWindowMock.mockReturnValue({
      webContents: { on: webContentsOnMock },
      show: vi.fn(),
      on: vi.fn(),
    });

    await MainWindow();

    expect(createWindowMock).toHaveBeenCalledWith(
      expect.objectContaining({
        width: 1050,
        height: 591,
      })
    );
  });

  it('creates the window without always-on-top by default', async () => {
    createWindowMock.mockReturnValue({
      webContents: { on: webContentsOnMock },
      show: vi.fn(),
      on: vi.fn(),
    });

    await MainWindow();

    expect(createWindowMock).toHaveBeenCalledWith(
      expect.objectContaining({
        alwaysOnTop: false,
      })
    );
  });

  it('caps startup size on very large displays while keeping 16:9 ratio', async () => {
    primaryDisplayState.workAreaSize.width = 3440;
    primaryDisplayState.workAreaSize.height = 1440;
    createWindowMock.mockReturnValue({
      webContents: { on: webContentsOnMock },
      show: vi.fn(),
      on: vi.fn(),
    });

    await MainWindow();

    const callArg = createWindowMock.mock.calls[0]?.[0] as
      | { width?: number; height?: number }
      | undefined;
    expect(callArg?.width).toBeTypeOf('number');
    expect(callArg?.height).toBeTypeOf('number');
    if (!callArg?.width || !callArg?.height) {
      throw new Error('Window width/height not configured');
    }
    expect(callArg.width).toBe(1728);
    expect(callArg.height).toBe(972);
    expect(callArg.width / callArg.height).toBeCloseTo(16 / 9, 4);
  });

  it('在 DOM 已就绪但未触发完成加载时也显示主窗口', async () => {
    const handlers = new Map<string, () => void>();
    webContentsOnMock.mockImplementation(
      (eventName: string, handler: () => void) => {
        handlers.set(eventName, handler);
      }
    );
    const show = vi.fn();
    createWindowMock.mockReturnValue({
      webContents: { on: webContentsOnMock },
      show,
      on: vi.fn(),
    });

    await MainWindow();

    handlers.get('dom-ready')?.();

    expect(show).toHaveBeenCalledTimes(1);
  });
});
