import { beforeEach, describe, expect, it, vi } from 'vitest';

const windowMock = vi.hoisted(() => ({
  /** 中文：测试 BrowserWindow 实例及其导航/关闭方法。 */
  instance: {
    loadURL: vi.fn(),
    on: vi.fn(),
    destroy: vi.fn(),
    webContents: { on: vi.fn() },
  },
  /** 中文：测试 BrowserWindow 构造调用。 */
  BrowserWindow: vi.fn(),
}));

const registerRouteMock = vi.hoisted(() => vi.fn());
const logPreloadError = vi.hoisted(() => vi.fn());

vi.mock('lib/logger', () => ({ createAppLogger: () => ({ error: logPreloadError }) }));

vi.mock('electron', () => ({
  BrowserWindow: windowMock.BrowserWindow,
}));

vi.mock('lib/electron-router-dom', () => ({
  registerRoute: registerRouteMock,
}));

import { createWindow } from '../create';

describe('createWindow', () => {
  const originalNodeEnv = process.env.NODE_ENV;
  const originalRendererUrl = process.env.ELECTRON_RENDERER_URL;

  beforeEach(() => {
    windowMock.BrowserWindow.mockReset().mockReturnValue(windowMock.instance);
    windowMock.instance.loadURL.mockReset();
    windowMock.instance.on.mockReset();
    windowMock.instance.webContents.on.mockReset();
    logPreloadError.mockReset();
    registerRouteMock.mockReset();
    process.env.NODE_ENV = originalNodeEnv;
    if (originalRendererUrl === undefined) {
      delete process.env.ELECTRON_RENDERER_URL;
    } else {
      process.env.ELECTRON_RENDERER_URL = originalRendererUrl;
    }
  });

  it('记录 Preload 初始化失败原因', () => {
    createWindow({ id: 'main', title: '测试窗口' });
    const callback = windowMock.instance.webContents.on.mock.calls.find(
      ([event]) => event === 'preload-error'
    )?.[1];
    expect(callback).toBeTypeOf('function');
    callback({}, '/app/preload.js', new Error('provider missing'));
    expect(logPreloadError).toHaveBeenCalledWith('preload.load.failed', expect.objectContaining({ message: 'provider missing' }));
  });

  it('开发环境使用 Renderer HMR URL，并保持窗口查询参数', () => {
    process.env.NODE_ENV = 'development';
    process.env.ELECTRON_RENDERER_URL = 'http://localhost:4927';

    createWindow({
      /** 中文：测试主窗口路由。 */
      id: 'main',
      /** 中文：测试传给 Renderer 的启动参数。 */
      query: { debug: true },
      /** 中文：测试 BrowserWindow 的标题配置。 */
      title: '测试窗口',
    });

    expect(windowMock.instance.loadURL).toHaveBeenCalledWith(
      'http://localhost:4927/?debug=true#/main?debug=true'
    );
    expect(registerRouteMock).not.toHaveBeenCalled();
  });

  it('非开发环境仍使用 electron-router-dom 的静态文件路由', () => {
    process.env.NODE_ENV = 'production';
    delete process.env.ELECTRON_RENDERER_URL;

    createWindow({
      /** 中文：测试关于窗口路由。 */
      id: 'about',
      /** 中文：测试静态路由也保留查询参数。 */
      query: { source: 'settings' },
    });

    expect(windowMock.instance.loadURL).not.toHaveBeenCalled();
    expect(registerRouteMock).toHaveBeenCalledWith(
      expect.objectContaining({
        /** 中文：静态路由使用原有窗口标识。 */
        id: 'about',
        /** 中文：静态路由透传原有查询参数。 */
        query: { source: 'settings' },
      })
    );
  });
});
