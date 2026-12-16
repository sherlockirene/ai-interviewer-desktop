// 仅在 Windows 已登录桌面运行的独立 Electron 设备检查；不读写正式或测试版用户数据。
import { mkdirSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { release } from 'node:os';
import { join } from 'node:path';
import {
  BrowserWindow,
  app,
  ipcMain,
  screen,
  systemPreferences,
} from 'electron';
import type { Logger } from '../src/lib/logger/Logger';
import { registerDisplayMediaRequestHandler } from '../src/main/audio/registerDisplayMediaRequestHandler';
import { AuthorizationCenter } from '../src/main/permissions/AuthorizationCenter';

if (process.platform !== 'win32')
  throw new Error('windows_interactive_session_required');
const directory = join(__dirname, 'user-data');
mkdirSync(directory, { recursive: true });
app.setName('interviewer-windows-device-check');
app.setPath('userData', directory);

const output = join(__dirname, 'device-smoke.json');
const logger: Logger = { info() {}, warn() {}, error() {}, debug() {} };

void app
  .whenReady()
  .then(async () => {
    registerDisplayMediaRequestHandler();
    const window = new BrowserWindow({
      width: 520,
      height: 180,
      title: 'Windows device check',
      webPreferences: {
        preload: join(__dirname, 'device-preload.cjs'),
        contextIsolation: true,
        sandbox: false,
      },
    });
    const fail = async () => {
      await writeFile(
        output,
        JSON.stringify({ ok: false, errorCode: 'device_check_failed' })
      );
      app.exit(1);
    };
    ipcMain.handle('windows-device-smoke:failed', fail);
    ipcMain.handle('windows-device-smoke:report', async (event, checks) => {
      if (event.sender !== window.webContents)
        throw new Error('invalid_probe_sender');
      const permission = await new AuthorizationCenter(logger, null).detect({
        lane: 'global_mic',
      });
      const report = {
        ok:
          checks.microphone.ok &&
          checks.systemAudio.ok &&
          checks.screenCapture.ok,
        platform: process.platform,
        os: release(),
        electron: process.versions.electron,
        microphoneSystemStatus:
          systemPreferences.getMediaAccessStatus('microphone'),
        microphoneAuthorization: {
          ok: permission.ok,
          resultCode: permission.resultCode,
        },
        checks,
        displays: screen.getAllDisplays().map(display => ({
          width: display.size.width,
          height: display.size.height,
          scaleFactor: display.scaleFactor,
        })),
      };
      await writeFile(output, JSON.stringify(report, null, 2));
      setImmediate(() => app.quit());
      return { saved: true };
    });
    setTimeout(() => {
      void fail();
    }, 35000).unref();
    const htmlPath = join(__dirname, 'probe.html');
    await writeFile(
      htmlPath,
      '<title>Windows device check</title><body style="background:#23262b;color:#e0e3e8;font:16px system-ui;padding:24px"><p>Checking microphone, system audio and screen capture.</p><p>No audio or screenshots are saved. This window closes automatically.</p></body>'
    );
    await window.loadFile(htmlPath);
  })
  .catch(async (error: unknown) => {
    await writeFile(
      output,
      JSON.stringify({
        ok: false,
        errorCode: 'device_check_start_failed',
        errorName: error instanceof Error ? error.name : 'unknown',
        errorMessage: error instanceof Error ? error.message : 'unknown',
      })
    );
    app.exit(1);
  });
