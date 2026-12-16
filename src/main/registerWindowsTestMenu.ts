// 测试渠道原生菜单提供版本、环境与诊断导出，不改 renderer 业务流程。
import { readFileSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { release } from 'node:os';
import { join } from 'node:path';
import { type BrowserWindow, Menu, app, dialog, ipcMain } from 'electron';
import { UPDATE_IPC_CHANNELS } from '../shared/update/ipc';
import {
  WINDOWS_TEST_APP_ID,
  WINDOWS_TEST_PRODUCT_NAME,
  type WindowsTestMetadata,
} from '../shared/windowsTestChannel';
import {
  buildWindowsTestDiagnostics,
  exportWindowsTestDiagnostics,
} from './windowsTestDiagnostics';

/** 仅在测试包启动后调用，所有诊断操作由用户显式触发。 */
export const registerWindowsTestMenu = (input: {
  metadata: WindowsTestMetadata;
  window: BrowserWindow;
  qdrantStatus: () => string;
}) => {
  app.setAppUserModelId(WINDOWS_TEST_APP_ID);
  // Windows Shell 的任务栏组图标独立于 BrowserWindow.icon，需显式绑定。
  input.window.setAppDetails({
    appId: WINDOWS_TEST_APP_ID,
    appIconPath: join(process.resourcesPath, 'windows-titlebar-icon.ico'),
    appIconIndex: 0,
    relaunchCommand: `"${process.execPath}"`,
    relaunchDisplayName: WINDOWS_TEST_PRODUCT_NAME,
  });
  // 保留 UI 查询合同，但不装配或调用正式自动更新器。
  ipcMain.handle(UPDATE_IPC_CHANNELS.getState, () => ({
    status: 'idle',
    currentVersion: app.getVersion(),
  }));
  ipcMain.handle(UPDATE_IPC_CHANNELS.checkForUpdates, () => undefined);
  ipcMain.handle(UPDATE_IPC_CHANNELS.installUpdate, () => false);
  let manifest: unknown;
  try {
    manifest = JSON.parse(
      readFileSync(
        join(process.resourcesPath, 'local-stt', 'manifest.json'),
        'utf8'
      )
    );
  } catch {
    /* 诊断报告将资源版本标为 unknown。 */
  }
  input.window.setTitle(
    `面试舱测试版 · #${input.metadata.buildNumber} · ${new URL(input.metadata.apiBaseUrl).origin}`
  );
  input.window.setAutoHideMenuBar(false);
  input.window.setMenuBarVisibility(true);
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      {
        label: '测试工具',
        submenu: [
          {
            label: `构建 #${input.metadata.buildNumber} · ${input.metadata.commit.slice(0, 8)}`,
            enabled: false,
          },
          {
            label: `后端：${new URL(input.metadata.apiBaseUrl).origin}`,
            enabled: false,
          },
          {
            label: '导出诊断信息…',
            click: () => {
              void exportWindowsTestDiagnostics({
                report: buildWindowsTestDiagnostics({
                  metadata: input.metadata,
                  versions: {
                    app: app.getVersion(),
                    electron: process.versions.electron,
                    node: process.versions.node,
                  },
                  systemVersion: release(),
                  arch: process.arch,
                  qdrantStatus: input.qdrantStatus(),
                  manifest,
                }),
                choosePath: async () => {
                  const result = await dialog.showSaveDialog(input.window, {
                    defaultPath: `interviewer-test-${input.metadata.buildNumber}-diagnostics.json`,
                    filters: [{ name: 'JSON', extensions: ['json'] }],
                  });
                  return result.canceled ? undefined : result.filePath;
                },
                write: (path, contents) => writeFile(path, contents, 'utf8'),
                showError: () => {
                  dialog.showErrorBox(
                    '诊断导出失败',
                    '无法保存诊断文件，请选择其他位置后重试。'
                  );
                },
              });
            },
          },
          { type: 'separator' },
          { role: 'quit', label: '退出测试版' },
        ],
      },
    ])
  );
};
