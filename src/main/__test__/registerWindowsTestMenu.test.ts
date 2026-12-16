// 验证测试渠道向 Windows Shell 提供一致的任务栏身份和图标。
import { join } from 'node:path';
import type { BrowserWindow } from 'electron';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  WINDOWS_TEST_APP_ID,
  WINDOWS_TEST_PRODUCT_NAME,
} from '../../shared/windowsTestChannel';
import { registerWindowsTestMenu } from '../registerWindowsTestMenu';

vi.mock('electron', () => ({
  app: { setAppUserModelId: vi.fn() },
  ipcMain: { handle: vi.fn() },
  dialog: {},
  Menu: { buildFromTemplate: vi.fn(), setApplicationMenu: vi.fn() },
}));

describe('registerWindowsTestMenu', () => {
  const resourceDescriptor = Object.getOwnPropertyDescriptor(
    process,
    'resourcesPath'
  );

  beforeEach(() => {
    vi.clearAllMocks();
    Object.defineProperty(process, 'resourcesPath', {
      configurable: true,
      value: '/electron/resources',
    });
  });

  afterEach(() => {
    if (resourceDescriptor) {
      Object.defineProperty(process, 'resourcesPath', resourceDescriptor);
    } else {
      Reflect.deleteProperty(process, 'resourcesPath');
    }
  });

  it('将任务栏组图标和重新启动目标绑定到测试版窗口', () => {
    const window = {
      setAppDetails: vi.fn(),
      setTitle: vi.fn(),
      setAutoHideMenuBar: vi.fn(),
      setMenuBarVisibility: vi.fn(),
    };

    registerWindowsTestMenu({
      metadata: {
        channel: 'windows-test',
        apiBaseUrl: 'http://127.0.0.1:8787',
        commit: 'a'.repeat(40),
        buildNumber: '2026102001',
      },
      window: window as unknown as BrowserWindow,
      qdrantStatus: () => 'running',
    });

    expect(window.setAppDetails).toHaveBeenCalledWith({
      appId: WINDOWS_TEST_APP_ID,
      appIconPath: join('/electron/resources', 'windows-titlebar-icon.ico'),
      appIconIndex: 0,
      relaunchCommand: `"${process.execPath}"`,
      relaunchDisplayName: WINDOWS_TEST_PRODUCT_NAME,
    });
  });
});
